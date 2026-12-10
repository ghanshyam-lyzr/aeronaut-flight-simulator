// Calmeterre: the lowlands' city. Its plan is pure data and arithmetic (no
// three.js), like regions.js and landmarks.js, so the scenery (city-scenery.js),
// the planters in world.js that keep woods, farms and hamlets out of it, the map
// and the tests all read the same streets and buildings. Metres; +x is east,
// +z is south. Nothing here changes the ground.
//
// The city stands on the Calme's terraces: downtown on the 135 m terrace round
// the railway station, with a cluster of towers at its heart, perimeter blocks
// of flats about them, terraces of houses beyond and detached houses thinning
// out to farmland; the old town on the 110 m terrace at the lip of the gorge,
// its lanes ringing the cathedral; a park, a stadium on the flat ground by the
// river bend and an industrial estate on the terrace across it. Buildings are
// scenery, like the villages' houses: they stand on the ground and are not
// obstacles in the flight model.
import { groundHeight, hash, noise } from './terrain.js';

export const CITY = Object.freeze({
  name: 'Calmeterre', x: 52200, z: -6300,
  // Districts by (wobbled) distance from the centre: towers within `core`,
  // blocks of flats to `dense`, terraced houses to `inner`, detached houses
  // thinning out to farmland at `suburbs`.
  core: 650, dense: 1450, inner: 2150, suburbs: 3300,
  // Downtown's grid: avenues run north-south every `avenue` metres and streets
  // east-west every `street`; every fourth avenue is a tree-lined boulevard.
  grid: Object.freeze({ x0: 49500, z0: -10000, x1: 56100, z1: -200, avenue: 112, street: 92, boulevardEvery: 4,
    widths: Object.freeze({ avenue: 16, street: 12, boulevard: 28 }) }),
  // The old town: lanes in rings about the cathedral square, crossed by radial
  // lanes, on the 110 m terrace right up to the lip of the gorge.
  oldTown: Object.freeze({ x: 50400, z: -6400, radius: 440, rings: Object.freeze([135, 255, 375]), lanes: 7, lane: 6, square: Object.freeze([150, 100]) }),
  cathedral: Object.freeze({ name: 'Cathédrale de Calmeterre', x: 50400, z: -6400, height: 72, radius: 60 }),
  // The promenade along the gorge rim west of the old town: paving `setback`
  // metres in from where the ground first reaches `rim` metres, a balustrade on
  // the gorge side and plane trees on the town side, joined to the old town by lanes.
  promenade: Object.freeze({ name: 'Promenade de la Falaise', from: -7500, to: -5500, rim: 104, setback: 14, width: 8, scan: Object.freeze([49000, 50800]), lanes: Object.freeze([-6900, -6400, -5900]), gardens: 2 }),
  // The Pont de la Calme: a cable-stayed bridge over the gorge south of
  // downtown, its deck `from` to `to` metres along `dir` from (x, z), `deck`
  // metres up, hung from two pylons `rise` metres over it; `approaches` are the
  // grid junctions its ramps run to on either bank.
  bridge: Object.freeze({ name: 'Pont de la Calme', x: 52400, z: -2800, dir: Object.freeze([Math.SQRT1_2, -Math.SQRT1_2]), from: -230, to: 360, deck: 103, width: 16,
    pylons: Object.freeze([-110, 250]), rise: 72, stays: Object.freeze({ every: 20, count: 7 }), approaches: Object.freeze([[51964, -1536], [52972, -3652]]) }),
  // A lattice television mast on the hill east of the city, lit at the top.
  mast: Object.freeze({ name: 'Émetteur de la Calme', x: 56000, z: -9200, height: 180, legs: 3, foot: 9 }),
  // The station stands where the Ligne de la Calme starts, its hall along the
  // first 110 m of track on the south-west side and its square beyond the hall.
  station: Object.freeze({ name: 'Gare de Calmeterre', x: 52300, z: -5500, dir: Object.freeze([.534, .845]), hall: Object.freeze([110, 36, 11, 18]), square: Object.freeze([100, 70]) }),
  park: Object.freeze({ name: 'Parc de la Terrasse', x: 52700, z: -7950, rx: 240, rz: 200, trees: 260 }),
  stadium: Object.freeze({ name: 'Stade de la Calme', x: 54250, z: -4350, heading: .3, rx: 125, rz: 95, clear: 110 }),
  industry: Object.freeze({ x: 51400, z: -1000, rx: 1050, rz: 620 }),
});

