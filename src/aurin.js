// Aurin, the Aurin Coast's town, as pure data (no three.js): a harbour quarter
// of ring lanes and narrow houses behind the Vieux-Port's quay, a seafront
// promenade along the beach from the lighthouse past the harbour to the east,
// hotels along it, and a square with a fountain before the quay; the Avenue de
// la Gare from the railway halt's square straight down the plain to the harbour
// square, lined with apartment blocks, cross lanes, plane trees, lamps and
// parked cars; a marina of pontoons and moored boats behind its own mole east of
// the harbour; and a fish market hall beside the harbour square. world.js builds
// the houses, flats and hotels with the kit; aurin-scenery.js draws the rest.
// The old town itself (VILLAGES[18], 1.8 km inland) keeps its streets.
import { groundHeight, hash } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { oldTownPlan, cornersOf, segmentDistance } from './city.js';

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
  // The Avenue de la Gare: from the station square straight down the plain to the harbour square, a
  // carriageway with a pavement each side, apartment blocks (`flats`) shoulder to shoulder in blocks of
  // `block` metres with a cross lane of `cross` metres each way between them, lamps, plane trees and parked cars.
  avenue: Object.freeze({ from: Object.freeze([4900, 43567]), to: Object.freeze([4800, 46098]), width: 14, pavement: 4, block: 128, gap: 10, cross: 76, lamp: 30, trees: 18, tree: 1, car: 7.5,
    flats: Object.freeze({ depth: 14, front: Object.freeze([16, 26]), floors: 4, shops: 45350 }) }),
  // The station square south of the halt's track, with the Hôtel de la Gare on its east side, a kiosk and a taxi rank.
  station: Object.freeze({ x: 4900, z: 43545, w: 64, d: 44, hotel: Object.freeze({ w: 14, d: 28, floors: 5 }) }),
  // The marina east of the harbour: a quay along the shore, a mole out to sea and back west, pontoons running out
  // from the quay with boats moored bow-on both sides every `berth` metres, and a yacht club on the quay.
  marina: Object.freeze({ quay: Object.freeze({ from: 5080, to: 5450, z: 46303, d: 26 }), mole: Object.freeze({ x: 5450, from: 46316, to: 46610, west: 5240, width: 10 }),
    pontoons: Object.freeze([5110, 5170, 5230, 5290, 5350]), span: Object.freeze([46316, 46570]), berth: 12, deck: WATER_LEVEL + 1.6, club: Object.freeze({ x: 5265, z: 46290, w: 26, d: 12 }) }),
  // The fish market hall west of the harbour square: an open roof on pillars over its stalls.
  market: Object.freeze({ x: 4722, z: 46120, w: 18, d: 40, pillars: 6 }),
});

const onHarbour = (x, z, margin = 6) => Math.abs(x - AURIN.harbour.x) < AURIN.harbour.half + 30 + margin && z > AURIN.harbour.quay - 10 - margin;
export const onAurinSquare = (x, z, margin = 0) => Math.abs(x - AURIN.square.x) < AURIN.square.w / 2 + margin && Math.abs(z - AURIN.square.z) < AURIN.square.d / 2 + margin;
const onLighthouse = (x, z, margin = 0) => Math.hypot(x - AURIN.lighthouse.x, z - AURIN.lighthouse.z) < AURIN.lighthouse.radius + margin;

export const onStationSquare = (x, z, margin = 0) => Math.abs(x - AURIN.station.x) < AURIN.station.w / 2 + margin && Math.abs(z - AURIN.station.z) < AURIN.station.d / 2 + margin;
/** Distance from the avenue's centreline. */
export const offAvenue = (x, z) => segmentDistance(x, z, AURIN.avenue.from, AURIN.avenue.to);
const onMarket = (x, z, margin = 0) => Math.abs(x - AURIN.market.x) < AURIN.market.w / 2 + margin && Math.abs(z - AURIN.market.z) < AURIN.market.d / 2 + margin;

