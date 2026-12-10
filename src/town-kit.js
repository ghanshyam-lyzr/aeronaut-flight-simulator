// The town kit: how a village becomes a town, from a spec (towns.js), as pure
// data (no three.js). A spec names a station square (beside a railway stop,
// with the Hôtel de la Gare, a kiosk, lamps, benches, trees, a taxi rank and
// coaches), avenues (each from a point to a point, or towards the water until
// the shore is found), and a front: a promenade along a lake or sea shore, or
// along the rim of a terrace, found by scanning from a baseline, with a
// balustrade, lamps, benches, trees and a row of hotels behind it. Avenues are
// Aurin's avenuePlan (blocks of flats with shopfronts, cross lanes of houses,
// lamps, trees, benches, parked cars); where one crosses a river it goes over
// on a bridge, as at Verdance. world.js builds the kit's houses with the house
// kit and town-scenery.js draws the rest.
import { groundHeight, hash } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

const ends = new WeakMap(), fronts = new WeakMap();
const shoreLevel = front => front.rim ?? WATER_LEVEL + 1.5;
const onLand = (front, g) => front.rim ? g >= front.rim : g > shoreLevel(front);

/** An avenue's end: its `to`, or along its line from `from` `towards` the water until the shore, then back by the promenade and a margin. */
export function avenueEnd(spec, avenue) {
  if (avenue.to) return avenue.to;
  let cache = ends.get(spec); if (!cache) ends.set(spec, cache = new Map());
  if (cache.has(avenue)) return cache.get(avenue);
  const [ax, az] = avenue.from, [tx, tz] = avenue.towards, L = Math.hypot(tx - ax, tz - az), ux = (tx - ax) / L, uz = (tz - az) / L, f = spec.front;
  let s = 0;
  while (s < 4000 && onLand(f, groundHeight(ax + ux * s, az + uz * s))) s += 2;
  s -= f.setback + f.width / 2 + 4;
  const end = [ax + ux * s, az + uz * s];
  cache.set(avenue, end);
  return end;
}
export const offAvenue = (spec, avenue, x, z) => segmentDistance(x, z, avenue.from, avenueEnd(spec, avenue));

/**
 * The front's promenade runs ([x, z] each, smoothed): for every `step` metres of the baseline the shore (or the rim)
 * is found `scan`-wards and the promenade set `setback` metres back from it; points within `gap.r` of any `gap`
 * are left out, and the path breaks into runs there.
 */
export function frontPaths(spec) {
  if (fronts.has(spec)) return fronts.get(spec);
  const f = spec.front; if (!f) { fronts.set(spec, []); return []; }
  const [ax, az] = f.baseline.from, [bx, bz] = f.baseline.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, [sx, sz] = f.scan, path = [];
  for (let s = 0; s <= L; s += f.step) {
    const x0 = ax + ux * s, z0 = az + uz * s;
    let d = 0;
    while (d < f.reach && onLand(f, groundHeight(x0 + sx * d, z0 + sz * d))) d += 4;
    if (d >= f.reach || d < 20) continue;
    const x = x0 + sx * (d - f.setback), z = z0 + sz * (d - f.setback);
    if ((f.gaps ?? []).some(g => Math.hypot(x - g.x, z - g.z) < g.r)) continue;
    path.push([x, z]);
  }
  const smooth = path.map((q, i) => { const slice = path.slice(Math.max(0, i - 2), i + 3).filter(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < f.step * 3); return [slice.reduce((a, r) => a + r[0], 0) / slice.length, slice.reduce((a, r) => a + r[1], 0) / slice.length]; });
  const runs = [[]];
  smooth.forEach((p, i) => { if (i && Math.hypot(p[0] - smooth[i - 1][0], p[1] - smooth[i - 1][1]) > f.step * 3) runs.push([]); runs.at(-1).push(p); });
  const result = runs.filter(r => r.length > 2);
  fronts.set(spec, result);
  return result;
}
const offFront = (spec, x, z) => { let best = Infinity; for (const p of frontPaths(spec)) for (let i = 1; i < p.length; i++) { const d = segmentDistance(x, z, p[i - 1], p[i]); if (d < best) best = d; } return best; };

export const onStationSquare = (spec, x, z, margin = 0) => !!spec.station && Math.abs(x - spec.station.x) < spec.station.w / 2 + margin && Math.abs(z - spec.station.z) < spec.station.d / 2 + margin;