// A parcel kit for each district's perimeter blocks: parcel frontage and the
// building's own frontage (`front`, else the parcel's), depth, floors, storey
// height and the plinth under them, roof shape, window spacing (`bay`), how many
// parcels are built (`fill`), the setback from the street and the gap to the
// neighbour.
const PARCELS = Object.freeze({
  dense: { kind: 'flat', width: [16, 10], depth: [14, 3], floors: [5, 3], storey: 3.1, plinth: 1, roof: 'flat', bay: 3.4, fill: .97, setback: [0, 0], gap: 0 },
  inner: { kind: 'terrace', width: [11, 6], depth: [10, 4], floors: [3, 1], storey: 3, plinth: .8, roof: 'gable', bay: 3, fill: .92, setback: [0, 2], gap: 1 },
  suburb: { kind: 'house', width: [20, 9], front: [9, 4], depth: [9, 4], floors: [2, 0], storey: 2.9, plinth: .8, roof: 'gable', bay: 3.2, fill: .9, setback: [5, 5], gap: 0 },
});
const GRID_KINDS = new Set(['core', 'dense', 'inner', 'suburb', 'industry']);
/** Below this share of built-up ground the suburbs give way to farmland (see inCity). */
export const SPARSE = .12;

const inEllipse = (x, z, e, margin = 0) => ((x - e.x) / (e.rx + margin)) ** 2 + ((z - e.z) / (e.rz + margin)) ** 2 < 1;
/** (x, z) in the station's frame: metres along the track from its start, and to its south-west. */
export function stationFrame(x, z) {
  const { x: sx, z: sz, dir: [dx, dz] } = CITY.station, ox = x - sx, oz = z - sz;
  return [ox * dx + oz * dz, -ox * dz + oz * dx];
}
const onStation = (x, z) => { const [a, p] = stationFrame(x, z); return a > -20 && a < 130 && p > -8 && p < 100; };
const onCathedralSquare = (x, z, margin = 0) => Math.abs(x - CITY.cathedral.x) < CITY.oldTown.square[0] / 2 + margin && Math.abs(z - CITY.cathedral.z) < CITY.oldTown.square[1] / 2 + margin;

/** Distance from the centre, wobbled by noise so the districts' edges are not circles. */
const reach = (x, z) => Math.hypot(x - CITY.x, z - CITY.z) * (.86 + noise(x * .0012 + 5, z * .0012 + 9) * .28);

/** The district at (x, z): oldtown, park, stadium, industry, core, dense, inner, suburb, or null outside the city. */
export function district(x, z) {
  const { oldTown, park, stadium, industry } = CITY;
  if (Math.hypot(x - oldTown.x, z - oldTown.z) < oldTown.radius + 50) return 'oldtown';
  if (inEllipse(x, z, park, 30)) return 'park';
  if (Math.hypot(x - stadium.x, z - stadium.z) < stadium.rx + stadium.clear) return 'stadium';
  if (inEllipse(x, z, industry, 60)) return 'industry';
  const d = reach(x, z);
  return d < CITY.core ? 'core' : d < CITY.dense ? 'dense' : d < CITY.inner ? 'inner' : d < CITY.suburbs ? 'suburb' : null;
}

/** How built-up the ground at (x, z) is, 0 to 1: solid out to the inner ring, thinning to farmland at the suburbs' edge. */
export function urban(x, z) {
  const kind = district(x, z);
  if (!kind) return 0;
  if (kind !== 'suburb') return 1;
  const t = Math.min(1, Math.max(0, (CITY.suburbs - reach(x, z)) / (CITY.suburbs - CITY.inner)));
  return t * t * (3 - 2 * t);
}

/** True where the city is built up: no wood, hedge, orchard, farm, hamlet or village house stands here. */
export const inCity = (x, z) => urban(x, z) >= SPARSE * .3;

