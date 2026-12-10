// Saint-Aubry as a terrace town, as pure data (no three.js): a station square
// at the Ligne de la Calme's end, the Avenue de la Gare from it to the old
// village square, the Boulevard du Plateau across it, both lined with blocks of
// flats and cross lanes of houses, and the Promenade de la Terrasse along the
// rim of the plateau over the lowland, with a balustrade on the edge, lamps,
// benches, trees and a row of hotels and cafés facing the view. world.js builds
// the flats, houses and hotels with the kit; saint-aubry-scenery.js draws the
// rest. The old village (VILLAGES[15]) keeps its square and church.
import { groundHeight, hash } from './terrain.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

const flats = (floors, shops) => Object.freeze({ depth: 14, front: Object.freeze([16, 26]), floors, shops });
export const SAINT_AUBRY = Object.freeze({
  name: 'Saint-Aubry', x: 47500, z: 21000,
  // The station square beside the end of the line (landmarks.js: the track ends at (48300, 20500) coming from the north-east, its platform on the village side).
  station: Object.freeze({ x: 48290, z: 20400, w: 56, d: 44, hotel: Object.freeze({ w: 14, d: 28, floors: 5 }) }),
  // The Avenue de la Gare, from the station square to the village square; shops on the village half.
  gare: Object.freeze({ from: Object.freeze([48262, 20412]), to: Object.freeze([47545, 20940]), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5, flats: flats(3, (x, z) => x < 47900) }),
  // The Boulevard du Plateau, north to south across the avenue, from the fields to the rim; shops about the crossing.
  plateau: Object.freeze({ from: Object.freeze([47900, 19900]), to: Object.freeze([47900, 21360]), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5, flats: flats(4, (x, z) => Math.abs(z - 20680) < 350) }),
  // The terrace: for every `step` metres of a baseline on the plateau, the rim (where the ground falls under `rim` metres) is found `scan`-wards and the
  // promenade set `setback` metres back from it, in runs either side of the station.
  terrace: Object.freeze({ baseline: Object.freeze({ from: Object.freeze([48500, 19200]), to: Object.freeze([46700, 21500]) }), scan: Object.freeze([.78, .62]), rim: 100, reach: 1500, step: 12, setback: 14, width: 8, lamp: 30, bench: 40, tree: 24, gap: 110,
    hotels: Object.freeze({ every: 44, w: 14, d: 30, floors: 4, back: 6 }) }),
});

export const onStationSquare = (x, z, margin = 0) => Math.abs(x - SAINT_AUBRY.station.x) < SAINT_AUBRY.station.w / 2 + margin && Math.abs(z - SAINT_AUBRY.station.z) < SAINT_AUBRY.station.d / 2 + margin;
export const offGare = (x, z) => segmentDistance(x, z, SAINT_AUBRY.gare.from, SAINT_AUBRY.gare.to);
export const offPlateau = (x, z) => segmentDistance(x, z, SAINT_AUBRY.plateau.from, SAINT_AUBRY.plateau.to);

/** The promenade's runs along the rim ([x, z] each, smoothed; a run either side of the station), found once. */
let rimRuns = null;
export function terracePaths() {
  if (rimRuns) return rimRuns;
  const t = SAINT_AUBRY.terrace, [ax, az] = t.baseline.from, [bx, bz] = t.baseline.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, [sx, sz] = t.scan, s0 = SAINT_AUBRY.station, path = [];
  for (let s = 0; s <= L; s += t.step) {
    const x0 = ax + ux * s, z0 = az + uz * s;
    let d = 0;
    while (d < t.reach && groundHeight(x0 + sx * d, z0 + sz * d) >= t.rim) d += 4;
    if (d >= t.reach || d < 20) continue;
    const x = x0 + sx * (d - t.setback), z = z0 + sz * (d - t.setback);
    // The station and its square stand on the rim: the promenade stops either side of them.
    if (Math.hypot(x - s0.x, z - s0.z) < t.gap || Math.hypot(x - 48346, z - 20461) < t.gap) continue;
    path.push([x, z]);
  }
  const smooth = path.map((q, i) => { const slice = path.slice(Math.max(0, i - 2), i + 3).filter(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < t.step * 3); return [slice.reduce((a, r) => a + r[0], 0) / slice.length, slice.reduce((a, r) => a + r[1], 0) / slice.length]; });
  const runs = [[]];
  smooth.forEach((p, i) => { if (i && Math.hypot(p[0] - smooth[i - 1][0], p[1] - smooth[i - 1][1]) > t.step * 3) runs.push([]); runs.at(-1).push(p); });
  return rimRuns = runs.filter(r => r.length > 2);
}
const offTerrace = (x, z) => { let best = Infinity; for (const p of terracePaths()) for (let i = 1; i < p.length; i++) { const d = segmentDistance(x, z, p[i - 1], p[i]); if (d < best) best = d; } return best; };

/** True on the town's avenues, station square and terrace: no wood, hedge, orchard, farm, hamlet or village house stands here. */
export function inSaintAubry(x, z) {
  const s = SAINT_AUBRY.station;
  if (Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40) return true;
  if (offGare(x, z) < 100 || offPlateau(x, z) < 100) return true;
  const t = SAINT_AUBRY.terrace;
  if (x < t.baseline.to[0] - 200 || x > t.baseline.from[0] + 1200 || z < t.baseline.from[1] - 200 || z > t.baseline.to[1] + 1200) return false;
  return offTerrace(x, z) < 70;
}

