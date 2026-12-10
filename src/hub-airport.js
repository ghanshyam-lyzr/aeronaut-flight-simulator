// A hub airport: Calmeterre International drawn as a major field rather than a
// runway and a row of sheds. Two parallel runways with full markings and lights,
// a taxiway network with centrelines, hold bars, edge lights and signs, a large
// apron with stand markings, a glazed terminal with two piers and jet bridges,
// parked airliners at the gates, a control tower, cargo sheds, hangars and apron
// vehicles; airliners landing, taxiing and taking off on both runways; concrete and
// asphalt paving, floodlights and readable taxiway signs.
//
// Everything is built in the field's group frame (as world.js networkField): x is
// `cross`, metres right of the main runway's centreline, and z is half the runway
// length minus `along`, metres from its primary threshold. Static parts are merged
// by material (batchStatic); lights, vehicles and parked airliners are instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runwayGlow, glowPoints } from './runway-glow.js';
import { litAtNight, floodPools } from './airport-night.js';
import { aircraftLights } from './nav-lights.js';
import { createAircraft } from './aircraft.js';
import { impostorCards } from './parked-aircraft.js';

/** The hub's plan, in runway-local metres (see the header). */
export const HUB = Object.freeze({
  taxiA: 190, taxiB: -500, taxiWidth: 23,
  // Connectors: [along, from cross, to cross].
  connectors: Object.freeze([[0, -1000, 190], [3200, -1000, 190], [700, -500, 190], [1600, -1000, 190], [2500, -500, 190],
    [900, -1000, -500], [2300, -1000, -500], [1150, 190, 300], [2050, 190, 300]]),
  apron: Object.freeze({ along: [1000, 2300], cross: [300, 560] }),
  terminal: Object.freeze({ along: [1150, 2150], cross: [590, 660], height: 20 }),
  piers: Object.freeze([1400, 1900]), pierReach: 380, pierWidth: 20, gates: Object.freeze([430, 490, 550]),
  tower: Object.freeze({ along: 2420, cross: 420, height: 62 }),
  cargo: Object.freeze({ along: [2500, 2900], cross: [300, 560] }),
  hangars: Object.freeze([450, 560, 670]),
});

/** Where each parked airliner stands: { along, cross, heading } (its yaw in the group frame, the nose, local -z, toward its pier). */
export function hubStands() {
  const stands = [];
  for (const pier of HUB.piers) for (const side of [-1, 1]) for (const cross of HUB.gates) {
    // Nose 8 m off the pier's side, tail out across the apron.
    stands.push({ along: pier + side * (HUB.pierWidth / 2 + 8 + 19.7), cross, heading: side > 0 ? Math.PI : 0 });
  }
  return stands;
}

// Traffic: airliners that land, taxi, park, push on and take off, each on its own
// loop. A route is a list of points { cross, along, y, v (speed there, m/s),
// hold (seconds standing there) }, then `gap` seconds unseen before it begins again.
// Speeds change evenly along each leg; the nose follows the motion and the pitch
// the climb or descent.
const pt = (cross, along, y = 0, v = 0, hold = 0) => ({ cross, along, y, v, hold });
const glide = d => Math.tan(3 * Math.PI / 180) * d;
export const HUB_TRAFFIC = Object.freeze([
  // Departure off 01R: from a remote stand out to taxiway A, south to the threshold, line up, roll, rotate and climb out.
  { name: 'departure 01R', offset: 0, gap: 140, points: [pt(345, 2190, 0, 0, 70), pt(300, 2050, 0, 6), pt(190, 2050, 0, 7), pt(190, 60, 0, 11), pt(190, 0, 0, 5),
    pt(15, 0, 0, 5), pt(0, 18, 0, 0, 25), pt(0, 1650, 0, 76), pt(0, 3300, 220, 84), pt(0, 16000, 1500, 120)] },
  // Arrival on 01R: a 3° final from 12 km, touchdown, roll-out, off at the 2,500 m connector and back down taxiway A to a stand.
  { name: 'arrival 01R', offset: 330, gap: 110, points: [pt(0, -12000, glide(12380), 78), pt(0, 380, 0, 70), pt(0, 2250, 0, 16), pt(0, 2500, 0, 9),
    pt(190, 2500, 0, 8), pt(190, 2050, 0, 9), pt(300, 2050, 0, 5), pt(345, 2120, 0, 0, 90)] },
  // Arrival on 01L, the parallel: roll-out, off onto taxiway B, across 01R at the 1,600 m connector and onto the apron.
  { name: 'arrival 01L', offset: 640, gap: 160, points: [pt(-1000, -12000, glide(12600), 78), pt(-1000, 600, 0, 70), pt(-1000, 2150, 0, 15), pt(-1000, 2300, 0, 8),
    pt(-500, 2300, 0, 9), pt(-500, 1600, 0, 10), pt(190, 1600, 0, 8), pt(190, 1150, 0, 8), pt(300, 1150, 0, 5), pt(345, 1220, 0, 0, 90)] },
]);