// The ground under the city, for the terrain shader: `cityCover` is urban()
// in GLSL (the same hash and noise as farmland's, so the two agree), 1 over the
// old town and the estate, 0 in the park; `cityGround` greys the meadow toward
// paved plots and yards by it, so the city reads as a city from 30 km, however
// coarse the terrain tiles are drawn there.
const g = n => Number.isInteger(n) ? `${n}.` : `${n}`;
export const cityShader = /* glsl */`
float cityCover(vec2 p) {
  if (abs(p.x - ${g(CITY.x)}) > 4300. || abs(p.y - ${g(CITY.z)}) > 5600.) return 0.;
  float d = distance(p, vec2(${g(CITY.x)}, ${g(CITY.z)})) * (.86 + farmNoise(p * .0012 + vec2(5., 9.)) * .28);
  float cover = 1. - smoothstep(${g(CITY.inner)}, ${g(CITY.suburbs)}, d);
  cover = max(cover, 1. - smoothstep(${g(CITY.oldTown.radius)}, ${g(CITY.oldTown.radius + 70)}, distance(p, vec2(${g(CITY.oldTown.x)}, ${g(CITY.oldTown.z)}))));
  vec2 e = (p - vec2(${g(CITY.industry.x)}, ${g(CITY.industry.z)})) / vec2(${g(CITY.industry.rx + 60)}, ${g(CITY.industry.rz + 60)});
  cover = max(cover, 1. - smoothstep(.9, 1.05, length(e)));
  vec2 k = (p - vec2(${g(CITY.park.x)}, ${g(CITY.park.z)})) / vec2(${g(CITY.park.rx)}, ${g(CITY.park.rz)});
  return cover * smoothstep(.9, 1.15, length(k));
}
vec3 cityGround(vec3 ground, vec2 p, float height, float slope, float grain) {
  // Only the terraces are built on: the gorge's walls and floor stay as they are.
  float cover = cityCover(p) * smoothstep(80., 96., height) * (1. - smoothstep(.12, .3, slope));
  if (cover <= .001) return ground;
  // Paved plots and yards in the centre, gardens between the houses further out.
  vec3 paved = vec3(.24, .235, .22) * (.88 + grain * .24);
  return mix(ground, paved, cover * (.6 + .38 * smoothstep(.3, 1., cover)));
}
`;

/** A building's four ground corners, for an `angle` that turns its local z axis along its street. */
export function cornersOf({ x, z, w, d, angle }) {
  const c = Math.cos(angle), s = Math.sin(angle), out = [];
  for (const [lx, lz] of [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]]) out.push([x + lx * c + lz * s, z - lx * s + lz * c]);
  return out;
}

// Dry ground under the whole footprint, no steeper than `limit` metres corner to
// corner: the footing goes 1.5 m under the lowest corner.
function footing(b, limit) {
  const g = groundHeight(b.x, b.z);
  if (g < 30) return null;
  let lo = g, hi = g;
  for (const [x, z] of cornersOf(b)) {
    const h = groundHeight(x, z);
    if (h < 30) return null;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return hi - lo > limit ? null : { base: lo - 1.5, g };
}

/** Points every `step` metres along a polyline, its ends included. */
export function resample(points, step) {
  const out = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], l = Math.hypot(bx - ax, bz - az);
    for (let d = step - carry; d < l; d += step) out.push([ax + (bx - ax) * d / l, az + (bz - az) * d / l]);
    carry = (carry + l) % step;
  }
  const last = points.at(-1), end = out.at(-1);
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > step * .3) out.push(last);
  return out;
}