/**
 * The town's plan: `houses` (kit records: the avenues' blocks and the cross lanes' houses, the station hotel, the
 * terrace's hotels), `streets` (two avenues, the lanes, the promenade's runs), `posts` (the balustrade), `lamps`,
 * `benches`, `trees` (as the forest plants them), `cars` and `station`. `blocked(x, z)` names ground that is
 * taken (the roads, the railway, the church, the village square).
 */
export function saintAubryPlan(blocked = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [], posts = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const clear = b => !blocked(b.x, b.z) && !onStationSquare(b.x, b.z, 2) && (!b.terrace || (offGare(b.x, b.z) > 44 && offPlateau(b.x, b.z) > 44)) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onStationSquare(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // The terrace first, so its frontage takes the rim; then each avenue's blocks keep off the other's corridor.
  terracePlan(place, streets, trees, lamps, benches, posts);
  const offFrontage = (x, z) => offTerrace(x, z) > 30;
  const cars = [
    ...avenuePlan(SAINT_AUBRY.gare, (b, limit) => offPlateau(b.x, b.z) > 32 && offFrontage(b.x, b.z) && place(b, limit), streets, trees, lamps, benches, blocked),
    ...avenuePlan(SAINT_AUBRY.plateau, (b, limit) => offGare(b.x, b.z) > 32 && offFrontage(b.x, b.z) && place(b, limit), streets, trees, lamps, benches, blocked),
  ];
  const station = stationPlan(place, lamps, benches, trees, cars);
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, trees, posts, station, cars,
    lamps: lamps.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/** The station square: its slab (tilted to the ground's fall), the Hôtel de la Gare on its north side (the platform lies south-east of it), a kiosk, lamps, benches, trees and a taxi rank. */
function stationPlan(place, lamps, benches, trees, cars) {
  const s = SAINT_AUBRY.station, y = groundHeight(s.x, s.z), h = s.hotel;
  place({ x: s.x, z: s.z - s.d / 2 - 3 - h.w / 2, w: h.w, d: h.d, angle: Math.PI / 2, h: h.floors * 3.2 + 1, kind: 'hotel', look: .45 }, 4);
  for (const [dx, dz] of [[-28, -18], [28, -18], [-28, 18], [28, 18]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: dz > 0 ? Math.PI : 0 });
  for (const dx of [-24, -12, 12, 24]) { const x = s.x + dx, z = s.z + s.d / 2 - 5, t = hash(Math.round(x), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, 1, .85]); }
  for (let i = 0; i < 5; i++) cars.push({ x: s.x - s.w / 2 + 4, z: s.z - 14 + i * 7, rot: 0, look: .3 + i * .13 });
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d), roll = Math.atan2(groundHeight(s.x + s.w / 2, s.z) - groundHeight(s.x - s.w / 2, s.z), s.w);
  return { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, roll, kiosk: { x: s.x - 14, z: s.z - 2, y: y + .5 } };
}

/** The terrace: the promenade's runs along the rim, their balustrade on the edge, lamps, benches facing the view, trees and hotels on the plateau side. */
function terracePlan(place, streets, trees, lamps, benches, posts) {
  const lf = SAINT_AUBRY.terrace, [sx, sz] = lf.scan, h = lf.hotels;
  for (const pts of terracePaths()) {
  streets.push({ points: pts, width: lf.width, kind: 'promenade' });
  let along = 0, nextLamp = 8, nextBench = 30, nextTree = 14, nextHotel = 24;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
    // The land side is away from the water the shore was found towards.
    let lx = uz, lz = -ux; if (lx * sx + lz * sz > 0) { lx = -lx; lz = -lz; }
    along += l;
    posts.push([(ax + bx) / 2 - lx * (lf.width / 2 - .4), (az + bz) / 2 - lz * (lf.width / 2 - .4), Math.atan2(ux, uz), l]);
    if (along >= nextLamp) { lamps.push({ x: bx + lx * (lf.width / 2 - 1), z: bz + lz * (lf.width / 2 - 1) }); nextLamp += lf.lamp; }
    if (along >= nextBench) { benches.push({ x: bx + lx * (lf.width / 2 - 1.8), z: bz + lz * (lf.width / 2 - 1.8), rot: Math.atan2(-lx, -lz) }); nextBench += lf.bench; }
    if (along >= nextTree) { const tx = bx + lx * (lf.width / 2 + 3), tz = bz + lz * (lf.width / 2 + 3), t = hash(Math.round(bx), 707); trees.push([tx, groundHeight(tx, tz) - 2, tz, .7 + t * .3, t, 1, .75 + t * .15]); nextTree += lf.tree; }
    if (along >= nextHotel) {
      const off = lf.width / 2 + h.back + h.w / 2, hx = bx + lx * off, hz = bz + lz * off, k = hash(Math.round(bx), 4242);
      place({ x: hx, z: hz, w: h.w, d: h.d, angle: Math.atan2(ux, uz), h: h.floors * 3.2 + 1, kind: 'hotel', look: k, terrace: true }, 3);
      nextHotel += h.every;
    }
  }
  }
}
