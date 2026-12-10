// Airfield dressing: what turns a runway and a slab into an airport. For every
// field but the hub (src/hub-airport.js), in the field's group frame (x is `cross`,
// metres right of the runway's centreline; z is half the runway minus `along`):
//   - paved fields: a concrete apron, a parallel taxiway where there is room, the
//     taxiway stubs' yellow centrelines and hold bars, and PAPIs at both ends;
//   - lit fields: blue taxiway edge lights and a beacon on its mast;
//   - every field: aircraft parked on the apron that suit it, a fuel station, and
//     the segmented circle round the windsock;
//   - every field with a circuit clear of the terrain: one of those aircraft
//     flying circuits all day (src/circuit-traffic.js).
// Static parts go into the group for world.js to batch; instanced parts (parked
// and flying aircraft, and lights) are returned for it to add afterwards.
import * as THREE from 'three';
import { pavedBox } from './hub-airport.js';
import { makePaved } from './pavement.js';
import { parkAircraft } from './parked-aircraft.js';
import { circuitRoute, flyCircuit } from './circuit-traffic.js';
import { floodPools } from './airport-night.js';

/** Which aircraft stand on each kind of field's apron, in order along it. */
export const PARKED = Object.freeze({
  valley: ['trainer', 'bush', 'commuter', 'utility', 'biplane', 'trainer'],
  regional: ['regional', 'commuter', 'trainer', 'utility', 'commuter'],
  grass: ['biplane', 'trainer', 'ultralight'],
  lakeside: ['trainer', 'utility', 'commuter', 'motorglider'],
  mountain: ['bush', 'trainer'],
  coastal: ['commuter', 'utility', 'trainer'],
  commercial: ['airliner', 'regional', 'commuter', 'regional'],
  farm: ['biplane', 'ultralight'],
  altiport: ['bush', 'trainer'],
  glacier: ['bush', 'utility'],
  pass: ['bush'],
  alpage: ['bush', 'biplane'],
  island: ['commuter', 'trainer', 'utility', 'bush', 'commuter'],
  islet: ['bush', 'ultralight'],
  lakeland: ['bush', 'utility', 'trainer', 'bush'],
});
// Fields whose buildings stand off the usual row: Alpine Field's terminal is near the runway, so its aircraft park in front of it.
const ROW = { 'alpine-field': 72 };
// Wingspans (m) for spacing the stands; models are near these.
const SPAN = { trainer: 11, bush: 13, commuter: 19, utility: 15, biplane: 9, regional: 27, airliner: 36, ultralight: 10, motorglider: 17 };

/** The field's apron geometry in its frame: `side` (+1 east of the runway), near and far edges, and along range. */
export function apronFrame(airport) {
  const a = airport.apron, side = Math.sign(a.cross[0] + a.cross[1]);
  return { side, near: side > 0 ? a.cross[0] : a.cross[1], far: side > 0 ? a.cross[1] : a.cross[0], along: a.along };
}

/**
 * Where the field's aircraft park: { type, along, cross, yaw } each, in a row down
 * the apron between its taxi lane and its buildings, noses toward the runway.
 */
export function parkingSpots(airport) {
  const types = PARKED[airport.kind] ?? [], { side, near, far, along } = apronFrame(airport), spots = [];
  // Clear of the taxi lane by the runway and of the buildings along the far edge
  // (the big terminals stand deeper than the small fields' huts and hangars).
  const big = ['regional', 'commercial', 'international'].includes(airport.kind);
  const band = [near + side * 14, far - side * (big ? 46 : 34)], cross = ROW[airport.id] ?? (band[0] + band[1]) / 2;
  if ((band[1] - band[0]) * side < 10) return spots;
  let at = along[0] + 18;
  for (const type of types) {
    const span = SPAN[type] ?? 14;
    if (at + span > along[1] - 12) break;
    spots.push({ type, along: at + span / 2, cross, yaw: side * Math.PI / 2 });
    at += span + 9;
  }
  return spots;
}

let paving = null;
const surfaces = () => paving ??= {
  apron: makePaved(new THREE.MeshStandardMaterial({ color: 0xa3a69e, roughness: .97 }), 'concrete'),
  taxi: makePaved(new THREE.MeshStandardMaterial({ color: 0x3a3f41, roughness: .95 }), 'asphalt'),
  yellow: makePaved(new THREE.MeshStandardMaterial({ color: 0xe8c13a, roughness: .8 }), 'paint'),
  white: new THREE.MeshStandardMaterial({ color: 0xf0efe8, roughness: .8 }),
  tank: new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: .5, metalness: .3 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb2302a, roughness: .7 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: .8 }),
  papiWhite: new THREE.MeshBasicMaterial({ color: 0xfff6dc }), papiRed: new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
  blue: new THREE.MeshBasicMaterial({ color: 0x6f8dff }), beaconGreen: new THREE.MeshBasicMaterial({ color: 0x7dff9a }),
};