/** True on Aurin's seafront, harbour quarter, avenue, station square and marina: no wood, hedge, orchard, farm, hamlet or village house stands here. */
export function inAurin(x, z) {
  const q = AURIN.quarter, p = AURIN.promenade, s = AURIN.station, m = AURIN.marina;
  return Math.hypot(x - q.x, z - q.z) < q.radius + 60 || (x > p.from - 20 && x < p.to + 20 && z > 45950 && z < 46320)
    || offAvenue(x, z) < 100 || (Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40)
    || (x > m.quay.from - 20 && x < m.mole.x + 30 && z > 46230 && z < m.mole.to + 30);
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
  const clear = b => !blocked(b.x, b.z) && !onHarbour(b.x, b.z) && !onAurinSquare(b.x, b.z, 2) && !onLighthouse(b.x, b.z, 4) && !onStationSquare(b.x, b.z, 2) && !onMarket(b.x, b.z, 4)
    && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onHarbour(x, z) && !onStationSquare(x, z) && !onMarket(x, z, 2));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // The avenue first: its blocks line it, and the quarter's houses keep behind them.
  const cars = avenuePlan(AURIN.avenue, place, streets, trees, lamps, benches, blocked);
  // The harbour quarter, lanes down to just above the water, its houses off the avenue's blocks.
  oldTownPlan(AURIN.quarter, (b, limit) => offAvenue(b.x, b.z) > 36 && place(b, limit), streets, onAurinSquare, WATER_LEVEL + 2);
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
  const station = stationPlan(place, lamps, benches, trees, cars), marina = marinaPlan(lamps), market = marketPlan();
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind === 'old' ? 'house' : b.kind, look: b.look }));
  return { houses, streets, trees, posts, square: { ...sq, y: sy }, fountain, station, marina, market, cars,
    lamps: lamps.map(l => ({ ...l, y: l.y ?? groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/**
 * An avenue such as Aurin's Avenue de la Gare, from spec `av` (see AURIN.avenue; `flats.shops` a z beyond which the
 * blocks have shopfronts, or a function of (x, z); `flats.grand` the number of blocks at each side of the first
 * block that are hotels two storeys taller; `cross` 0 for no cross lanes; `tree` the trees' kind, 1 broadleaf, 0
 * conifer): its carriageway (`streets`, kind 'avenue'), the cross lanes (kind 'lane'), the apartment blocks and
 * the cross lanes' houses (through `place`), lamps on the kerb, trees on the pavements and the parked cars along
 * the kerb (returned: { x, z, rot, look }), which keep off the junctions and the road that crosses.
 */
export function avenuePlan(av, place, streets, trees, lamps, benches, blocked) {
  const [ax, az] = av.from, [bx, bz] = av.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, lx = uz, lz = -ux;
  const shops = typeof av.flats.shops === 'function' ? av.flats.shops : (x, z) => z > av.flats.shops;
  const at = (s, side = 0, off = 0) => [ax + ux * s + lx * side * off, az + uz * s + lz * side * off], cars = [];
  const points = []; for (let s = 0; s <= L; s += 12) points.push(at(s)); points.push([bx, bz]);
  streets.push({ points, width: av.width, kind: 'avenue' });
  const pitch = av.block + av.gap, f = av.flats, back = av.width / 2 + av.pavement + 1 + f.depth, along = Math.atan2(ux, uz);
  for (let k = 0; k * pitch < L - 30; k++) {
    const start = k * pitch, end = Math.min(start + av.block, L - 8);
    for (const side of [-1, 1]) {
      let s = start + 2, count = 0;
      while (s < end - 12) {
        const q = c => hash(k * 131 + Math.round(s) * 7 + side * 3 + c, 4321 + c), grand = k === 0 && count < (f.grand ?? 0);
        const front = Math.min(f.front[0] + q(1) * (f.front[1] - f.front[0]) + (grand ? 10 : 0), end - s - 1);
        if (front < 12) break;
        const [hx, hz] = at(s + front / 2, side, back - f.depth / 2), floors = f.floors + (q(2) < .4 ? 1 : 0) + (grand ? 2 : 0);
        place({ x: hx, z: hz, w: f.depth, d: front - .6, angle: along, h: floors * 3.2 + 1, kind: grand ? 'hotel' : shops(hx, hz) ? 'shop' : 'house', look: q(3) }, 3);
        s += front; count++;
      }
    }
    // The cross lane at the block's end, and its houses beyond the blocks' backs.
    const cs = start + av.block + av.gap / 2;
    if (av.cross > 0 && cs < L - 60) for (const side of [-1, 1]) {
      const lane = []; for (let r = 0; r <= av.cross; r += 8) lane.push(at(cs, side, r));
      streets.push({ points: lane, width: 6, kind: 'lane' });
      for (const flank of [-1, 1]) {
        let r = back + 6;
        while (r < av.cross - 4) {
          const q = c => hash(k * 17 + Math.round(r) + side * 5 + flank * 7 + c, 99 + c), front = 9 + q(1) * 3, depth = 10;
          const [px, pz] = at(cs, side, r + front / 2), hx = px + ux * flank * (3 + 1.5 + depth / 2), hz = pz + uz * flank * (3 + 1.5 + depth / 2);
          place({ x: hx, z: hz, w: depth, d: front - .4, angle: Math.atan2(lx * side, lz * side), h: 9.6, kind: 'house', look: q(2) }, 3);
          r += front;
        }
      }
    }
  }
  // Lamps on the kerb, a side at a time; plane trees in the pavements both sides; a bench under every fourth tree.
  for (let s = 15, n = 0; s < L - 10; s += av.lamp, n++) { const [x, z] = at(s, n % 2 ? 1 : -1, av.width / 2 + .6); lamps.push({ x, z }); }
  for (let s = 9, n = 0; s < L - 12; s += av.trees, n++) for (const side of [-1, 1]) {
    const [x, z] = at(s, side, av.width / 2 + av.pavement - .8), t = hash(Math.round(s), 808 + side);
    trees.push([x, groundHeight(x, z) - 2, z, .75 + t * .3, t, av.tree ?? 1, .8 + t * .15]);
    if (n % 4 === 1) { const [bx2, bz2] = at(s + 6, side, av.width / 2 + 1.4); benches.push({ x: bx2, z: bz2, rot: Math.atan2(-lx * side, -lz * side) }); }
  }
  // Parked cars along both kerbs, most bays taken, none at the junctions or on the road that crosses.
  for (let s = 12; s < L - 14; s += av.car) {
    const inBlock = s % pitch; if (inBlock > av.block - 8 || inBlock < 8) continue;
    for (const side of [-1, 1]) {
      const t = hash(Math.round(s * 2) + side, 2024), [x, z] = at(s, side, av.width / 2 - 1.2);
      if (t > .42 && !blocked(x, z)) cars.push({ x, z, rot: along + (side > 0 ? Math.PI : 0), look: hash(Math.round(s), 77 + side) });
    }
  }
  return cars;
}

/** The station square: its slab (tilted to the plain), the Hôtel de la Gare, a kiosk, lamps, benches, trees and a taxi rank. */
function stationPlan(place, lamps, benches, trees, cars) {
  const s = AURIN.station, y = groundHeight(s.x, s.z), h = s.hotel;
  place({ x: s.x + s.w / 2 + 3 + h.w / 2, z: s.z, w: h.w, d: h.d, angle: 0, h: h.floors * 3.2 + 1, kind: 'hotel', look: .72 }, 3);
  for (const [dx, dz] of [[-28, -18], [28, -18], [-28, 18], [28, 18]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: dz > 0 ? Math.PI : 0 });
  for (const dx of [-24, -12, 12, 24]) { const x = s.x + dx, z = s.z + s.d / 2 - 5, t = hash(Math.round(x), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, 1, .85]); }
  for (let i = 0; i < 5; i++) cars.push({ x: s.x - s.w / 2 + 4, z: s.z - 14 + i * 7, rot: 0, look: .3 + i * .13 });
  // The slab follows the plain's fall from north to south.
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d);
  return { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, kiosk: { x: s.x - 14, z: s.z - 2, y: y + .5 } };
}

/** The marina: the quay along the shore, the mole's pieces (`moles`), the pontoons, the boats at their berths and the yacht club. */
function marinaPlan(lamps) {
  const m = AURIN.marina, q = m.quay, mo = m.mole, moles = [], pontoons = [], boats = [];
  const quay = { x: (q.from + q.to) / 2, z: q.z, w: q.to - q.from, d: q.d, top: m.deck, bed: groundHeight(q.from, q.z + q.d / 2) - 2 };
  // The mole: out to sea along x = mo.x, then back west, in pieces that each stand on the sea bed under them.
  const piece = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), bed = Math.min(groundHeight(x0, z0), groundHeight(x1, z1)) - 1.5; moles.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, l: l + mo.width, w: mo.width, angle: Math.atan2(x1 - x0, z1 - z0), bed, top: m.deck + .4 }); };
  for (let z = mo.from; z < mo.to; z += 42) piece(mo.x, z, mo.x, Math.min(mo.to, z + 42));
  for (let x = mo.x; x > mo.west; x -= 42) piece(x, mo.to, Math.max(mo.west, x - 42), mo.to);
  for (const x of m.pontoons) {
    pontoons.push({ x, from: m.span[0], to: m.span[1], y: m.deck - .9 });
    for (let z = m.span[0] + 34; z <= m.span[1] - 6; z += m.berth) for (const side of [-1, 1]) {
      const t = hash(Math.round(x + side * 3), Math.round(z));
      if (t < .16) continue;   // an empty berth
      boats.push({ x: x + side * 5.4, z, rot: side * Math.PI / 2 + (t - .5) * .08, sail: t > .4, look: t });
    }
  }
  for (let x = q.from + 20; x < q.to; x += 40) lamps.push({ x, z: q.z - q.d / 2 + 1.5, y: m.deck + .9 });
  lamps.push({ x: mo.west + 4, z: mo.to, y: m.deck + 1.3 });
  return { quay, moles, pontoons, boats, light: { x: mo.west + 4, z: mo.to, y: m.deck + .4 }, club: { ...m.club, y: m.deck } };
}

/** The fish market hall: its footing, pillars and the stalls under its roof. */
function marketPlan() {
  const k = AURIN.market, y = groundHeight(k.x, k.z), pillars = [], stalls = [];
  for (let i = 0; i < k.pillars; i++) for (const side of [-1, 1]) pillars.push({ x: k.x + side * (k.w / 2 - .6), z: k.z - k.d / 2 + 2 + i * (k.d - 4) / (k.pillars - 1) });
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) stalls.push({ x: k.x + side * 4.2, z: k.z - k.d / 2 + 5 + i * 5, look: hash(i, 55 + side) });
  return { x: k.x, z: k.z, y, w: k.w, d: k.d, pillars, stalls };
}
