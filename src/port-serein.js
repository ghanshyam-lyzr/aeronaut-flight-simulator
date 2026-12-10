// Port Serein as a lakeside town, as pure data (no three.js): a station square
// at the Ligne de Verdance's terminus, the Avenue de la Gare from it to the old
// village square, the Avenue du Lac from the village square down to Lac Serein,
// both lined with blocks of flats and cross lanes of houses, and a lakefront
// promenade along the shore round the point, with a balustrade, lamps, benches,
// trees and a row of hotels facing the lake. world.js builds the flats, houses
// and hotels with the kit; port-serein-scenery.js draws the rest. The old
// village (VILLAGES[7]) keeps its square and church; its shore hamlet gives way.
import { groundHeight, hash } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

const flats = (floors, shops) => Object.freeze({ depth: 14, front: Object.freeze([16, 26]), floors, shops });
export const PORT_SEREIN = Object.freeze({
  name: 'Port Serein', x: -9200, z: 19800,
  // The station square beside the terminus (landmarks.js: the track ends at (-10600, 21300) heading north-east, its platform south-east of it).
  station: Object.freeze({ x: -10560, z: 21330, w: 64, d: 44, hotel: Object.freeze({ w: 14, d: 28, floors: 5 }) }),
  // The Avenue de la Gare, from the station square to the village square's west side; shops on the village half.
  gare: Object.freeze({ from: Object.freeze([-10542, 21306]), to: Object.freeze([-9262, 19764]), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5, flats: flats(3, (x, z) => x > -9750) }),
  // The Avenue du Lac, from the village square's east side down to the lakefront (its end found on the shore); shops on the lake half.
  lac: Object.freeze({ from: Object.freeze([-9160, 19745]), towards: Object.freeze([-7830, 20710]), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5, flats: flats(4, (x, z) => z > 20250) }),
  // The lakefront: for every `step` metres of a baseline inland, the shore is found `scan`-wards, the promenade set `setback` metres back from it.
  lakefront: Object.freeze({ baseline: Object.freeze({ from: Object.freeze([-7300, 20100]), to: Object.freeze([-9000, 21800]) }), scan: Object.freeze([Math.SQRT1_2, Math.SQRT1_2]), reach: 1600, step: 12, setback: 12, width: 8, lamp: 30, bench: 40, tree: 24,
    hotels: Object.freeze({ every: 44, w: 14, d: 30, floors: 4, back: 6 }) }),
});

export const onStationSquare = (x, z, margin = 0) => Math.abs(x - PORT_SEREIN.station.x) < PORT_SEREIN.station.w / 2 + margin && Math.abs(z - PORT_SEREIN.station.z) < PORT_SEREIN.station.d / 2 + margin;
export const offGare = (x, z) => segmentDistance(x, z, PORT_SEREIN.gare.from, PORT_SEREIN.gare.to);

/** The Avenue du Lac's end: along its line from the village until the lake, then back by the promenade and a margin. */
let lacEnd = null;
export function lacTo() {
  if (lacEnd) return lacEnd;
  const a = PORT_SEREIN.lac, [ax, az] = a.from, [tx, tz] = a.towards, L = Math.hypot(tx - ax, tz - az), ux = (tx - ax) / L, uz = (tz - az) / L, lf = PORT_SEREIN.lakefront;
  let s = 0;
  while (s < 3000 && groundHeight(ax + ux * s, az + uz * s) > WATER_LEVEL + 1.5) s += 2;
  s -= lf.setback + lf.width / 2 + 4;
  return lacEnd = [ax + ux * s, az + uz * s];
}
export const offLac = (x, z) => segmentDistance(x, z, PORT_SEREIN.lac.from, lacTo());

/** The promenade's path along the shore ([x, z] each, smoothed), found once. */
let shorePath = null;
export function lakefrontPath() {
  if (shorePath) return shorePath;
  const lf = PORT_SEREIN.lakefront, [ax, az] = lf.baseline.from, [bx, bz] = lf.baseline.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, [sx, sz] = lf.scan, path = [];
  for (let s = 0; s <= L; s += lf.step) {
    const x0 = ax + ux * s, z0 = az + uz * s;
    let d = 0;
    while (d < lf.reach && groundHeight(x0 + sx * d, z0 + sz * d) > WATER_LEVEL + 1.5) d += 4;
    if (d >= lf.reach || d < 20) continue;
    path.push([x0 + sx * (d - lf.setback), z0 + sz * (d - lf.setback)]);
  }
  return shorePath = path.map((q, i) => { const slice = path.slice(Math.max(0, i - 2), i + 3); return [slice.reduce((t, r) => t + r[0], 0) / slice.length, slice.reduce((t, r) => t + r[1], 0) / slice.length]; });
}
const offLakefront = (x, z) => { const p = lakefrontPath(); let best = Infinity; for (let i = 1; i < p.length; i++) { const d = segmentDistance(x, z, p[i - 1], p[i]); if (d < best) best = d; } return best; };

