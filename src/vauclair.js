// Vauclair as a mountain resort, as pure data (no three.js): the Place du
// Téléphérique, a terrace cut into the slope below the cable car's base station
// with a grand hotel on its upslope side and a belvedere over the valley; the
// Route du Téléphérique from the square down to the village square, lined with
// chalet hotels and apartment chalets; and a chalet quarter on the slopes either
// side, on lanes along the contours. world.js builds the chalets and hotels with
// the kit (the alpine timber look); vauclair-scenery.js draws the rest. The old
// village (VILLAGES[12]) keeps its square and church.
import { groundHeight, hash } from './terrain.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

export const VAUCLAIR = Object.freeze({
  name: 'Vauclair', x: 14000, z: -46800,
  // The square between the base station (landmarks.js: at (14100, -46250), its hall on the village side to z -46281) and the village.
  square: Object.freeze({ x: 14100, z: -46345, w: 60, d: 90, wall: 1.1 }),
  // The grand hotel along the square's west side.
  hotel: Object.freeze({ w: 18, d: 60, floors: 6, look: .3 }),
  // The boulevard down to the village square, lined with chalet hotels (the first two each side grand) and apartment chalets.
  boulevard: Object.freeze({ from: Object.freeze([14100, -46395]), to: Object.freeze([14050, -46772]), width: 12, pavement: 3, block: 96, gap: 8, cross: 0, lamp: 30, trees: 16, tree: 0, car: 7.5,
    flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 2, shops: (x, z) => z > -46600 }) }),
  // The chalet quarter: lanes along the contours either side of the boulevard, cross lanes joining them to it.
  quarter: Object.freeze({ lanes: Object.freeze([13560, 13710, 13860, 14290, 14440, 14590]), from: -46760, to: -46250, cross: Object.freeze([-46700, -46560, -46430]), lane: 5,
    chalet: Object.freeze({ depth: 11, front: Object.freeze([10, 14]), floors: 2 }) }),
  coaches: 3,
});

export const onVauclairSquare = (x, z, margin = 0) => Math.abs(x - VAUCLAIR.square.x) < VAUCLAIR.square.w / 2 + margin && Math.abs(z - VAUCLAIR.square.z) < VAUCLAIR.square.d / 2 + margin;
/** Distance from the boulevard's centreline. */
export const offBoulevard = (x, z) => segmentDistance(x, z, VAUCLAIR.boulevard.from, VAUCLAIR.boulevard.to);

/** True on the resort's square, boulevard and chalet quarter: no wood, hedge, farm, hamlet or village house stands here. */
export function inVauclair(x, z) {
  const q = VAUCLAIR.quarter, lanes = q.lanes;
  if (onVauclairSquare(x, z, 30) || offBoulevard(x, z) < 45) return true;
  if (z < q.from - 20 || z > q.to + 20) return false;
  if (lanes.some(lx => Math.abs(x - lx) < 24)) return true;
  return x > lanes[0] - 20 && x < lanes.at(-1) + 20 && q.cross.some(cz => Math.abs(z - cz) < 12);
}

/**
 * The resort's plan: `houses` (kit records: the grand hotel, the boulevard's hotels and chalets, the quarter's
 * chalets), `streets` (the boulevard, the lanes), `square` (the terrace: `top` its paving, `bed` its wall's
 * foot), `posts` (the belvedere's balustrade), `fountain`, `shelter`, `coaches`, `cars`, `lamps`, `benches` and
 * `trees` (spruces, as the forest plants them). `blocked(x, z)` names ground that is taken (roads, the church).
 */