// Buildings along one side of a block: parcels of the kit's frontage, each with a
// building `depth` deep set back from the edge, at `fill` × `density` odds.
function sideOf(spec, sx, sz, dx, dz, from, to, ix, iz, density, k, place) {
  for (let t = from, m = 0; t < to; m++) {
    const q = c => k(40 + m * 11 + c);
    const parcel = spec.width[0] + q(1) * spec.width[1], frontage = Math.min(parcel, to - t);
    if (frontage < spec.width[0] * .6) break;
    const front = spec.front ? Math.min(frontage - 1, spec.front[0] + q(7) * spec.front[1]) : frontage - spec.gap;
    const depth = spec.depth[0] + q(2) * spec.depth[1], setback = spec.setback[0] + q(3) * spec.setback[1], along = t + frontage / 2;
    const floors = spec.floors[0] + Math.floor(q(4) * (spec.floors[1] + 1));
    if (q(5) < spec.fill * density) place({ x: sx + dx * along + ix * (setback + depth / 2), z: sz + dz * along + iz * (setback + depth / 2),
      w: depth, d: front, angle: Math.atan2(dx, dz), h: floors * spec.storey + spec.plinth, kind: spec.kind, roof: spec.roof, floors, bay: spec.bay, look: q(6) }, spec.roof === 'flat' ? 4 : 5);
    t += frontage;
  }
}

// A perimeter block: buildings along all four edges, the north and south rows
// running the block's full width and the east and west rows between them.
function perimeterBlock(kind, x0, x1, z0, z1, k, place, density) {
  const spec = PARCELS[kind], reserve = spec.depth[0] + spec.depth[1] + (spec.setback[0] + spec.setback[1]) + 1;
  sideOf(spec, x0, z0, 1, 0, 0, x1 - x0, 0, 1, density, q => k(q), place);
  sideOf(spec, x1, z1, -1, 0, 0, x1 - x0, 0, -1, density, q => k(q + 1000), place);
  sideOf(spec, x1, z0, 0, 1, reserve, z1 - z0 - reserve, -1, 0, density, q => k(q + 2000), place);
  sideOf(spec, x0, z1, 0, -1, reserve, z1 - z0 - reserve, 1, 0, density, q => k(q + 3000), place);
}

// The core: a tower on a podium filling the block, or four office buildings.
function coreBlock(x0, x1, z0, z1, k, place) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, near = Math.max(0, 1 - Math.hypot(cx - CITY.x, cz - CITY.z) / CITY.core);
  if (k(1) < .3 + near * .4) {
    const pw = w - 8, pd = d - 8, tw = 22 + k(4) * 16, td = 22 + k(5) * 16, h = 50 + k(6) * 50 + near * 35;
    place({ x: cx, z: cz, w: pw, d: pd, angle: 0, h: 13 + k(2) * 6, kind: 'office', roof: 'flat', floors: 4, bay: 3.6, look: k(3) }, 4);
    place({ x: cx + (k(7) - .5) * (pw - tw) * .6, z: cz + (k(8) - .5) * (pd - td) * .6, w: tw, d: td, angle: 0, h, kind: 'tower', roof: 'flat', floors: Math.round(h / 3.4), bay: 2.2, look: k(9) }, 4);
    return;
  }
  const pw = (w - 4) / 2, pd = (d - 4) / 2;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    const q = n => k(10 + r * 6 + c * 3 + n);
    if (q(0) < .08) continue;
    const floors = 6 + Math.floor(q(1) * 7);
    place({ x: x0 + 2 + pw * (c + .5), z: z0 + 2 + pd * (r + .5), w: pw - 2, d: pd - 2, angle: 0, h: floors * 3.3 + 1.5, kind: 'office', roof: 'flat', floors, bay: 3.6, look: q(2) }, 4);
  }
}

// The estate: a shed in most blocks, with a chimney or tanks in some yards.
function industryBlock(x0, x1, z0, z1, k, place) {
  const w = x1 - x0, d = z1 - z0;
  if (k(1) < .2) return;
  const sw = w - 10 - k(2) * 20, sd = Math.min(d - 10, 28 + k(3) * 30), sx = (x0 + x1) / 2 + (k(4) - .5) * (w - 10 - sw), sz = (z0 + z1) / 2 + (k(5) - .5) * (d - 10 - sd);
  place({ x: sx, z: sz, w: sw, d: sd, angle: 0, h: 8 + k(6) * 5, kind: 'shed', roof: 'flat', floors: 1, bay: 6, look: k(7) }, 5);
  // A chimney or tanks in the yard, where the shed leaves room and the estate's ground still reaches.
  const room = (x, z, r) => (Math.abs(x - sx) > sw / 2 + r || Math.abs(z - sz) > sd / 2 + r) && district(x, z) === 'industry';
  if (k(8) < .18 && room(x0 + 8, z0 + 8, 4)) place({ x: x0 + 8, z: z0 + 8, w: 4.5, d: 4.5, angle: 0, h: 32 + k(9) * 18, kind: 'chimney', roof: 'none', floors: 1, bay: 1, look: k(10) }, 5);
  if (k(11) < .22 && room(x1 - 12, z1 - 12, 9)) place({ x: x1 - 12, z: z1 - 12, w: 14, d: 14, angle: 0, h: 10 + k(12) * 5, kind: 'tank', roof: 'none', floors: 1, bay: 1, look: k(13) }, 5);
}