/** A route's timing: each leg's start time and duration (a stand counts as a leg), and the loop `period`. */
export function routeLegs(route) {
  const legs = [];
  let t = 0;
  route.points.forEach((p, i) => {
    if (p.hold) legs.push({ from: p, to: p, start: t, duration: p.hold });
    t += p.hold;
    const q = route.points[i + 1];
    if (!q) return;
    const length = Math.hypot(q.cross - p.cross, q.along - p.along, q.y - p.y), duration = length / Math.max(1, (p.v + q.v) / 2);
    legs.push({ from: p, to: q, start: t, duration, length });
    t += duration;
  });
  return { legs, period: t + route.gap, moving: t };
}

/**
 * Where a route's airliner is at `time` (seconds): { cross, along, y, yaw, pitch,
 * shown }. Yaw is the heading in the field frame (0 = toward the 01 end of the
 * field, along increasing); `shown` is false while the route waits unseen.
 */
export function trafficPose(route, time, timing = routeLegs(route)) {
  const t = ((time + route.offset) % timing.period + timing.period) % timing.period;
  if (t >= timing.moving) return { ...route.points.at(-1), yaw: 0, pitch: 0, shown: false };
  const i = timing.legs.findIndex(l => t < l.start + l.duration), leg = timing.legs[i === -1 ? timing.legs.length - 1 : i];
  const { from: a, to: b } = leg;
  // Standing still: face the way the next leg goes.
  const ahead = a === b ? timing.legs.slice(i + 1).find(l => l.from !== l.to) ?? leg : leg;
  const dc = ahead.to.cross - ahead.from.cross, da = ahead.to.along - ahead.from.along, dy = ahead.to.y - ahead.from.y;
  // Climbing, the nose follows the climb; descending on an approach, airliners fly a couple of degrees nose up.
  const yaw = Math.atan2(dc, da), pitch = a === b ? 0 : dy < 0 ? .035 : Math.atan2(dy, Math.hypot(dc, da));
  if (a === b) return { cross: a.cross, along: a.along, y: a.y, yaw, pitch, shown: true };
  // Even change of speed: distance covered s = v0·u·T + (v1 - v0)·u²·T / 2, as a fraction of the leg.
  const u = (t - leg.start) / leg.duration, f = (a.v * u + (b.v - a.v) * u * u / 2) / ((a.v + b.v) / 2 || 1);
  const k = Math.min(1, Math.max(0, a.v + b.v ? f : u));
  return { cross: a.cross + (b.cross - a.cross) * k, along: a.along + (b.along - a.along) * k, y: a.y + (b.y - a.y) * k, yaw, pitch, shown: true };
}

let airlinerParts = null;
/** The 737 once, in its airline livery, its meshes baked into one geometry per material, ready to instance at every stand. */
function parkedAirliner() {
  if (airlinerParts) return airlinerParts;
  const plane = createAircraft('airliner'), byMaterial = new Map();
  plane.group.updateMatrixWorld(true);
  plane.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material)) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    // The livery coordinates stay: the body paint's shader paints the airline scheme from them.
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'livery') g.deleteAttribute(name);
    if (g.index) g = g.toNonIndexed();
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
  });
  airlinerParts = [...byMaterial].map(([material, list]) => ({ material, geometry: mergeGeometries(list) }));
  return airlinerParts;
}

// A runway designator with its L or R painted beneath, as on a parallel runway.
function designatorMaterial(text) {
  const canvas = document.createElement('canvas'); canvas.width = 208; canvas.height = 192;
  const c = canvas.getContext('2d'); c.fillStyle = '#f2f2df'; c.textAlign = 'center';
  c.font = 'bold 92px Arial'; c.fillText(text.slice(0, 2), 104, 86); c.font = 'bold 84px Arial'; c.fillText(text.slice(2), 104, 182);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
}