/** True on the town's avenues, station square and lakefront: no wood, hedge, orchard, farm, hamlet or village house stands here. */
export function inPortSerein(x, z) {
  const s = PORT_SEREIN.station;
  if (Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40) return true;
  if (offGare(x, z) < 100 || offLac(x, z) < 100) return true;
  const lf = PORT_SEREIN.lakefront;
  if (x < lf.baseline.to[0] - 200 || x > lf.baseline.from[0] + 1200 || z < lf.baseline.from[1] - 200 || z > lf.baseline.to[1] + 1200) return false;
  return offLakefront(x, z) < 70;
}

/**
 * The town's plan: `houses` (kit records: the avenues' blocks and the cross lanes' houses, the station hotel, the
 * lakefront's hotels), `streets` (two avenues, the lanes, the promenade), `posts` (the balustrade), `lamps`,
 * `benches`, `trees` (as the forest plants them), `cars`, `station` and `lac` (the Avenue du Lac's end).
 * `blocked(x, z)` names ground that is taken (the roads, the church, the village square).
 */
export function portSereinPlan(blocked = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [], posts = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    if (g < WATER_LEVEL + 1.8) return null;
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); if (h < WATER_LEVEL + 1.6) return null; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const clear = b => !blocked(b.x, b.z) && !onStationSquare(b.x, b.z, 2) && (b.kind !== 'hotel' || offLac(b.x, b.z) > 44) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onStationSquare(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  const cars = [...avenuePlan(PORT_SEREIN.gare, place, streets, trees, lamps, benches, blocked), ...avenuePlan({ ...PORT_SEREIN.lac, to: lacTo() }, place, streets, trees, lamps, benches, blocked)];
  const station = stationPlan(place, lamps, benches, trees, cars);
  lakefrontPlan(place, streets, trees, lamps, benches, posts);
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, trees, posts, station, cars, lac: lacTo(),
    lamps: lamps.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/** The station square: its slab (tilted to the ground's fall), the Hôtel de la Gare on its north side, a kiosk, lamps, benches, trees and a taxi rank. */
function stationPlan(place, lamps, benches, trees, cars) {
  const s = PORT_SEREIN.station, y = groundHeight(s.x, s.z), h = s.hotel;
  place({ x: s.x, z: s.z - s.d / 2 - 3 - h.w / 2, w: h.w, d: h.d, angle: Math.PI / 2, h: h.floors * 3.2 + 1, kind: 'hotel', look: .45 }, 3);
  for (const [dx, dz] of [[-28, -18], [28, -18], [-28, 18], [28, 18]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: dz > 0 ? Math.PI : 0 });
  for (const dx of [-24, -12, 12, 24]) { const x = s.x + dx, z = s.z + s.d / 2 - 5, t = hash(Math.round(x), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, 1, .85]); }
  for (let i = 0; i < 5; i++) cars.push({ x: s.x - s.w / 2 + 4, z: s.z - 14 + i * 7, rot: 0, look: .3 + i * .13 });
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d), roll = Math.atan2(groundHeight(s.x + s.w / 2, s.z) - groundHeight(s.x - s.w / 2, s.z), s.w);
  return { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, roll, kiosk: { x: s.x - 14, z: s.z - 2, y: y + .5 } };
}

/** The lakefront: the promenade round the shore, its balustrade on the water side, lamps, benches facing the lake, trees and hotels on the land side. */
function lakefrontPlan(place, streets, trees, lamps, benches, posts) {
  const lf = PORT_SEREIN.lakefront, [sx, sz] = lf.scan, pts = lakefrontPath(), h = lf.hotels;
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
    if (along >= nextTree) { const tx = bx + lx * (lf.width / 2 + 3), tz = bz + lz * (lf.width / 2 + 3), t = hash(Math.round(bx), 707); if (groundHeight(tx, tz) >= WATER_LEVEL + 1.5) trees.push([tx, groundHeight(tx, tz) - 2, tz, .7 + t * .3, t, 1, .75 + t * .15]); nextTree += lf.tree; }
    if (along >= nextHotel) {
      const off = lf.width / 2 + h.back + h.w / 2, hx = bx + lx * off, hz = bz + lz * off, k = hash(Math.round(bx), 4242);
      place({ x: hx, z: hz, w: h.w, d: h.d, angle: Math.atan2(ux, uz), h: h.floors * 3.2 + 1, kind: 'hotel', look: k }, 3);
      nextHotel += h.every;
    }
  }
}