// The old town: lanes in jittered rings about the cathedral square and radial
// lanes out from it, every lane lined both sides with narrow houses standing
// shoulder to shoulder. A house keeps off the square and off every other lane.
/**
 * An old town of ring lanes and radial lanes about a square, lined shoulder to
 * shoulder with narrow houses: `spec` is { x, z, radius, rings, lanes, lane,
 * seed }, `onSquare(x, z, margin)` names its square, `dry` the lowest ground
 * a lane may run on, and `place(house, limit)` builds a house (city.js's rules
 * for Calmeterre, aurin.js's for Aurin).
 */
export function oldTownPlan(spec, place, streets, onSquare = () => false, dry = 30) {
  const o = spec, seed = spec.seed ?? 0, lanes = [];
  o.rings.forEach((r, n) => {
    const count = 18 + n * 6, pts = [];
    for (let i = 0; i <= count; i++) {
      const a = i / count * Math.PI * 2, rr = r * (1 + (hash(n * 31 + (i % count) + seed, 77) - .5) * .12);
      pts.push([o.x + Math.cos(a) * rr, o.z + Math.sin(a) * rr]);
    }
    lanes.push(resample(pts, 8));
  });
  for (let n = 0; n < o.lanes; n++) {
    const a = n / o.lanes * Math.PI * 2 + (hash(n + seed, 5) - .5) * .5, bend = (hash(n + seed, 6) - .5) * .5, pts = [];
    for (let r = 40; r <= o.radius + 20; r += 8) { const aa = a + bend * (r / o.radius) ** 2; pts.push([o.x + Math.cos(aa) * r, o.z + Math.sin(aa) * r]); }
    lanes.push(pts);
  }
  // Every lane's points on a 25 m grid, to keep a house off the lanes it does not front.
  const cell = (x, z) => Math.floor(x / 25) * 100003 + Math.floor(z / 25), marks = new Map();
  lanes.forEach((pts, n) => { for (const [x, z] of pts) { const key = cell(x, z); if (!marks.has(key)) marks.set(key, []); marks.get(key).push([x, z, n]); } });
  const offLanes = (x, z, n, r) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const [px, pz, m] of marks.get(cell(x + dx * 25, z + dz * 25)) ?? []) if (m !== n && Math.hypot(px - x, pz - z) < r) return false;
    return true;
  };
  // Houses already standing, on a 40 m grid: a house keeps clear of those fronting other lanes (its own lane's stand shoulder to shoulder).
  const taken = new Map(), tcell = (x, z) => Math.floor(x / 40) * 100003 + Math.floor(z / 40);
  const free = (x, z, r, n) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const h of taken.get(tcell(x + dx * 40, z + dz * 40)) ?? []) if (h.n !== n && Math.hypot(h.x - x, h.z - z) < r + h.r) return false;
    return true;
  };
  const occupy = (x, z, r, n) => { const key = tcell(x, z); if (!taken.has(key)) taken.set(key, []); taken.get(key).push({ x, z, r, n }); };
  lanes.forEach((pts, n) => {
    streets.push({ points: pts.filter(([x, z]) => groundHeight(x, z) >= dry && !onSquare(x, z, -6)), width: o.lane, kind: 'lane' });
    // A ring closes on itself: its last houses stop short of its first.
    const total = pts.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);
    const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1, end = closed ? total - 12 : total;
    let travelled = 0, next = 6;
    const last = { [-1]: null, 1: null };
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      travelled += l;
      while (travelled >= next && next < end) {
        const t = 1 - (travelled - next) / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t, ux = (bx - ax) / l, uz = (bz - az) / l;
        const q = c => hash(n * 977 + Math.round(next) * 7 + c + seed, c * 31 + 11), front = 7 + q(1) * 4, depth = 9 + q(2) * 4;
        for (const side of [-1, 1]) {
          const hx = x - uz * side * (o.lane / 2 + 1.5 + depth / 2), hz = z + ux * side * (o.lane / 2 + 1.5 + depth / 2), r = Math.max(depth, front) * .5 + .3;
          // On the inside of a bend the row closes up: a house too near the one before it is left out.
          const prev = last[side], crowded = prev && Math.hypot(prev.x - hx, prev.z - hz) < (prev.d + front) / 2 + .5;
          if (crowded || q(3 + side) < .1 || onSquare(hx, hz, depth / 2 + 2) || !offLanes(hx, hz, n, depth / 2 + o.lane / 2 + 2) || !free(hx, hz, r, n)) continue;
          const floors = 3 + (q(6 + side) < .35 ? 1 : 0);
          if (place({ x: hx, z: hz, w: depth, d: front - .4, angle: Math.atan2(ux, uz), h: floors * 3 + .6, kind: 'old', roof: 'gable', floors, bay: 2.8, look: q(8 + side) }, 3)) { occupy(hx, hz, r, n); last[side] = { x: hx, z: hz, d: front }; }
        }
        next += front;
      }
    }
  });
}