// Paving textures, drawn once: concrete slabs 5 m square with dark joints, a little
// grain and the odd stain, and fine-grained asphalt. One texture covers PAVE metres.
export const PAVE = 20;
export function pavingTexture(kind) {
  if (typeof document === 'undefined') return null;
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d'), rand = (() => { let s = kind === 'concrete' ? 7 : 11; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })();
  c.fillStyle = kind === 'concrete' ? '#a3a69e' : '#3a3f41'; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) { const g = rand() * 40 - 20; c.fillStyle = `rgba(${g > 0 ? 255 : 0},${g > 0 ? 255 : 0},${g > 0 ? 255 : 0},${Math.abs(g) / 400})`; c.fillRect(rand() * size, rand() * size, 2, 2); }
  if (kind === 'concrete') {
    // Slightly different shades per slab, then the joints and a few oil and rubber stains.
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = `rgba(0,0,0,${rand() * .06})`; c.fillRect(x * 64, y * 64, 64, 64); }
    c.fillStyle = 'rgba(40,40,38,.55)';
    for (let k = 0; k <= 4; k++) { c.fillRect(k * 64 - 1, 0, 2, size); c.fillRect(0, k * 64 - 1, size, 2); }
    for (let i = 0; i < 7; i++) { const r = 6 + rand() * 18; const grad = c.createRadialGradient(0, 0, 0, 0, 0, r); grad.addColorStop(0, 'rgba(30,28,24,.28)'); grad.addColorStop(1, 'rgba(30,28,24,0)');
      c.save(); c.translate(rand() * size, rand() * size); c.scale(1, .5 + rand()); c.fillStyle = grad; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.restore(); }
  } else {
    // Rubber and wear down the middle of the lane.
    const grad = c.createLinearGradient(0, 0, size, 0); grad.addColorStop(.3, 'rgba(0,0,0,0)'); grad.addColorStop(.5, 'rgba(10,10,10,.22)'); grad.addColorStop(.7, 'rgba(0,0,0,0)');
    c.fillStyle = grad; c.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

/** A box whose top face tiles a paving texture every PAVE metres (its other faces are too thin to matter). */
export function pavedBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / PAVE, uv.getY(i) * d / PAVE);
  return g;
}