/**
 * Dresses a field's `group` (its runway `airport` in the group's frame). Returns
 * { parts } to add after batching, `update(time)` (null if nothing moves) and, at a
 * lit field, `lights`: its taxiway, beacon and floodlight halos for runway-glow.js.
 * Given a `later` list, its circuit aircraft and parked aircraft (models baked and
 * impostors drawn, the dearest part of a field) are not among the parts: a function
 * pushed onto `later` builds them and adds them to `group` when called; until then
 * `update` has no aircraft to move.
 */
export function dressField(group, airport, materials, later = null) {
  const m = surfaces(), L = airport.runwayLength, W = airport.runwayWidth, half = L / 2, paved = airport.surface === 'asphalt';
  const z = along => half - along, { side, near, far, along: apronAlong } = apronFrame(airport), extra = [], blue = [], green = [], stops = [], night = [];
  const box = (w, h, d, x, y, zz, mat, geometry) => { const mesh = new THREE.Mesh(geometry ?? new THREE.BoxGeometry(w, h, d), mat); mesh.position.set(x, y, zz); group.add(mesh); return mesh; };
  const apronLength = apronAlong[1] - apronAlong[0], apronDepth = Math.abs(far - near), apronMid = (apronAlong[0] + apronAlong[1]) / 2;

  if (paved) {
    // Concrete over the apron, a little proud of the old slab.
    box(0, 0, 0, (near + far) / 2, .18, z(apronMid), m.apron, pavedBox(apronDepth, .3, apronLength));
    // A parallel taxiway where there is room between the runway and the apron, joined at each end.
    const gap = Math.abs(near) - W / 2, tx = side * (W / 2 + gap / 2);
    if (L >= 1200 && gap >= 45) {
      box(0, 0, 0, tx, .14, 0, m.taxi, pavedBox(15, .3, L - 40));
      box(.5, .1, L - 60, tx, .31, 0, m.yellow);
      for (const end of [30, L - 30]) {
        box(0, 0, 0, side * (W / 2 + gap / 4), .13, z(end), m.taxi, pavedBox(gap / 2 + 8, .3, 15));
        box(gap / 2 + 2, .1, .5, side * (W / 2 + gap / 4 + 1), .3, z(end), m.yellow);
      }
      for (let d = 40; d < L - 40; d += 50) for (const s of [-1, 1]) blue.push([tx + s * 8.5, .45, z(d)]);
      for (let d = 30; d < L - 30; d += 30) green.push([tx, .4, z(d)]);
    }
    // Centrelines and hold bars on each stub from the runway to the apron (where world.js draws them).
    const stubs = airport.kind === 'regional' ? [apronAlong[0] + 60, apronAlong[1] - 60] : airport.kind === 'commercial' ? [apronAlong[0] + 60, apronMid, apronAlong[1] - 60] : [apronMid];
    for (const along of stubs) {
      box(Math.abs(near) - W / 2 + 4, .1, .5, side * (W / 2 + (Math.abs(near) - W / 2) / 2), .33, z(along), m.yellow);
      for (const k of [-.6, 0, .6]) box(.3, .1, 13, side * (W / 2 + 14 + k), .34, z(along), m.yellow);
      // A stop bar of red lights across the stub at the hold, facing the aircraft coming from the apron.
      for (let off = -6; off <= 6; off += 2) stops.push([side * (W / 2 + 15.5), .45, z(along) + off]);
      for (let x = W / 2 + 8; x < Math.abs(near); x += 30) for (const s of [-1, 1]) blue.push([side * x, .45, z(along + s * 8.5)]);
      for (let x = W / 2 + 6; x < Math.abs(near); x += 15) green.push([side * x, .4, z(along)]);
    }
    // PAPIs: four boxes left of each touchdown zone, two showing white and two red from the approach.
    const aim = Math.min(300, L * .2);
    for (const [along, left, facing] of [[aim, -1, 1], [L - aim, 1, -1]]) for (let k = 0; k < 4; k++) {
      const x = left * (W / 2 + 14 + k * 8);
      box(2.2, 1, 1.3, x, .7, z(along), m.dark);
      box(1.5, .6, .2, x, .8, z(along) + facing * .7, k < 2 ? m.papiWhite : m.papiRed);
    }
  }

  // Fuel: a tank on a pad with a pump under a little canopy, at the apron's end; a bowser at the bigger fields.
  const fx = near + side * Math.min(apronDepth * .35, 30), fz = z(apronAlong[1] - 10);
  box(16, .25, 12, fx, .2, fz, paved ? m.dark : m.white);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 7, 14).rotateZ(Math.PI / 2), m.tank); tank.position.set(fx - side * 3, 1.9, fz + 2); group.add(tank);
  box(.9, 1.6, .6, fx + side * 3, 1.1, fz - 2, m.red);
  box(5, .3, 4, fx + side * 3, 3.2, fz - 2, m.white);
  for (const k of [-1.8, 1.8]) box(.2, 3, .2, fx + side * 3 + k, 1.6, fz - 2, m.dark);
  if (paved && apronDepth > 90) { box(2.5, 2.8, 8, fx + side * 9, 1.6, fz + 1, m.white); box(2.5, 1.6, 2.4, fx + side * 9, 1.1, fz - 4.4, m.red); }

  // The segmented circle round the windsock (opposite the apron, by the primary threshold).
  const wx = -side * (W / 2 + 25), wz = z(160);
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; const seg = box(4.5, .4, 1, wx + Math.cos(a) * 14, .2, wz + Math.sin(a) * 14, m.white); seg.rotation.y = -a + Math.PI / 2; }

  // Lit fields: a beacon on a mast by the buildings (white and green), and the taxiway lights.
  if (airport.lit) {
    const bx = far - side * 6, bz = z(apronAlong[0] + 6);
    box(.6, 18, .6, bx, 9, bz, m.dark);
    box(1.4, 1.2, 1.4, bx, 18.6, bz, m.beaconGreen);
    const bulb = new THREE.SphereGeometry(.35, 6, 4), lights = new THREE.InstancedMesh(bulb, m.blue, Math.max(1, blue.length)), d = new THREE.Object3D();
    blue.forEach(([x, y, zz], i) => { d.position.set(x, y, zz); d.updateMatrix(); lights.setMatrixAt(i, d.matrix); });
    lights.count = blue.length;
    if (blue.length) extra.push(lights);
    // By night: the taxiways' edges glow blue and their centrelines green, the beacon sweeps white and green,
    // and floodlight masts along the apron's runway side throw pools of light across it.
    night.push(...blue.map(position => ({ position, color: 'taxi' })), ...green.map(position => ({ position, color: 'centre' })),
      ...stops.map(position => ({ position, color: 'end', facing: [side, 0, 0] })));
    night.push({ position: [bx, 19.3, bz], color: 'beacon', flash: 0, rate: .4 }, { position: [bx, 19.3, bz], color: 'beaconGreen', flash: .5, rate: .4 });
    // A lamp over the windsock, so the wind can be read on short final.
    night.push({ position: [wx, 7.5, wz], color: 'sock' });
    const masts = [], step = Math.max(55, apronLength / Math.max(1, Math.round(apronLength / 75)));
    for (let a = apronAlong[0] + step / 2; a < apronAlong[1]; a += step) masts.push(a);
    const mx = near + side * 3, reach = Math.min(apronDepth * .45, 42), height = paved && apronDepth > 90 ? 24 : 16;
    for (const a of masts) {
      box(.5, height, .5, mx, height / 2, z(a), m.dark);
      box(1.2, .6, 3, mx + side * .4, height, z(a), m.dark);
      night.push({ position: [mx + side * 1.2, height - .3, z(a)], color: 'flood' });
    }
    extra.push(floodPools(masts.map(a => [mx + side * reach, .42, z(a)]), Math.max(28, Math.min(48, reach + 14))));
  }

  // The circuit aircraft, out of its stand while it flies.
  let circuit = null, update = null;
  try { circuit = circuitRoute(airport); } catch (error) { console.warn(`No circuit at ${airport.id}:`, error); }
  const fly = () => {
    try { return flyCircuit(circuit, half, undefined, materials?.glow ?? null); } catch (error) { console.warn(`No circuit ${circuit.type}:`, error); return null; }
  };
  if (circuit && !later) {
    const flyer = fly();
    if (flyer) { extra.push(...flyer.meshes); update = flyer.update; } else circuit = null;
  }
  // Parked aircraft, one instanced set per type.
  const byType = new Map();
  for (const s of parkingSpots(airport)) {
    if (circuit && s.along === circuit.stand.along) continue;
    if (!byType.has(s.type)) byType.set(s.type, []);
    byType.get(s.type).push([s.cross, .2, z(s.along), s.yaw]);
  }
  const park = () => {
    const parked = [];
    for (const [type, spots] of byType) {
      try { parked.push(...parkAircraft(type, spots)); } catch (error) { console.warn(`No parked ${type}:`, error); }
    }
    return parked;
  };
  if (later) {
    let flyer = null;
    if (circuit) update = time => flyer?.update(time);
    later.push(() => {
      flyer = circuit && fly();
      const parked = [...(flyer?.meshes ?? []), ...park()];
      if (parked.length) group.add(...parked);
    });
  }
  else extra.push(...park());
  return { parts: extra, update, lights: night };
}
