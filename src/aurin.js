// Aurin, the Aurin Coast's town, as pure data (no three.js): a harbour quarter
// of ring lanes and narrow houses behind the Vieux-Port's quay, a seafront
// promenade along the beach from the lighthouse past the harbour to the east,
// hotels along it, and a square with a fountain before the quay. world.js
// builds the houses and hotels with the kit; aurin-scenery.js draws the rest.
// The old town itself (VILLAGES[18], 1.8 km inland) keeps its streets.
import { groundHeight, hash } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { oldTownPlan, cornersOf } from './city.js';

export const AURIN = Object.freeze({
  name: 'Aurin', x: 4000, z: 44200,
  // The harbour quarter: rings of lanes about a small square behind the quay.
  quarter: Object.freeze({ x: 5150, z: 45720, radius: 310, rings: Object.freeze([100, 200, 300]), lanes: 6, lane: 6, seed: 4040 }),
  // The harbour square before the quay, and the Vieux-Port's own ground (landmarks.js: quay at z 46184, breakwaters south of it).
  square: Object.freeze({ x: 4800, z: 46120, w: 70, d: 44 }),
  harbour: Object.freeze({ x: 4800, z: 46220, half: 230, quay: 46184 }),
  lighthouse: Object.freeze({ x: 4000, z: 46020, radius: 26 }),
  // The promenade: along the beach from `from` to `to` (east), `setback` metres
  // back from the first land out of the sea; hotels `every` metres behind it.
  promenade: Object.freeze({ from: 3850, to: 6000, width: 8, setback: 12, step: 12, lamp: 30, bench: 40, tree: 24,
    hotels: Object.freeze({ every: 44, w: 14, d: 30, floors: 5, back: 6 }) }),
});

const onHarbour = (x, z, margin = 6) => Math.abs(x - AURIN.harbour.x) < AURIN.harbour.half + 30 + margin && z > AURIN.harbour.quay - 10 - margin;
export const onAurinSquare = (x, z, margin = 0) => Math.abs(x - AURIN.square.x) < AURIN.square.w / 2 + margin && Math.abs(z - AURIN.square.z) < AURIN.square.d / 2 + margin;
const onLighthouse = (x, z, margin = 0) => Math.hypot(x - AURIN.lighthouse.x, z - AURIN.lighthouse.z) < AURIN.lighthouse.radius + margin;

/** True on Aurin's seafront and harbour quarter: no wood, hedge, orchard, farm or hamlet stands here. */
export function inAurin(x, z) {
  const q = AURIN.quarter, p = AURIN.promenade;
  return Math.hypot(x - q.x, z - q.z) < q.radius + 60 || (x > p.from - 20 && x < p.to + 20 && z > 45950 && z < 46320);
}

/**
 * Aurin's plan: `houses` (kit records: the quarter's narrow houses and the
 * seafront's hotels), `streets` (lanes and the promenade's two runs, either
 * side of the harbour), `posts` (the balustrade), `lamps`, `benches`, `trees`
 * (as the forest plants them), `square` and `fountain`. `blocked(x, z)` names
 * ground that is taken (the roads).
 */
export function aurinPlan(blocked = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [], posts = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    // The beach is a flat terrace barely 2 m over the water: a footing 1.5 m under its lowest corner still stands clear.
    if (g < WATER_LEVEL + 1.8) return null;
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); if (h < WATER_LEVEL + 1.6) return null; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const clear = b => !blocked(b.x, b.z) && !onHarbour(b.x, b.z) && !onAurinSquare(b.x, b.z, 2) && !onLighthouse(b.x, b.z, 4) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onHarbour(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // The harbour quarter, lanes down to just above the water.
  oldTownPlan(AURIN.quarter, place, streets, onAurinSquare, WATER_LEVEL + 2);
  // The promenade: for each x, the first land north of the sea, set back, smoothed, in two runs either side of the harbour.
  const p = AURIN.promenade, path = [];
  for (let x = p.from; x <= p.to; x += p.step) {
    let z = 47200;
    while (z > 45300 && groundHeight(x, z) <= WATER_LEVEL + 1.5) z -= 4;
    path.push([x, z - p.setback]);
  }
  const smooth = path.map((q, i) => { const slice = path.slice(Math.max(0, i - 2), i + 3); return [q[0], slice.reduce((s, r) => s + r[1], 0) / slice.length]; });
  const runs = [smooth.filter(([x]) => x < AURIN.harbour.x - AURIN.harbour.half - 10), smooth.filter(([x]) => x > AURIN.harbour.x + AURIN.harbour.half + 10)].filter(r => r.length > 1);
  for (const pts of runs) {
    streets.push({ points: pts, width: p.width, kind: 'promenade' });
    // The sea lies to the left of the path (it runs east, the sea south): posts there; lamps, benches facing
    // the sea, trees and the hotels on the land side.
    let along = 0, nextLamp = 8, nextBench = 30, nextTree = 14, nextHotel = 24;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, lx = uz, lz = -ux;
      along += l;
      posts.push([(ax + bx) / 2 - uz * (p.width / 2 - .4), (az + bz) / 2 + ux * (p.width / 2 - .4), Math.atan2(ux, uz), l]);
      if (along >= nextLamp) { lamps.push({ x: bx + lx * (p.width / 2 - 1), z: bz + lz * (p.width / 2 - 1) }); nextLamp += p.lamp; }
      if (along >= nextBench) { benches.push({ x: bx + lx * (p.width / 2 - 1.8), z: bz + lz * (p.width / 2 - 1.8), rot: Math.atan2(-lx, -lz) }); nextBench += p.bench; }
      if (along >= nextTree) { const tx = bx + lx * (p.width / 2 + 3), tz = bz + lz * (p.width / 2 + 3), t = hash(Math.round(bx), 707); if (groundHeight(tx, tz) >= WATER_LEVEL + 1.5) trees.push([tx, groundHeight(tx, tz) - 2, tz, .7 + t * .3, t, 1, .75 + t * .15]); nextTree += p.tree; }
      if (along >= nextHotel) {
        const h = p.hotels, off = p.width / 2 + h.back + h.w / 2, hx = bx + lx * off, hz = bz + lz * off, k = hash(Math.round(bx), 4242);
        place({ x: hx, z: hz, w: h.w, d: h.d, angle: Math.atan2(ux, uz), h: h.floors * 3.2 + 1, kind: 'hotel', look: k }, 3);
        nextHotel += h.every;
      }
    }
  }
  // The harbour square: a fountain, benches round it, lamps at its corners.
  const sq = AURIN.square, sy = groundHeight(sq.x, sq.z), fountain = { x: sq.x, z: sq.z, y: sy + .05 };
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; benches.push({ x: sq.x + Math.cos(a) * 8, z: sq.z + Math.sin(a) * 8, rot: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
  for (const [dx, dz] of [[-30, -18], [30, -18], [-30, 18], [30, 18]]) lamps.push({ x: sq.x + dx, z: sq.z + dz });
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind === 'old' ? 'house' : b.kind, look: b.look }));
  return { houses, streets, trees, posts, square: { ...sq, y: sy }, fountain,
    lamps: lamps.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}