/** True on the town's avenues, station square and front: no wood, hedge, orchard, farm, hamlet or village house stands here. */
export function inTown(spec, x, z) {
  const s = spec.station;
  if (s && Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40) return true;
  if (spec.avenues.some(a => offAvenue(spec, a, x, z) < 100)) return true;
  const f = spec.front; if (!f) return false;
  const b = f.baseline, r = f.reach + 200, lo = [Math.min(b.from[0], b.to[0]), Math.min(b.from[1], b.to[1])], hi = [Math.max(b.from[0], b.to[0]), Math.max(b.from[1], b.to[1])];
  if (x < lo[0] - r || x > hi[0] + r || z < lo[1] - r || z > hi[1] + r) return false;
  return offFront(spec, x, z) < 70;
}

/**
 * The town's plan: `houses` (kit records), `streets` (avenues, lanes, the promenade's runs; an avenue's points over a
 * river carry their own height), `bridges`, `posts` (the balustrade), `lamps`, `benches`, `trees` (as the forest
 * plants them), `cars`, `coaches`, `station` and `ends` (each avenue's end). `blocked(x, z)` names ground that is
 * taken; `river(x, z)` the rivers' water.
 */
export function townPlan(spec, blocked = () => false, river = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [], posts = [], dry = spec.footing !== 'any';
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    if (dry && g < WATER_LEVEL + 1.8) return null;
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); if (dry && h < WATER_LEVEL + 1.6) return null; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const taken = (x, z) => blocked(x, z) || river(x, z);
  const offAvenues = (x, z, margin, except = null) => spec.avenues.every(a => a === except || offAvenue(spec, a, x, z) > margin);
  const clear = b => !taken(b.x, b.z) && !onStationSquare(spec, b.x, b.z, 2) && (!b.terrace || offAvenues(b.x, b.z, 44)) && cornersOf(b).every(([x, z]) => !taken(x, z) && !onStationSquare(spec, x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // The front first, so its frontage takes the shore; then each avenue's blocks keep off the others' corridors and the frontage.
  frontPlan(spec, place, streets, trees, lamps, benches, posts);
  let cars = [];
  for (const a of spec.avenues) cars.push(...avenuePlan({ ...a, to: avenueEnd(spec, a) }, (b, limit) => offAvenues(b.x, b.z, 32, a) && (!spec.front || offFront(spec, b.x, b.z) > 30) && place(b, limit), streets, trees, lamps, benches, taken));
  // Bridges where an avenue crosses the river (Verdance's way): its points there carry the deck's height.
  const bridges = [], br = spec.bridge ?? { clearance: 1.6, parapet: 1.1 };
  for (const street of streets.filter(s => s.kind === 'avenue')) {
    const pts = street.points;
    let i = 0;
    while (i < pts.length) {
      if (!river(pts[i][0], pts[i][1])) { i++; continue; }
      let j = i; while (j < pts.length && river(pts[j][0], pts[j][1])) j++;
      const a = Math.max(0, i - 1), b = Math.min(pts.length - 1, j), y = Math.max(groundHeight(...pts[a]), groundHeight(...pts[b])) + br.clearance;
      for (let k = a; k <= b; k++) pts[k] = [pts[k][0], pts[k][1], y];
      bridges.push({ from: [pts[a][0], pts[a][1]], to: [pts[b][0], pts[b][1]], y, width: street.width + 2, parapet: br.parapet });
      i = j;
    }
  }
  const onBridge = (x, z) => bridges.some(b => segmentDistance(x, z, b.from, b.to) < b.width / 2 + 4 && Math.hypot(x - (b.from[0] + b.to[0]) / 2, z - (b.from[1] + b.to[1]) / 2) < Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1]) / 2 + 6);
  const keep = p => !onBridge(p.x, p.z) && !river(p.x, p.z);
  cars = cars.filter(keep);
  const lampsKept = lamps.filter(keep), benchesKept = benches.filter(keep), treesKept = trees.filter(t => !onBridge(t[0], t[2]) && !river(t[0], t[2]));
  const { station, coaches } = stationPlan(spec, place, lampsKept, benchesKept, treesKept, cars);
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, bridges, posts, station, coaches, cars, trees: treesKept, ends: spec.avenues.map(a => avenueEnd(spec, a)),
    lamps: lampsKept.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benchesKept.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/** The station square: its slab (tilted to the ground's fall both ways), the Hôtel de la Gare on its north (`side` -1) or south side, a kiosk, lamps, benches, trees, a taxi rank and coaches. */
