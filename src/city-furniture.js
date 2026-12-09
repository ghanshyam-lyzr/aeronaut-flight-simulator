// Calmeterre's street furniture, as pure data from the city's plan (city.js):
// lamps along the boulevards, the bridge and the promenade, a fountain with
// benches on the cathedral square, benches along the promenade facing the
// gorge, and a bus station, a kiosk, benches, lamps and trees on the station
// square. city-scenery.js draws it with the villages' kit (village-scenery.js).
import { groundHeight, hash } from './terrain.js';
import { CITY } from './city.js';

export const FURNITURE = Object.freeze({ bridgeLamp: 25, promenadeLamp: 36, promenadeBench: 40, squareLamp: 25, shelters: Object.freeze([-30, 0, 30]) });

/**
 * The furniture for `plan` (cityPlan()): { lamps: [{ x, z, y }], benches:
 * [{ x, z, y, rot }], shelters, kiosks, fountain: { x, z, y }, trees (as the
 * forest plants them) }.
 */
export function cityFurniture(plan) {
  const lamps = [], benches = [], shelters = [], kiosks = [], trees = [];
  const lampAt = (x, z, y = groundHeight(x, z) + .9) => lamps.push({ x, z, y });
  // Boulevards: a lamp at every other point along both kerbs.
  for (const s of plan.streets) if (s.kind === 'boulevard') s.points.forEach(([x, z], i) => {
    if (i % 2) return;
    const [nx, nz] = s.points[Math.min(i + 1, s.points.length - 1)], [px, pz] = s.points[Math.max(i - 1, 0)], l = Math.hypot(nx - px, nz - pz) || 1, ox = (nz - pz) / l, oz = -(nx - px) / l;
    for (const side of [-1, 1]) lampAt(x + ox * side * (s.width / 2 - 1.2), z + oz * side * (s.width / 2 - 1.2));
  });
  // The bridge: along both kerbs at deck height.
  const b = CITY.bridge, [dx, dz] = b.dir;
  for (let t = b.from + 12; t < b.to - 10; t += FURNITURE.bridgeLamp) for (const side of [-1, 1]) lampAt(b.x + dx * t - dz * side * (b.width / 2 - 1), b.z + dz * t + dx * side * (b.width / 2 - 1), b.deck + .3);
  // The promenade: lamps and benches on the town side (to the right of the path), the benches facing the gorge.
  const pr = plan.promenade;
  let along = 0, nextLamp = 10, nextBench = 25;
  for (let i = 1; i < pr.points.length; i++) {
    const [ax, az] = pr.points[i - 1], [bx, bz] = pr.points[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, tx = uz, tz = -ux;
    along += l;
    if (along >= nextLamp) { lampAt(bx + tx * (pr.width / 2 - 1), bz + tz * (pr.width / 2 - 1)); nextLamp += FURNITURE.promenadeLamp; }
    if (along >= nextBench) { const x = bx + tx * (pr.width / 2 - 1.8), z = bz + tz * (pr.width / 2 - 1.8); benches.push({ x, z, y: groundHeight(x, z) + .9, rot: Math.atan2(-tx, -tz) }); nextBench += FURNITURE.promenadeBench; }
  }
  // The cathedral square: a fountain before the west front, benches round it, lamps along the long edges.
  const c = CITY.cathedral, [sw, sd] = CITY.oldTown.square, fx = c.x - 56, fy = groundHeight(fx, c.z) + .5, fountain = { x: fx, z: c.z, y: fy - .45 };
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; benches.push({ x: fx + Math.cos(a) * 9, z: c.z + Math.sin(a) * 9, y: fy, rot: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
  for (let x = -sw / 2 + 12; x <= sw / 2 - 12; x += FURNITURE.squareLamp) for (const side of [-1, 1]) lampAt(c.x + x, c.z + side * (sd / 2 - 3), fy + .4);
  // The station square: three bus shelters along the far side facing the hall, a kiosk, benches on the
  // hall's side facing the square, lamps at the corners and trees along the far edge.
  const st = CITY.station, [sx, sz] = st.dir, px = -sz, pz = sx, q = plan.plazas[1], qy = groundHeight(q.x, q.z) + .9;
  const at = (a, p) => ({ x: q.x + sx * a + px * p, z: q.z + sz * a + pz * p });
  for (const a of FURNITURE.shelters) shelters.push({ ...at(a, 24), y: qy, rot: Math.atan2(-px, -pz) });
  kiosks.push({ ...at(42, -8), y: qy });
  for (const a of [-22, 22]) benches.push({ ...at(a, -14), y: qy, rot: Math.atan2(px, pz) });
  for (const [a, p] of [[-46, -31], [46, -31], [-46, 31], [46, 31], [0, -31]]) { const l = at(a, p); lampAt(l.x, l.z, qy); }
  for (const a of [-45, -15, 15, 45]) { const t = at(a, 33); trees.push([t.x, groundHeight(t.x, t.z) - 2, t.z, .7, hash(Math.round(a) + 50, 7), 1, .75]); }
  return { lamps, benches, shelters, kiosks, fountain, trees };
}
