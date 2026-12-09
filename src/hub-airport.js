// A hub airport: Calmeterre International drawn as a major field rather than a
// runway and a row of sheds. Two parallel runways with full markings and lights,
// a taxiway network with centrelines, hold bars, edge lights and signs, a large
// apron with stand markings, a glazed terminal with two piers and jet bridges,
// parked airliners at the gates, a control tower, cargo sheds, hangars and apron
// vehicles.
//
// Everything is built in the field's group frame (as world.js networkField): x is
// `cross`, metres right of the main runway's centreline, and z is half the runway
// length minus `along`, metres from its primary threshold. Static parts are merged
// by material (batchStatic); lights, vehicles and parked airliners are instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runwayGlow } from './runway-glow.js';
import { create737 } from './airliner.js';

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

let airlinerParts = null;
/** The 737 once, its meshes baked into one geometry per material, ready to instance at every stand. */
function parkedAirliner() {
  if (airlinerParts) return airlinerParts;
  const plane = create737(), byMaterial = new Map();
  plane.group.updateMatrixWorld(true);
  plane.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material)) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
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

function hubMaterials() {
  const m = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
  return {
    taxi: m(0x30373a, { roughness: .95 }), apron: m(0x9ea39b, { roughness: .97 }), yellow: m(0xe8c13a, { roughness: .8 }),
    shoulder: m(0x5d6558, { roughness: 1 }), terminalWall: m(0xd9dcd6, { roughness: .6 }), glass: m(0x3d6273, { roughness: .12, metalness: .45 }),
    roof: m(0x7c8589, { roughness: .5, metalness: .3 }), concrete: m(0xb4b2a8), red: m(0xb2302a), bridge: m(0xc9ccc8, { roughness: .5, metalness: .25 }),
    signRed: m(0xc0281f, { emissive: 0x3a0806 }), signYellow: m(0xe7bf2c, { emissive: 0x2a2205 }), dark: m(0x24282a),
    lamp: new THREE.MeshBasicMaterial({ color: 0x6f8dff }), green: new THREE.MeshBasicMaterial({ color: 0x7dff9a }), white: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
    papiRed: new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
  };
}

/**
 * Builds the hub into `group` (a networkField group for `airport`). `kit` carries the
 * world's helpers. Returns the parts the
 * caller adds after batching: instanced meshes and light points.
 * `kit` is { materials, localGround, vaultGeometry }.
 */
export function buildHub(group, airport, kit) {
  const { materials } = kit, h = hubMaterials(), L = airport.runwayLength, half = L / 2;
  const z = along => half - along;
  const box = (w, height, d, x, y, zz, mat) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), mat); mesh.position.set(x, y, zz); group.add(mesh); return mesh; };
  const strip = (x0, x1, a0, a1, y, mat) => box(Math.abs(x1 - x0), .3, Math.abs(a1 - a0), (x0 + x1) / 2, y, z((a0 + a1) / 2), mat);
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

  // Parked airliners at every gate.
  for (const { material, geometry } of parkedAirliner()) {
    const mesh = new THREE.InstancedMesh(geometry, material, stands.length);
    stands.forEach((s, i) => { dummy.position.set(s.cross, .2, z(s.along)); dummy.rotation.set(0, s.heading, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.castShadow = true; mesh.receiveShadow = true;
    instanced.push({ parent: group, object: mesh });
  }

  // Small lights as instanced spheres: blue taxiway edges, white runway centrelines and edges.
  const bulb = new THREE.SphereGeometry(.35, 6, 4);
  for (const [name, mat] of [['blue', h.lamp], ['white', h.white]]) {
    const list = lights[name];
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(bulb, mat, list.length);
    list.forEach(([x, y, zz], i) => { dummy.position.set(x, y, zz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    instanced.push({ parent: group, object: mesh });
  }
  return instanced;
}