/** Distance from (x, z) to the segment ab. */
export function segmentDistance(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/**
 * The bridge: its deck ends, pylons (each with the ground under it) and its two
 * approach ramps, polylines of [x, z, y] from the deck's height down (or up) to
 * the road's height at a grid junction, never below the ground.
 */
export function bridgePlan() {
  const b = CITY.bridge, [dx, dz] = b.dir, at = t => [b.x + dx * t, b.z + dz * t];
  const ends = [at(b.from), at(b.to)];
  const pylons = b.pylons.map(t => { const [x, z] = at(t); return { x, z, t, ground: groundHeight(x, z) }; });
  const approaches = ends.map((end, i) => {
    const target = b.approaches[i], points = resample([end, target], 16), road = groundHeight(target[0], target[1]) + .95;
    return { points: points.map(([x, z], k) => [x, z, Math.max(groundHeight(x, z) + .95, b.deck + (road - b.deck) * k / (points.length - 1))]), width: 14, kind: 'ramp' };
  });
  return { ends, pylons, approaches, deck: b.deck, water: Math.min(...[0, .25, .5, .75, 1].map(s => groundHeight(ends[0][0] + (ends[1][0] - ends[0][0]) * s, ends[0][1] + (ends[1][1] - ends[0][1]) * s))) };
}

/**
 * The promenade: its paving's points along the gorge rim, the balustrade's
 * posts ([x, z, angle] every 12 m on the gorge side), its trees and the lanes
 * joining it to the old town.
 */
export function promenadePlan() {
  const p = CITY.promenade, rim = [];
  // The rim on the town's side: walking west from the town, the last ground still `rim` metres up.
  for (let z = p.from; z <= p.to; z += 12) {
    let x = p.scan[1];
    while (x > p.scan[0] && groundHeight(x - 4, z) >= p.rim) x -= 4;
    rim.push([x, z]);
  }
  // The rim is noisy ground: the paving takes a running average of it.
  const points = rim.map(([, z], i) => { const slice = rim.slice(Math.max(0, i - 3), i + 4); return [slice.reduce((s, q) => s + q[0], 0) / slice.length + p.setback, z]; });
  // Lanes from the paving straight toward the cathedral, as far as the old town's outer ring.
  const o = CITY.oldTown, lanes = p.lanes.map(z => {
    const from = points.reduce((best, q) => Math.abs(q[1] - z) < Math.abs(best[1] - z) ? q : best), dx = o.x - from[0], dz = o.z - from[1], l = Math.hypot(dx, dz), reach = l - (o.radius - 50);
    return { points: resample([from, [from[0] + dx / l * reach, from[1] + dz / l * reach]], 8), width: o.lane, kind: 'lane' };
  });
  const onLane = (x, z) => lanes.some(l => segmentDistance(x, z, l.points[0], l.points.at(-1)) < 7);
  const posts = [], trees = [];
  points.forEach(([x, z], i) => {
    if (i === 0) return;
    const [px, pz] = points[i - 1], l = Math.hypot(x - px, z - pz), ux = (x - px) / l, uz = (z - pz) / l, mx = (x + px) / 2, mz = (z + pz) / 2;
    // The gorge lies to the left of the path (it runs south to north with the gorge west of it): the balustrade there, the trees to the right.
    posts.push([mx - uz * (p.width / 2 - .4), mz + ux * (p.width / 2 - .4), Math.atan2(ux, uz), l]);
    if (i % 2 === 0) { const t = hash(i, 909), tx = x + uz * (p.width / 2 + 3), tz = z - ux * (p.width / 2 + 3); trees.push([tx, groundHeight(tx, tz) - 2, tz, .7 + t * .3, t, 1, .75 + t * .15]); }
    // The gardens between the promenade and the old town: trees scattered over the lawns.
    for (let n = 0; n < p.gardens; n++) {
      const k = hash(i * 7 + n, 313), off = 25 + hash(i * 7 + n, 317) * 110, gx = x + uz * off + ux * (k - .5) * 10, gz = z - ux * off + uz * (k - .5) * 10;
      if (groundHeight(gx, gz) < p.rim || Math.hypot(gx - CITY.oldTown.x, gz - CITY.oldTown.z) < CITY.oldTown.radius + 12 || onLane(gx, gz)) continue;
      trees.push([gx, groundHeight(gx, gz) - 2, gz, .6 + k * .5, hash(i * 7 + n, 331), 1]);
    }
  });
  return { points, width: p.width, posts, trees, lanes };
}

/**
 * The city's plan: `buildings` ({ x, z, w, d, angle, base, top, kind, roof,
 * floors, bay, look }, `angle` turning local z along the street so `d` is the
 * frontage and `w` the depth), `streets` ({ points, width, kind }), `trees`
 * ([x, y, z, size, tone, broadleaf, scale], as the forest plants them) and
 * `plazas` ({ x, z, w, d, rot }). `blocked(x, z)` names ground that is taken
 * (roads, the railway, the airports): no building stands on it.
 */
export function cityPlan(blocked = () => false) {
  const buildings = [], streets = [], trees = [], plazas = [];
  // Ground the city keeps open: the station, the park, the stadium and the cathedral square.
  const reserved = (x, z) => onStation(x, z) || inEllipse(x, z, CITY.park, 10) || Math.hypot(x - CITY.stadium.x, z - CITY.stadium.z) < CITY.stadium.rx + CITY.stadium.clear - 30 || onCathedralSquare(x, z, 2);
  // The bridge's ramps run from its deck ends to a grid junction on each bank; nothing is built within 14 m of them.
  const bridge = bridgePlan(), nearRamp = (x, z) => bridge.approaches.some(a => segmentDistance(x, z, a.points[0], a.points.at(-1)) < 14 + CITY.bridge.width / 2);
  const clear = b => !reserved(b.x, b.z) && !nearRamp(b.x, b.z) && !blocked(b.x, b.z) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !nearRamp(x, z));
  const place = (b, limit) => {
    const f = footing(b, limit);
    if (!f || !clear(b)) return false;
    buildings.push({ ...b, base: f.base, top: f.g + b.h });
    return true;
  };
  const g = CITY.grid, W = g.widths, nx = Math.round((g.x1 - g.x0) / g.avenue), nz = Math.round((g.z1 - g.z0) / g.street);
  const avenueWidth = i => i % g.boulevardEvery === 0 ? W.boulevard : W.avenue, ax = i => g.x0 + i * g.avenue, sz = j => g.z0 + j * g.street;
  const built = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x0 = ax(i) + avenueWidth(i) / 2, x1 = ax(i + 1) - avenueWidth(i + 1) / 2, z0 = sz(j) + W.street / 2, z1 = sz(j + 1) - W.street / 2;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, kind = district(cx, cz);
    if (!GRID_KINDS.has(kind) || onStation(cx, cz)) continue;
    const k = q => hash(i * 7 + q * 131, j * 13 + q * 977), density = urban(cx, cz);
    if (kind === 'suburb' && (density < SPARSE || k(9) > density + .25)) continue;
    const before = buildings.length;
    if (kind === 'core') coreBlock(x0, x1, z0, z1, k, place);
    else if (kind === 'industry') industryBlock(x0, x1, z0, z1, k, place);
    else perimeterBlock(kind, x0, x1, z0, z1, k, place, density);
    if (buildings.length > before) built[j * nx + i] = 1;
  }
  // Streets along every built block, on dry ground; boulevards get a row of trees down the middle.
  const isBuilt = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && built[j * nx + i] === 1;
  // Streets keep to the terraces: none runs down the gorge's walls.
  const dry = pts => pts.every(([x, z]) => groundHeight(x, z) >= 95);
  for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) {
    if (!isBuilt(i - 1, j) && !isBuilt(i, j)) continue;
    const points = resample([[ax(i), sz(j)], [ax(i), sz(j + 1)]], 16);
    if (!dry(points)) continue;
    const boulevard = i % g.boulevardEvery === 0;
    streets.push({ points, width: avenueWidth(i), kind: boulevard ? 'boulevard' : 'avenue' });
    if (boulevard) for (let z = sz(j) + 10; z < sz(j + 1) - 6; z += 16) { const t = hash(i * 3 + 1, Math.round(z)); trees.push([ax(i), groundHeight(ax(i), z) - 2, z, .6 + t * .2, t, 1, .62 + t * .12]); }
  }
  for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) {
    if (!isBuilt(i, j - 1) && !isBuilt(i, j)) continue;
    const points = resample([[ax(i), sz(j)], [ax(i + 1), sz(j)]], 16);
    if (dry(points)) streets.push({ points, width: W.street, kind: 'street' });
  }
  oldTownPlan(CITY.oldTown, place, streets, onCathedralSquare);
  // The promenade's lanes and trees, and the bridge's ramps, join the streets; a
  // ramp runs on along the ground to the nearest street where its junction was not built.
  const promenade = promenadePlan();
  for (const ramp of bridge.approaches) {
    const [ex, ez] = ramp.points.at(-1);
    let best = null, near = 400;
    for (const s of streets) if (s.kind !== 'lane') for (const [x, z] of s.points) { const d = Math.hypot(x - ex, z - ez); if (d < near) { near = d; best = [x, z]; } }
    if (best && near > 4) for (const [x, z] of resample([[ex, ez], best], 16).slice(1)) ramp.points.push([x, z, groundHeight(x, z) + .95]);
  }
  streets.push(...promenade.lanes, ...bridge.approaches);
  trees.push(...promenade.trees);
  // The park's trees, thickest at its edges round open lawns.
  const p = CITY.park;
  for (let n = 0; n < p.trees; n++) {
    const a = hash(n, 301) * Math.PI * 2, r = Math.sqrt(.15 + hash(n, 302) * .85), x = p.x + Math.cos(a) * p.rx * r, z = p.z + Math.sin(a) * p.rz * r, t = hash(n, 303);
    if (groundHeight(x, z) < 30 || blocked(x, z)) continue;
    trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .5, hash(n, 304), 1]);
  }
  const s = CITY.station, [dx, dz] = s.dir, px = -dz, pz = dx, hall = { x: s.x + dx * 55 + px * 30, z: s.z + dz * 55 + pz * 30 };
  plazas.push({ x: CITY.cathedral.x, z: CITY.cathedral.z, w: CITY.oldTown.square[0], d: CITY.oldTown.square[1], rot: 0 });
  plazas.push({ x: hall.x + px * (s.hall[1] / 2 + s.square[1] / 2 + 2), z: hall.z + pz * (s.hall[1] / 2 + s.square[1] / 2 + 2), w: s.square[0], d: s.square[1], rot: Math.atan2(-dz, dx) });
  return { buildings, streets, trees, plazas, hall: { ...hall, rot: Math.atan2(-dz, dx) }, bridge, promenade, mast: { ...CITY.mast, ground: groundHeight(CITY.mast.x, CITY.mast.z) } };
}