export function vauclairPlan(blocked = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [], posts = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const clear = b => !blocked(b.x, b.z) && !onVauclairSquare(b.x, b.z, 2) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onVauclairSquare(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // The square: paving level with its upslope edge, its wall on the valley side.
  const sq = VAUCLAIR.square, top = groundHeight(sq.x - sq.w / 2, sq.z) + .3, bed = Math.min(groundHeight(sq.x + sq.w / 2, sq.z - sq.d / 2), groundHeight(sq.x + sq.w / 2, sq.z + sq.d / 2)) - 2;
  const square = { ...sq, top, bed }, fountain = { x: sq.x - 8, z: sq.z + 22, y: top };
  for (let z = sq.z - sq.d / 2 + 1.5; z < sq.z + sq.d / 2; z += 3) posts.push({ x: sq.x + sq.w / 2 - .4, z, y: top, angle: 0, l: 3 });
  for (let z = sq.z - sq.d / 2 + 8; z < sq.z + sq.d / 2 - 4; z += 12) benches.push({ x: sq.x + sq.w / 2 - 2.2, z, y: top + .45, rot: Math.PI / 2 });
  for (const [dx, dz] of [[-26, -42], [26, -42], [-26, 0], [26, 0], [-26, 42], [26, 42]]) lamps.push({ x: sq.x + dx, z: sq.z + dz, y: top + .45 });
  const h = VAUCLAIR.hotel;
  place({ x: sq.x - sq.w / 2 - 3 - h.w / 2, z: sq.z, w: h.w, d: h.d, angle: 0, h: h.floors * 3.2 + 1, kind: 'hotel', look: h.look }, 3);
  // Coaches on the square's village end, before the bus shelter.
  const coaches = [], cars = [];
  for (let i = 0; i < VAUCLAIR.coaches; i++) coaches.push({ x: sq.x + 4, z: sq.z - 18 - i * 8, y: top, rot: Math.PI / 2, look: .2 + i * .3 });
  const shelter = { x: sq.x - 14, z: sq.z - 30, y: top, rot: -Math.PI / 2 };
  // The boulevard, with its parked cars.
  cars.push(...avenuePlan(VAUCLAIR.boulevard, place, streets, trees, lamps, benches, blocked));
  // The chalet quarter: lanes along the contours, chalets each side, lamps; cross lanes to the boulevard.
  const q = VAUCLAIR.quarter, c = q.chalet, [bx0, bz0] = VAUCLAIR.boulevard.from, [bx1, bz1] = VAUCLAIR.boulevard.to;
  const boulevardX = z => bx0 + (bx1 - bx0) * (z - bz0) / (bz1 - bz0);
  for (const cz of q.cross) {
    for (const side of [-1, 1]) {
      const pts = [], x0 = boulevardX(cz), x1 = side < 0 ? q.lanes[0] - 16 : q.lanes.at(-1) + 16;
      for (let x = x0; side < 0 ? x >= x1 : x <= x1; x += side * 8) pts.push([x, cz]);
      streets.push({ points: pts, width: q.lane, kind: 'lane' });
    }
  }
  q.lanes.forEach((lx, n) => {
    const pts = []; for (let z = q.from; z <= q.to; z += 8) pts.push([lx, z]);
    streets.push({ points: pts, width: q.lane, kind: 'lane' });
    for (let z = q.from + 8, m = 0; z < q.to - 8; z += 40, m++) { const side = m % 2 ? 1 : -1; lamps.push({ x: lx + side * (q.lane / 2 + .5), z }); }
    for (const side of [-1, 1]) {
      let z = q.from + 4;
      while (z < q.to - 10) {
        const t = c => hash(n * 311 + Math.round(z) + side * 7 + c, 61 + c), front = c.front[0] + t(1) * (c.front[1] - c.front[0]);
        const hz = z + front / 2, hx = lx + side * (q.lane / 2 + 2 + c.depth / 2), nearCross = q.cross.some(cz => Math.abs(hz - cz) < front / 2 + q.lane / 2 + 1.5);
        if (!nearCross && t(2) > .12) {
          place({ x: hx, z: hz, w: c.depth, d: front - .8, angle: 0, h: c.floors * 3 + 1.6 + (t(3) < .3 ? 3 : 0), kind: 'house', look: t(4) }, 3);
          const tx = hx + side * (c.depth / 2 + 3), tz = hz + (t(5) - .5) * front, tt = t(6);
          if (tt > .35) trees.push([tx, groundHeight(tx, tz) - 2, tz, .8 + tt * .35, tt, 0, .85 + tt * .2]);
        }
        z += front + 2;
      }
    }
  });
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, trees, posts, square, fountain, shelter, coaches, cars,
    lamps: lamps.map(l => ({ ...l, y: l.y ?? groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: b.y ?? groundHeight(b.x, b.z) + .9 })) };
}