// A taxiway sign's face: black on yellow for where you are, yellow on black for where to go.
function signTexture(parts) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
  const c = canvas.getContext('2d'), w = canvas.width / parts.length;
  parts.forEach(([text, kind], i) => {
    c.fillStyle = kind === 'here' ? '#111' : kind === 'runway' ? '#c0281f' : '#e7bf2c'; c.fillRect(i * w, 0, w, 96);
    c.fillStyle = kind === 'here' ? '#e7bf2c' : kind === 'runway' ? '#fff' : '#111';
    c.font = 'bold 60px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, i * w + w / 2, 50);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function hubMaterials() {
  const m = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
  return {
    taxi: m(0xffffff, { roughness: .95, map: pavingTexture('asphalt') }), apron: m(0xffffff, { roughness: .97, map: pavingTexture('concrete') }), yellow: m(0xe8c13a, { roughness: .8 }),
    shoulder: m(0x5d6558, { roughness: 1 }), terminalWall: m(0xd9dcd6, { roughness: .6 }), glass: litAtNight(m(0x3d6273, { roughness: .12, metalness: .45 })),
    roof: m(0x7c8589, { roughness: .5, metalness: .3 }), concrete: m(0xb4b2a8), red: m(0xb2302a), bridge: m(0xc9ccc8, { roughness: .5, metalness: .25 }),
    signRed: m(0xc0281f, { emissive: 0x3a0806 }), signYellow: m(0xe7bf2c, { emissive: 0x2a2205 }), dark: m(0x24282a),
    lamp: new THREE.MeshBasicMaterial({ color: 0x6f8dff }), green: new THREE.MeshBasicMaterial({ color: 0x7dff9a }), white: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
    papiRed: new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
  };
}

/**
 * Builds the hub into `group` (a networkField group for `airport`). `kit` carries the
 * world's helpers. Returns the parts the
 * caller adds after batching (`parts`: instanced meshes, light points, signs) and
 * `update(time)`, which moves the traffic. `kit` is { materials, localGround, vaultGeometry }.
 */
export function buildHub(group, airport, kit) {
  const { materials } = kit, h = hubMaterials(), L = airport.runwayLength, half = L / 2;
  const z = along => half - along;
  const box = (w, height, d, x, y, zz, mat) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), mat); mesh.position.set(x, y, zz); group.add(mesh); return mesh; };
  const strip = (x0, x1, a0, a1, y, mat) => {
    const w = Math.abs(x1 - x0), d = Math.abs(a1 - a0), mesh = new THREE.Mesh(mat === h.taxi || mat === h.apron ? pavedBox(w, .3, d) : new THREE.BoxGeometry(w, .3, d), mat);
    mesh.position.set((x0 + x1) / 2, y, z((a0 + a1) / 2)); group.add(mesh); return mesh;
  };
  const instanced = [], lights = { blue: [], green: [], white: [], red: [] };

  // Runways: the main one and the parallel, each with shoulders, markings and centreline lights.
  const runways = [{ cross: 0, along: [0, L], names: ['01R', '19L'] }, { cross: airport.parallel.cross, along: airport.parallel.along, names: ['01L', '19R'] }];
  for (const r of runways) {
    const W = airport.runwayWidth, length = r.along[1] - r.along[0], mid = (r.along[0] + r.along[1]) / 2, x = r.cross;
    box(W + 16, .32, length + 120, x, -.05, z(mid), h.shoulder);
    box(W, .45, length, x, 0, z(mid), materials.runway);
    for (const [end, text] of [[r.along[0], r.names[0]], [r.along[1], r.names[1]]]) {
      const inward = end === r.along[0] ? 1 : -1, zz = d => z(end + inward * d);
      for (let i = 0; i < 12; i++) { const bx = x - W / 2 + 3 + (W - 6) / 12 * (i + .5); if (Math.abs(bx - x) > 1.5) box(1.8, .1, 30, bx, .36, zz(21), materials.stripe); }
      const number = new THREE.Mesh(new THREE.PlaneGeometry(26, 24), designatorMaterial(text));
      number.rotation.set(-Math.PI / 2, 0, inward > 0 ? 0 : Math.PI); number.position.set(x, .6, zz(70)); group.add(number);
      for (const s of [-1, 1]) box(9, .1, 45, x + s * W * .26, .37, zz(400), materials.stripe);
      for (const d of [150, 550, 700, 850]) for (const s of [-1, 1]) for (const k of [-1, 1]) box(1.8, .1, 22, x + s * (W * .26 + k * 2.4), .37, zz(d), materials.stripe);
      // PAPI: four boxes left of the touchdown zone, two showing red and two white from the approach.
      for (let k = 0; k < 4; k++) { box(2.4, 1.1, 1.4, x - W / 2 - 16 - k * 9, .8, zz(380), h.dark); box(1.6, .7, .2, x - W / 2 - 16 - k * 9, .9, zz(380) + inward * .75, k < 2 ? h.white : h.papiRed); }
    }
    for (let d = r.along[0] + 90; d < r.along[1] - 90; d += 50) box(.9, .1, 30, x, .36, z(d), materials.stripe);
    for (const s of [-1, 1]) box(.8, .1, length - 6, x + s * (W / 2 - 1.2), .36, z(mid), materials.stripe);
    for (let d = r.along[0] + 15; d < r.along[1]; d += 30) lights.white.push([x, .55, z(d)]);
    // Edge light halos (with thresholds, ends and approach lights) for the parallel; the main runway's come from world.js.
    if (x) {
      const sub = new THREE.Group(); sub.position.set(x, 0, z(mid)); group.add(sub);
      const edges = []; for (let d = 0; d <= length; d += 60) for (const s of [-1, 1]) edges.push(s * (W / 2 + 2.5), .9, length / 2 - d);
      instanced.push({ parent: sub, object: runwayGlow({ edges, half: length / 2, width: W, length }, materials.glow, kit.localGround(sub)) });
      for (let d = 0; d <= length; d += 60) for (const s of [-1, 1]) lights.white.push([x + s * (W / 2 + 2.5), .9, z(r.along[0] + d)]);
    }
  }

  // Taxiways: A east of the main runway, B between the runways, and the connectors;
  // yellow centrelines, blue edge lights, hold bars short of each runway, and signs.
  const T = HUB.taxiWidth, line = (x0, x1, a0, a1) => strip(x0, x1, a0, a1, .33, h.yellow);
  const taxiAlong = (x, a0, a1) => {
    strip(x - T / 2 - 6, x + T / 2 + 6, a0, a1, -.04, h.shoulder); strip(x - T / 2, x + T / 2, a0, a1, .12, h.taxi);
    line(x - .4, x + .4, a0 + 10, a1 - 10);
    for (let a = a0; a <= a1; a += 45) for (const s of [-1, 1]) lights.blue.push([x + s * (T / 2 + 1), .45, z(a)]);
  };
  taxiAlong(HUB.taxiA, 0, L); taxiAlong(HUB.taxiB, airport.parallel.along[0], airport.parallel.along[1]);
  for (const [along, from, to] of HUB.connectors) {
    const x0 = Math.min(from, to), x1 = Math.max(from, to);
    strip(x0, x1, along - T / 2 - 6, along + T / 2 + 6, -.05, h.shoulder); strip(x0, x1, along - T / 2, along + T / 2, .11, h.taxi);
    line(x0 + 10, x1 - 10, along - .4, along + .4);
    for (let x = x0 + 30; x < x1 - 10; x += 45) for (const s of [-1, 1]) lights.blue.push([x, .45, z(along + s * (T / 2 + 1))]);
    // Hold short of every runway the connector meets: bars 75 m from its centreline, a red sign beside them.
    for (const r of runways) {
      if (r.cross <= x0 || r.cross >= x1 || along < r.along[0] - 1 || along > r.along[1] + 1) continue;
      for (const s of [-1, 1]) {
        const hx = r.cross + s * 75;
        for (const k of [-1.2, -.4, .4, 1.2]) box(.3, .1, T - 2, hx + k * s, .35, z(along), h.yellow);
        box(1.2, 1.3, 4.5, hx + s * 2, .9, z(along + T / 2 + 6), h.signRed);
        box(.3, .9, 4, hx + s * 2.6, .9, z(along + T / 2 + 6), h.signYellow);
      }
    }
  }

  // The apron, its stand markings, and the cargo apron.
  const A = HUB.apron, C = HUB.cargo;
  strip(A.cross[0], A.cross[1] + 30, A.along[0], A.along[1], .1, h.apron);
  strip(C.cross[0], C.cross[1], C.along[0], C.along[1], .1, h.apron);
  const stands = hubStands();
  for (const s of stands) {
    const dir = s.heading ? 1 : -1;
    line(s.cross - .3, s.cross + .3, s.along - dir * 20, s.along + dir * 30);
    strip(s.cross - 20, s.cross + 20, s.along + dir * 34, s.along + dir * 34.6, .33, h.yellow);
  }

  // Terminal: a long glazed hall with a curved roof line, and two piers out to the gates with jet bridges.
  const tm = HUB.terminal, tMid = (tm.along[0] + tm.along[1]) / 2, tLen = tm.along[1] - tm.along[0], tX = (tm.cross[0] + tm.cross[1]) / 2, tW = tm.cross[1] - tm.cross[0];
  box(tW, tm.height, tLen, tX, tm.height / 2, z(tMid), h.terminalWall);
  box(1.2, tm.height - 4, tLen - 20, tm.cross[0] - .2, tm.height / 2 + 1, z(tMid), h.glass);
  for (let a = tm.along[0] + 30; a < tm.along[1]; a += 60) box(1.6, tm.height + .4, 1.6, tm.cross[0] - .6, tm.height / 2, z(a), h.terminalWall);
  const vault = new THREE.Mesh(kit.vaultGeometry(tW + 8, tLen + 8, 9), h.roof); vault.position.set(tX, tm.height, z(tMid)); group.add(vault);
  for (const pier of HUB.piers) {
    const reach = tm.cross[0] - HUB.pierReach;
    box(reach, 9, HUB.pierWidth, HUB.pierReach + reach / 2, 6.5, z(pier), h.terminalWall);
    for (const s of [-1, 1]) box(reach - 4, 4.5, .8, HUB.pierReach + reach / 2, 7, z(pier + s * (HUB.pierWidth / 2 + .1)), h.glass);
    box(reach + 2, .9, HUB.pierWidth + 2, HUB.pierReach + reach / 2, 11.4, z(pier), h.roof);
    for (const cross of HUB.gates) for (const s of [-1, 1]) {
      // A jet bridge: a short tunnel out from the pier to the parked aircraft's door, on a leg.
      const bz = z(pier + s * (HUB.pierWidth / 2 + 5));
      box(3.2, 3, 10, cross - 6, 5.2, bz, h.bridge); box(3.6, 3.4, 3.6, cross - 6, 5.2, z(pier + s * (HUB.pierWidth / 2 + 10.5)), h.bridge);
      box(.6, 4, .6, cross - 6, 2, z(pier + s * (HUB.pierWidth / 2 + 9)), h.dark);
    }
  }

  // Control tower: a tapering shaft, a glazed cab and its roof and mast.
  const tw = HUB.tower, shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.5, tw.height, 16), h.concrete);
  shaft.position.set(tw.cross, tw.height / 2, z(tw.along)); group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(10, 7.5, 7, 12), h.glass); cab.position.set(tw.cross, tw.height + 3.5, z(tw.along)); group.add(cab);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.4, 12), h.roof); lid.position.set(tw.cross, tw.height + 7.7, z(tw.along)); group.add(lid);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, 12, 6), h.red); mast.position.set(tw.cross, tw.height + 14, z(tw.along)); group.add(mast);
  box(26, 12, 30, tw.cross + 40, 6, z(tw.along), h.concrete);

  // Cargo sheds, and maintenance hangars at the south end, each with its apron.
  for (const a of [2600, 2800]) { box(70, 14, 80, 520, 7, z(a), h.concrete); box(72, 1, 82, 520, 14.5, z(a), h.roof); }
  for (const a of HUB.hangars) {
    strip(300, 470, a - 45, a + 45, .1, h.apron);
    box(64, 22, 78, 510, 11, z(a), materials.wall);
    const roof = new THREE.Mesh(kit.vaultGeometry(66, 80, 9), materials.roof); roof.position.set(510, 22, z(a)); group.add(roof);
    box(.4, 18, 60, 477.8, 9.5, z(a), h.dark);
  }

  // Apron vehicles: tugs by the noses, fuel trucks and buses by the wings, baggage carts in trains.
  const vehicle = (w, height, d, color) => ({ geometry: new THREE.BoxGeometry(w, height, d).translate(0, height / 2 + .3, 0), material: new THREE.MeshStandardMaterial({ color, roughness: .7 }), spots: [] });
  const fleet = { tug: vehicle(2.4, 1.6, 4.5, 0xe4b82c), fuel: vehicle(2.6, 3.2, 9, 0xeeeeea), bus: vehicle(2.7, 3.2, 13, 0x2b5fa0), cart: vehicle(1.6, 1.2, 3, 0x9aa0a3) };
  stands.forEach((s, i) => {
    const dir = s.heading ? 1 : -1;
    fleet.tug.spots.push([s.cross + 4, s.along - dir * 23, 0]);
    if (i % 2) fleet.fuel.spots.push([s.cross + 16, s.along + dir * 22, Math.PI / 2]);
    if (i % 3 === 0) fleet.bus.spots.push([s.cross - 18, s.along + dir * 30, 0]);
    for (let k = 0; k < 3; k++) fleet.cart.spots.push([s.cross + 8 + k * 3.6, s.along + dir * 10, Math.PI / 2]);
  });
  const dummy = new THREE.Object3D();
  for (const v of Object.values(fleet)) {
    const mesh = new THREE.InstancedMesh(v.geometry, v.material, v.spots.length);
    v.spots.forEach(([x, a, yaw], i) => { dummy.position.set(x, .1, z(a)); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    instanced.push({ parent: group, object: mesh });
  }

  // Parked airliners at every gate: the full model near the field, card impostors from afar (world.js airportDetail).
  const gate = mesh => { stands.forEach((s, i) => { dummy.position.set(s.cross, .2, z(s.along)); dummy.rotation.set(0, s.heading, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); }); return mesh; };
  for (const { material, geometry } of parkedAirliner()) {
    const mesh = gate(new THREE.InstancedMesh(geometry, material, stands.length));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.lod = 'near';
    instanced.push({ parent: group, object: mesh });
  }
  const cards = impostorCards('airliner', () => createAircraft('airliner'));
  if (cards) { const far = gate(new THREE.InstancedMesh(cards.geometry, cards.material, stands.length)); far.userData.lod = 'far'; instanced.push({ parent: group, object: far }); }

  // Small lights as instanced spheres: blue taxiway edges, white runway centrelines and edges.
  const bulb = new THREE.SphereGeometry(.35, 6, 4);
  for (const [name, mat] of [['blue', h.lamp], ['white', h.white]]) {
    const list = lights[name];
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(bulb, mat, list.length);
    list.forEach(([x, y, zz], i) => { dummy.position.set(x, y, zz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    instanced.push({ parent: group, object: mesh });
  }
  // Floodlight masts round the apron, each with a bank of lamps facing the stands, and its pool of light at night.
  const floods = [], pools = [];
  for (const a of [1080, 1300, 1650, 2000, 2250]) {
    box(.8, 32, .8, 300, 16, z(a), h.concrete);
    box(5, 1.6, 1.4, 300.8, 32, z(a), h.dark);
    for (const k of [-1.6, 0, 1.6]) { box(.3, .9, 1.1, 302.6, 32, z(a) + k, h.white); floods.push({ position: [303.2, 32, z(a) + k], color: 'flood' }); }
    pools.push([255, .5, z(a)]);
  }
  instanced.push({ parent: group, object: floodPools(pools, 64) });
  // By night every taxiway edge glows blue and every runway centreline white, with the floodlights' lamps.
  instanced.push({ parent: group, object: glowPoints([...lights.blue.map(position => ({ position, color: 'taxi' })), ...lights.white.map(position => ({ position, color: 'edge' })), ...floods], materials.glow) });

  // Signs: where you are and where to go, beside taxiway A at its junctions, readable as you taxi past.
  const signs = [[2050, [['A', 'here'], ['↑ 01R', 'go'], ['APRON →', 'go']]], [1150, [['A', 'here'], ['01R ↑', 'go'], ['TERMINAL →', 'go']]],
    [1600, [['A', 'here'], ['01R-19L', 'runway'], ['B ←', 'go']]], [2500, [['A', 'here'], ['01R-19L', 'runway'], ['CARGO ↑', 'go']]], [0, [['A', 'here'], ['01R', 'runway'], ['B ←', 'go']]]];
  for (const [along, faces] of signs) {
    const face = signTexture(faces), mat = face ? new THREE.MeshBasicMaterial({ map: face }) : h.signYellow;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(.3, 1.2, 7), [h.dark, mat, h.dark, h.dark, h.dark, h.dark]);
    sign.position.set(HUB.taxiA + HUB.taxiWidth / 2 + 9, 1.1, z(along + HUB.taxiWidth / 2 + 14)); sign.rotation.y = Math.PI;
    instanced.push({ parent: group, object: sign });
  }

  // The traffic: one instance of each airliner part per route, moved every frame by update().
  const timings = HUB_TRAFFIC.map(r => routeLegs(r)), traffic = parkedAirliner().map(({ material, geometry }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, HUB_TRAFFIC.length);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'hub traffic';
    instanced.push({ parent: group, object: mesh });
    return mesh;
  });
  const pose = new THREE.Object3D(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  pose.rotation.order = 'YXZ';
  // Each airliner's navigation lights, strobes and beacon (nav-lights.js): a 737's span, height and length.
  const trafficLights = materials.glow ? aircraftLights(new THREE.Vector3(34, 12, 38), materials.glow, HUB_TRAFFIC.length) : null;
  if (trafficLights) instanced.push({ parent: group, object: trafficLights.points });
  function update(time) {
    HUB_TRAFFIC.forEach((route, i) => {
      const p = trafficPose(route, time, timings[i]);
      // Yaw 0 runs along increasing `along`, which is -z here; the 737's nose is local -z.
      pose.position.set(p.cross, .2 + p.y, z(p.along)); pose.rotation.set(p.pitch, -p.yaw, 0); pose.updateMatrix();
      for (const mesh of traffic) mesh.setMatrixAt(i, p.shown ? pose.matrix : hidden);
      trafficLights?.place(i, pose.matrix, p.shown);
    });
    for (const mesh of traffic) mesh.instanceMatrix.needsUpdate = true;
    trafficLights?.commit();
  }
  update(0);
  return { parts: instanced, update };
}