function stationPlan(spec, place, lamps, benches, trees, cars) {
  const s = spec.station;
  if (!s) return { station: null, coaches: [] };
  const y = groundHeight(s.x, s.z), h = s.hotel, side = s.side ?? -1;
  place({ x: s.x, z: s.z + side * (s.d / 2 + 3 + h.w / 2), w: h.w, d: h.d, angle: Math.PI / 2, h: h.floors * 3.2 + 1, kind: 'hotel', look: h.look ?? .45 }, s.limit ?? 4);
  for (const [dx, dz] of [[-s.w / 2 + 4, -s.d / 2 + 4], [s.w / 2 - 4, -s.d / 2 + 4], [-s.w / 2 + 4, s.d / 2 - 4], [s.w / 2 - 4, s.d / 2 - 4]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: dz > 0 ? Math.PI : 0 });
  for (const dx of [-s.w / 2 + 8, -s.w / 2 + 20, s.w / 2 - 20, s.w / 2 - 8]) { const x = s.x + dx, z = s.z - side * (s.d / 2 - 5), t = hash(Math.round(x), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, spec.tree ?? 1, .85]); }
  for (let i = 0; i < 5; i++) cars.push({ x: s.x - s.w / 2 + 4, z: s.z - 14 + i * 7, rot: 0, look: .3 + i * .13 });
  const coaches = []; for (let i = 0; i < (s.coaches ?? 0); i++) coaches.push({ x: s.x - 12 + i * 6, z: s.z - side * 18, rot: 0, look: .15 + i * .25 });
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d), roll = Math.atan2(groundHeight(s.x + s.w / 2, s.z) - groundHeight(s.x - s.w / 2, s.z), s.w);
  return { station: { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, roll, kiosk: { x: s.x + 14, z: s.z + 4, y: y + .5 } }, coaches };
}

/** The front: the promenade's runs, their balustrade on the water (or rim) side, lamps, benches facing the view, trees and hotels on the land side. */
function frontPlan(spec, place, streets, trees, lamps, benches, posts) {
  const f = spec.front; if (!f) return;
  const [sx, sz] = f.scan, h = f.hotels;
  for (const pts of frontPaths(spec)) {
    streets.push({ points: pts, width: f.width, kind: 'promenade' });
    let along = 0, nextLamp = 8, nextBench = 30, nextTree = 14, nextHotel = 24;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      let lx = uz, lz = -ux; if (lx * sx + lz * sz > 0) { lx = -lx; lz = -lz; }
      along += l;
      posts.push([(ax + bx) / 2 - lx * (f.width / 2 - .4), (az + bz) / 2 - lz * (f.width / 2 - .4), Math.atan2(ux, uz), l]);
      if (along >= nextLamp) { lamps.push({ x: bx + lx * (f.width / 2 - 1), z: bz + lz * (f.width / 2 - 1) }); nextLamp += f.lamp; }
      if (along >= nextBench) { benches.push({ x: bx + lx * (f.width / 2 - 1.8), z: bz + lz * (f.width / 2 - 1.8), rot: Math.atan2(-lx, -lz) }); nextBench += f.bench; }
      if (along >= nextTree) { const tx = bx + lx * (f.width / 2 + 3), tz = bz + lz * (f.width / 2 + 3), t = hash(Math.round(bx), 707); if (onLand(f, groundHeight(tx, tz))) trees.push([tx, groundHeight(tx, tz) - 2, tz, .7 + t * .3, t, spec.tree ?? 1, .75 + t * .15]); nextTree += f.tree; }
      if (h && along >= nextHotel) {
        const off = f.width / 2 + h.back + h.w / 2, hx = bx + lx * off, hz = bz + lz * off, k = hash(Math.round(bx), 4242);
        place({ x: hx, z: hz, w: h.w, d: h.d, angle: Math.atan2(ux, uz), h: h.floors * 3.2 + 1, kind: 'hotel', look: k, terrace: true }, 3);
        nextHotel += h.every;
      }
    }
  }
}
