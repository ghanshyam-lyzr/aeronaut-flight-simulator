// The one height function: flight collisions, scenery placement, the map and the
// rendered mesh call groundHeight; the lake shader runs groundShader, the same
// arithmetic in GLSL, so water always knows its true depth. Keep them in step:
// every change below has its twin in the template further down.
import { AIRFIELD } from './airfield.js';
import { SHAPES, ROUTES, WORLD, CORE, WATER_LEVEL, AIRPORT_SITES } from './regions.js';
import { GRADED_AIRPORTS } from './airports.js';
import { numerics, nativeSurface, nativeTerrain, sampleNativeGrid } from './wasm/runtime.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export function hash(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
export function noise(x, z) { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return mix(mix(hash(ix, iz), hash(ix + 1, iz), sx), mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), sx), sz); }
export function fbm(x, z) { return noise(x, z) * .55 + noise(x * 2.03 + 17, z * 2.03 + 31) * .27 + noise(x * 4.13 + 51, z * 4.13 + 11) * .12 + noise(x * 8.17, z * 8.17) * .06; }
function ridge(x, z) { return 1 - Math.abs(noise(x, z) * 2 - 1); }
/**
 * Alpine relief over the high ground: crests of ridged noise, squared so their ridgelines come to sharp arêtes and
 * the faces between them are concave, in three octaves each gated by the one above (a ridged multifractal). Full
 * beyond the original world (CORE), easing in over `edge` metres beyond it; inside it, full on the ranges away from
 * the original valley, but none within valley[0] metres of its line (the valley keeps its walls bit for bit), easing in
 * by valley[1]; only on ground between `low` and `high` metres and above; `relief` metres from the lowest gullies to
 * the sharpest crests.
 */
export const ALPINE = Object.freeze({ edge: 4000, valley: Object.freeze([5700, 8500]), low: 950, high: 1750, relief: 1300, approach: 9000, guard: Object.freeze([1500, 3500]),
  // The faces: couloirs every `couloir` metres across the fall line, cut up to `depth` metres, and rock bands, ledges
  // stepping down every `band` metres of height, pulled `bands` of the way to their steps; both only where the crests'
  // own slope passes `steep` (from none to full), the gradient read `probe` metres either way.
  // The couloirs are laid out from a lattice every `lattice` metres, each point with its own phase, blended between the
  // four round a point: measured from far-off coordinates, a turn of the fall line would sweep them into jitter.
  couloir: 330, depth: 130, band: 180, bands: .6, steep: Object.freeze([.25, .8]), probe: 90, lattice: 600 });
// Every field's (and surveyed site's) runway and finals, `approach` metres out either way: the crests ease off within
// ALPINE.guard of them, so no final gains a new wall.
const GUARDED = [...GRADED_AIRPORTS.map(g => g.airport), ...AIRPORT_SITES.filter(s => !GRADED_AIRPORTS.some(g => g.airport.id === s.id))]
  .map(a => ({ x: a.x, z: a.z, sin: Math.sin(a.heading), cos: Math.cos(a.heading), reach: a.runwayLength / 2 + ALPINE.approach }));
/** How much of the alpine crests (0 to 1) may stand at (x, z), whatever the ground's height: none in CORE or near a final. */
export const alpineReach = (x, z) => alpineSpread(x, z, Math.abs(x - valleyCurve(z) + (noise(x * .00055, z * .00055) - .5) * 230)) * approachGuard(x, z);
/** The crests' spread before the fields' guards, `dist` being the distance from the original valley's line. */
const alpineSpread = (x, z, dist) => Math.max(smooth(CORE.maxX, CORE.maxX + ALPINE.edge, Math.max(Math.abs(x), Math.abs(z))), smooth(ALPINE.valley[0], ALPINE.valley[1], dist));
function approachGuard(x, z) {
  let guard = 1;
  for (const a of GUARDED) {
    const dx = x - a.x, dz = z - a.z, along = Math.max(Math.abs(dx * a.sin - dz * a.cos) - a.reach, 0), cross = dx * a.cos + dz * a.sin;
    guard = Math.min(guard, smooth(ALPINE.guard[0], ALPINE.guard[1], Math.sqrt(along * along + cross * cross)));
  }
  return guard;
}
function alpineCrest(x, z) {
  const r1 = ridge(x * .00085 + 21, z * .00085 + 37), r2 = ridge(x * .0019 + 5, z * .0019 + 43), r3 = ridge(x * .0041 + 29, z * .0041 + 3);
  return r1 * r1 * .55 + r1 * r2 * r2 * .3 + r2 * r3 * r3 * .15 - .3;
}
/** The crests' broad shape (their two lower octaves), whose fall line the couloirs follow. */
function alpineBroad(x, z) {
  const r1 = ridge(x * .00085 + 21, z * .00085 + 37), r2 = ridge(x * .0019 + 5, z * .0019 + 43);
  return r1 * r1 * .55 + r1 * r2 * r2 * .3;
}
/**
 * The height the crests add at (x, z) on ground `h` high, `alpine` of the way in: the crest, couloirs cut down its
 * faces along their fall lines, and its steep high ground stepped into rock bands.
 */
function alpineFace(x, z, h, alpine) {
  const A = ALPINE, e = A.probe, gx = (alpineBroad(x + e, z) - alpineBroad(x - e, z)) / (2 * e), gz = (alpineBroad(x, z + e) - alpineBroad(x, z - e)) / (2 * e);
  const g = Math.sqrt(gx * gx + gz * gz) + 1e-9, steep = smooth(A.steep[0], A.steep[1], g * A.relief) * alpine;
  let lift = alpine * alpineCrest(x, z) * A.relief;
  if (steep > 0) {
    // Across the fall line, wandering a little, a narrow groove every `couloir` metres.
    const wander = (noise(x * .0031 + 13, z * .0031 + 19) - .5) * A.couloir * 1.5, u = x / A.lattice, v = z / A.lattice, i = Math.floor(u), j = Math.floor(v);
    const su = smooth(0, 1, u - i), sv = smooth(0, 1, v - j);
    // Each point's own grooves hold most of the ground round it (weights to the fourth power), so they stay crisp
    // and only jog where two points' meet.
    let groove = 0, total = 0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const across = ((x - (i + a) * A.lattice) * gz - (z - (j + b) * A.lattice) * gx) / g + wander + hash(i + a + 701, j + b + 709) * A.couloir;
      const w0 = (a ? su : 1 - su) * (b ? sv : 1 - sv), w = w0 * w0 * w0 * w0 + 1e-6;
      groove += w * smooth(.72, .98, 1 - Math.abs(Math.sin(across * Math.PI / A.couloir))); total += w;
    }
    lift -= groove / total * A.depth * steep;
    const f = (h + lift) / A.band, stepped = (Math.floor(f) + smooth(.55, 1, f - Math.floor(f))) * A.band;
    lift += (stepped - h - lift) * A.bands * steep;
  }
  return lift;
}

const { westValley: W, plateau: P, basin: B, divide: D, rim: R, trough: T, lowlands: L, sea: S, highlands: H, isles: K, lakes: M, icecap: I } = SHAPES;
// The way the ice flowed across the lake district, for its long lakes.
const FLOW_C = Math.cos(M.flow), FLOW_S = Math.sin(M.flow);
// Four widths (plus the wobble of up to 370 m) from its line a corridor has
// handed the ground back to the mountainside, so points outside this box skip it.
const boxed = r => {
  const reach = r.width * 4 + 400, xs = r.points.map(p => p[0]), zs = r.points.map(p => p[1]);
  return { ...r, box: [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach] };
};
const CARVED = ROUTES.filter(r => r.carve !== false && !r.outer).map(boxed);
const OUTER_CARVED = ROUTES.filter(r => r.carve !== false && r.outer).map(boxed);
// The trough is cut within 2.2 half-widths (plus its wobble) of its line.
const TROUGH_BOX = (() => {
  const reach = Math.max(...T.points.map(p => p[3])) * 2.2 + 800, xs = T.points.map(p => p[0]), zs = T.points.map(p => p[1]);
  return [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
})();
const { x: airportX, z: airportZ, elevation: airportY } = AIRFIELD;
// Kervenn's fields, each raised on an island of its own round its graded box.
const ISLE_FIELDS = GRADED_AIRPORTS.filter(g => g.airport.region === 'western-isles');
// Oxbow lakes: [x, z, radius, ux, uz], a ring left open toward (ux, uz).
const OXBOWS = L.oxbows.map(([x, z, r, open]) => [x, z, r, Math.sin(open), -Math.cos(open)]);
// Lava flows: [ux, uz, length, half-width, thickness], (ux, uz) along the bearing.
const FLOWS = H.flows.map(([bearing, length, width, thick]) => [Math.sin(bearing), -Math.cos(bearing), length, width, thick]);

// The Vérane: Val Verdance's river. It rises at the head of the valley, winds down
// the meadow floor (swinging round Verdance Meadow's runway), runs faster down the
// valley's long fall and spreads into Lac Vérane at its foot. Its surface keeps
// a little under the floor it crosses; the ground is cut into a channel under it,
// with banks that rise from the water's edge, and the lake is carved below the
// world's water level, so the lake water fills it.
export const RIVER = Object.freeze({
  from: -17500,            // z of the spring
  mouth: 23000,            // z where it meets the lake's level
  meander: [[170, .0011, .7], [95, .0029, 2.1], [55, .0068, .3]],   // [metres, per metre, phase]
  half: [3, 15],           // half-width at the spring and the mouth, metres
  depth: [.8, 2.6],        // water depth at the channel's middle
  drop: 1.7,               // metres from the floor down to the water
  bank: 12,                // the bank's run from the water's edge up to the meadow
  level: 10.25,            // the water's height where it reaches the lake
  avoid: { x: -23900, z: -3100, reach: [1700, 3000], offset: 950 },   // well clear of Verdance Meadow's graded field
  lake: { x: -17700, z: 24300, rx: 1500, rz: 1000, bed: -7 },
  step: 250,               // metres between the surface's knots
  to: 23250,               // z of the last knot, in the lake
});
const riverMeander = z => { const [m0, m1, m2] = RIVER.meander; return m0[0] * Math.sin(z * m0[1] + m0[2]) + m1[0] * Math.sin(z * m1[1] + m1[2]) + m2[0] * Math.sin(z * m2[1] + m2[2]); };
const AVOID_SIDE = riverMeander(RIVER.avoid.z) < 0 ? -1 : 1;
/** x of the Vérane's middle at z (from its spring to its mouth). */
export function riverX(z) {
  const wc = westValleyCurve(z), A = RIVER.avoid;
  const meander = riverMeander(z);
  return mix(wc - (noise(wc * .0006 + 7, z * .0006 + 3) - .5) * 700 + meander, A.x + AVOID_SIDE * A.offset + meander * .3, 1 - smooth(A.reach[0], A.reach[1], Math.abs(z - A.z)));
}
/** The river's half-width and depth at z, narrow and shallow at its spring. */
export const riverHalf = z => mix(RIVER.half[0], RIVER.half[1], smooth(RIVER.from, RIVER.mouth, z)) * (.4 + .6 * smooth(RIVER.from, RIVER.from + 800, z));
const riverDepth = z => mix(RIVER.depth[0], RIVER.depth[1], smooth(RIVER.from, RIVER.mouth, z)) * smooth(RIVER.from - 100, RIVER.from + 500, z);
/**
 * The water's height at z, worked out once from the ground along the river's line
 * (riverKnots, below): a little under the lowest ground near each knot, linear
 * between knots RIVER.step apart. The drawn water (rivers.js) lies on the drawn
 * ground where that is higher: its grid is coarser than the channel.
 */
export function riverSurface(z) {
  const knots = riverKnots;
  let y = knots[0];
  for (let i = 1; i < knots.length; i++) y += (knots[i] - knots[i - 1]) / RIVER.step * clamp(z - (RIVER.from + (i - 1) * RIVER.step), 0, RIVER.step);
  return y;
}
let riverKnots = null;
/** Whether (x, z) is within reach of the Vérane's channel and banks or of its lake (a generous test). */
export function nearRiver(x, z) {
  const k = RIVER.lake;
  if (Math.hypot((x - k.x) / k.rx, (z - k.z) / k.rz) < 1.45) return true;
  return z > RIVER.from - 200 && z < RIVER.to + 200 && Math.abs(x - riverX(z)) < 400;
}
/**
 * The least height a crossing over the Vérane at (x, z) must keep (its banks' top and
 * 3 m clear), or -Infinity away from it.
 */
export function riverCrossing(x, z) {
  if (!nearRiver(x, z) || z < RIVER.from || z > RIVER.to) return -Infinity;
  const rx = riverX(z), half = riverHalf(z);
  if (Math.abs(x - rx) > half + 6) return -Infinity;
  return Math.max(groundHeight(rx - half - 14, z), groundHeight(rx + half + 14, z)) + 3;
}
function riverCarve(x, z, h) {
  const half = riverHalf(z), d = Math.abs(x - riverX(z)), bank = RIVER.bank;
  if (d >= half + bank * 6) return h;
  const surface = riverSurface(z);
  if (d < half) return Math.min(h, surface - riverDepth(z) * (1 - (d / half) * (d / half)));
  // Ground lower than the bank's top is raised to it, so the water never spills; a higher bank runs further back.
  const raised = Math.max(h, surface + 1), run = bank + (raised - surface) * 1.5;
  if (d < half + run) return mix(surface, raised, smooth(half, half + run, d));
  return mix(raised, h, smooth(half + run, half + run + bank, d));
}
function lakeCarve(x, z, h) {
  const k = RIVER.lake, ex = (x - k.x) / k.rx, ez = (z - k.z) / k.rz, e = Math.sqrt(ex * ex + ez * ez) + (noise(x * .0012 + 11, z * .0012 + 3) - .5) * .25;
  if (e >= 1.25) return h;
  return Math.min(h, mix(k.bed + e * e * 10, h, smooth(.55, 1.2, e)));
}

/** The central lake's centreline: x of the valley floor at z. */
export const valleyCurve = z => Math.sin(z * .00028) * 480 + Math.sin(z * .00074) * 170;
/** The western valley's centreline. */
export const westValleyCurve = z => W.x + Math.sin(z * W.f1 + W.p1) * W.a1 + Math.sin(z * W.f2) * W.a2 + smooth(W.bendFrom, W.bendTo, z) * W.bend;
/** Normalised distance from the southern basin's centre (1 is about the shore). */
export const basinDistance = (x, z) => Math.sqrt(((x - B.x) / B.rx) ** 2 + ((z - B.z) / B.rz) ** 2);
/** The Calme's centreline across Calmeterre: x of the river at z. */
export const calmeCurve = z => L.river.x + Math.sin(z * .00012 + .4) * 3800 + Math.sin(z * .00041 + 1.3) * 1100 + Math.sin(z * .0011) * 260 + smooth(L.river.bendFrom, L.river.bendTo, z) * L.river.bend;
/** Calmeterre's western edge at z: the foot of the Orvane Escarpment, swinging west toward the sea. */
export const lowlandEdge = z => L.edge - smooth(36000, 46000, z) * 9000;
/** Normalised distance from the Mer d'Aurin's centre (1 is about the shore). */
export const seaDistance = (x, z) => Math.sqrt(((x - S.x) / S.rx) ** 2 + ((z - S.z) / S.rz) ** 2);

// Away from the central valley its walls stop steepening: the quadratic rise is
// unchanged within 6 km and eases toward a ceiling beyond it.
const capDistance = d => d < 6000 ? d : 6000 + 3000 * (1 - Math.exp((6000 - d) / 3000));

// A corridor lowers the ground toward its floor and eases back into the original
// mountainside across its walls, so the walls keep the range's own relief.
function corridorCut(x, z, h, route, detail) {
  let best = h;
  const { points, width } = route;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.sqrt((x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2);
    if (d >= width * 4) continue; // Untouched (mix would round the height by an ulp).
    best = Math.min(best, mix(mix(a[2], b[2], smooth(0, 1, t)) + detail, h, smooth(width * .5, width * 4, d)));
  }
  return best;
}

// A glacial trough: a flat floor between walls that steepen into the mountains
// (a U, not the corridors' V). Like a corridor it only ever lowers the ground.
// La Calotte's outlet glaciers are cut within 2.2 half-widths of their lines.
const OUTLET_BOX = (() => {
  const all = I.outlets.flatMap(o => o.points), reach = Math.max(...all.map(p => p[3])) * 2.2 + 200, xs = all.map(p => p[0]), zs = all.map(p => p[1]);
  return [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
})();
// The cap's nunataks: four-faced horns, each face's outward direction.
const NUNATAKS = I.nunataks.map(([x, z, rise, r, turn]) => ({ x, z, rise, r, faces: [turn, turn + 1.4, turn + 3.05, turn + 4.6].map(a => [Math.cos(a), Math.sin(a)]) }));
/** The meltwater lakes at the snouts: a bed below each lake's level within .8 of its ellipse, its moraine 12 m above it at the edge. */
// The lakes are cut within 1.5 of their ellipses.
const LAKE_BOX = (() => {
  const xs = I.lakes.flatMap(L => [L.x - L.rx * 1.5, L.x + L.rx * 1.5]), zs = I.lakes.flatMap(L => [L.z - L.rz * 1.5, L.z + L.rz * 1.5]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
})();
function lakeBasin(x, z, h) {
  for (const L of I.lakes) {
    const e = Math.sqrt(((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2);
    if (e >= 1.5) continue;
    const w = e + (noise(x * .004 + 471, z * .004 + 479) - .5) * .12;
    h = mix(L.level - L.depth * (1 - smooth(.2, .8, w)) + 12 * smooth(.8, 1, w), h, smooth(1, 1.5, e));
  }
  return h;
}
/** The outlet glaciers' valleys: a flat floor of ice half a half-width either side of each line, walls rising beyond; the ice stands at its surface near its line. */
function outletCut(x, z, h, detail) {
  let best = h, fill = -1e5;
  for (const outlet of I.outlets) {
    const points = outlet.points;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.sqrt((x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2), w = mix(a[3], b[3], t);
      if (d >= w * 2.2) continue;
      const u = Math.max(d / w - .5, 0);
      const surface = mix(a[2], b[2], smooth(0, 1, t)) + detail;
      best = Math.min(best, mix(surface + Math.min(u * u, 1.6) * I.outletRise, h, smooth(w * 1.2, w * 2.2, d)));
      fill = Math.max(fill, surface - smooth(I.outletFill[0], I.outletFill[1], d / w) * I.outletDrop - smooth(I.outletFill[1], 1.2, d / w) * 1e4);
    }
  }
  return Math.max(best, fill);
}

function troughCut(x, z, h, detail) {
  let best = h;
  const points = T.points;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.sqrt((x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2), w = mix(a[3], b[3], t);
    if (d >= w * 2.2) continue;
    const u = Math.max(d / w - .5, 0);
    best = Math.min(best, mix(mix(a[2], b[2], smooth(0, 1, t)) + detail + Math.min(u * u, 1.6) * T.rise, h, smooth(w * 1.2, w * 2.2, d)));
  }
  return best;
}

// The outer regions beyond the Divide. Every weight here is zero inside CORE,
// so the original world never pays for them (and the GLSL twin skips them there too).
function outerHeight(x, z, h) {
  // South of the sea the central valley's line closes into the mountains again.
  if (z > 56000) h += smooth(56000, 62000, z) * (1 - smooth(1000, 5500, Math.abs(x - valleyCurve(z)))) * 900;
  // Calmeterre: floodplain, terraces and farm hills either side of the Calme.
  if (x > 27000) {
    const weight = smooth(-2500, 3000, x - lowlandEdge(z) + (noise(x * .0005 + 61, z * .0005 + 17) - .5) * 3000)
      * smooth(L.north - 3000, L.north + 3000, z + (noise(x * .0005 + 7, z * .0005 + 83) - .5) * 4000)
      // and gives way to the far range near the world's edge.
      * (1 - smooth(60500, 67000, Math.max(x, z) + (noise(x * .0006 + 11, z * .0006 + 61) - .5) * 3000));
    if (weight > 0) {
      const d = Math.abs(x - calmeCurve(z) + (noise(x * .0008 + 9, z * .0008 + 27) - .5) * 300);
      let plain = mix(L.top, L.foot, smooth(L.north, 48000, z)) + (fbm(x * .0011 + 71, z * .0011 + 3) - .5) * 16;
      for (let i = 0; i < L.terraces.length; i++) plain += L.terraces[i][1] * smooth(L.terraces[i][0] - 300, L.terraces[i][0] + 300, d);
      plain += smooth(9000, 16000, d) * (fbm(x * .0007 + 13, z * .0007 + 5) - .25) * 420;
      // The channel fades out where the river has run into the sea.
      plain = mix(plain, -4, (1 - smooth(L.river.width * .6, L.river.width * 2.2, d)) * (1 - smooth(L.river.mouth, L.river.mouth + 4000, z)));
      for (let i = 0; i < OXBOWS.length; i++) {
        const o = OXBOWS[i], ox = x - o[0], oz = z - o[1], r = Math.sqrt(ox * ox + oz * oz) + 1e-3;
        plain = mix(plain, -2, (1 - smooth(60, 150, Math.abs(r - o[2]))) * smooth(.45, .15, (ox * o[3] + oz * o[4]) / r));
      }
      h = mix(h, plain, weight);
    }
  }
  // Cendre: lava tableland, cinder cones and the caldera with its crater lake.
  if (x < -36500) {
    const zw = z + (noise(x * .0005 + 89, z * .0005 + 5) - .5) * 5000;
    const weight = (1 - smooth(H.edge - 4000, H.edge + 2000, x + (noise(x * .0005 + 3, z * .0005 + 47) - .5) * 3000)) * smooth(-46000, -40000, zw) * (1 - smooth(36000, 42000, zw))
      * smooth(-67500, -62000, x + (noise(x * .0006 + 11, z * .0006 + 61) - .5) * 3000);
    if (weight > 0) {
      let top = H.elevation + (fbm(x * .00035 + 31, z * .00035 + 19) - .5) * 300 + (fbm(x * .0012 + 5, z * .0012 + 2) - .5) * 70;
      const F = H.farmland, farm = 1 - smooth(.55, 1, Math.sqrt(((x - F.x) / F.rx) ** 2 + ((z - F.z) / F.rz) ** 2));
      top = mix(top, F.elevation + (fbm(x * .0007 + 17, z * .0007 + 13) - .5) * 26, farm);
      const coneNoise = .92 + noise(x * .003 + 7, z * .003 + 7) * .16;
      for (let i = 0; i < H.cones.length; i++) {
        const c = H.cones[i], d = Math.sqrt((x - c[0]) ** 2 + (z - c[1]) ** 2) * coneNoise;
        top += c[3] * smooth(c[2], c[2] * .2, d) - c[4] * smooth(c[2] * .24, c[2] * .05, d);
      }
      const C = H.caldera, dc = Math.sqrt((x - C.x) ** 2 + (z - C.z) ** 2) * (.95 + noise(x * .0012 + 19, z * .0012 + 23) * .1);
      // Lava tongues: flat-topped lobes with steep fronts, running out from the flanks.
      for (let i = 0; i < FLOWS.length; i++) {
        const f = FLOWS[i], ox = x - C.x, oz = z - C.z, along = ox * f[0] + oz * f[1], across = Math.abs(ox * f[1] - oz * f[0]) * coneNoise;
        top += f[4] * smooth(f[3], f[3] * .6, across) * smooth(C.r * .9, C.r * 1.3, along) * smooth(C.r + f[2], C.r + f[2] - 700, along);
      }
      if (dc < C.r) {
        const k = C.island;
        top = mix(C.bed, C.rim, smooth(C.r * .72, C.r, dc)) + k[3] * smooth(k[2], k[2] * .15, Math.sqrt((x - k[0]) ** 2 + (z - k[1]) ** 2));
      } else top = mix(top, C.rim, smooth(C.r * 2.7, C.r, dc));
      h = mix(h, top, weight);
    }
  }
  // La Calotte: a smooth dome of ice over the buried ranges, their highest summits standing through it.
  if (x < -38000 && z < -40000) {
    const e = Math.sqrt(((x - I.x) / I.rx) ** 2 + ((z - I.z) / I.rz) ** 2) + (noise(x * .0003 + 401, z * .0003 + 409) - .5) * .25;
    const weight = (1 - smooth(.78, 1.02, e)) * (1 - smooth(I.edge - 2500, I.edge + 2500, Math.max(-x, -z) + (noise(x * .0005 + 419, z * .0005 + 421) - .5) * 3000));
    if (weight > 0) {
      // Long swells in the ice and the wind's ripples on it.
      const dome = I.top - (I.top - I.rim) * Math.min(e, 1) ** 2 + (fbm(x * .0005 + 431, z * .0005 + 433) - .5) * 70 + (noise(x * .004 + 439, z * .004 + 443) - .5) * 6;
      // Round the summit the ice lies deeper still, smooth for the altiport's strip.
      const summit = smooth(I.summit[1], I.summit[0], Math.sqrt((x - I.x) ** 2 + (z - I.z) ** 2)) * I.summit[2];
      h = mix(h, Math.max(dome, h - I.bury - summit), weight);
      // Horns of rock standing through the ice, their faces concave and steepening to the summit.
      for (const n of NUNATAKS) {
        const dx = x - n.x, dz = z - n.z;
        if (dx * dx + dz * dz > n.r * n.r * 2.6) continue;
        let reach = -1e9;
        for (const [c, s] of n.faces) reach = Math.max(reach, dx * c + dz * s);
        reach += (noise(x * .006 + 461, z * .006 + 467) - .5) * n.r * .3;
        h += n.rise * Math.pow(clamp(1 - reach / n.r, 0, 1), .85) * weight;
      }
    }
  }
  // Its outlet glaciers, pouring through the gaps in its walls, and the lakes at their snouts.
  if (x > LAKE_BOX[0] && x < LAKE_BOX[2] && z > LAKE_BOX[1] && z < LAKE_BOX[3]) h = lakeBasin(x, z, h);
  if (x > OUTLET_BOX[0] && x < OUTLET_BOX[2] && z > OUTLET_BOX[1] && z < OUTLET_BOX[3]) h = outletCut(x, z, h, (noise(x * .004 + 451, z * .004 + 457) - .5) * 8);
  // Mer d'Aurin: a coastal plain along the north shore, the sea bed and its islands.
  if (z > S.north - 700) {
    const north = smooth(S.north, S.northFull, z + (noise(x * .0007 + 97, z * .0007 + 11) - .5) * 1400), e = seaDistance(x, z) + (noise(x * .0004 + 13, z * .0004 + 29) - .5) * .16;
    const coastWeight = (1 - smooth(1.35, 1.8, e)) * (1 - smooth(.72, .97, Math.abs(x - S.x) / S.rx + (noise(x * .0006 + 31, z * .0006 + 3) - .5) * .2)) * north;
    if (coastWeight > 0) h = mix(h, Math.min(12 + Math.max(e - 1, 0) * 160 + (fbm(x * .0009 + 37, z * .0009 + 41) - .5) * 16, h), coastWeight);
    if (e < 1.25) {
      const bed = S.floor + smooth(.35, 1.06, e) * (16 - S.floor) + (fbm(x * .0011 + 43, z * .0011 + 47) - .5) * 24 * smooth(.8, 1.1, e);
      // The islands rise from the bed, whatever the ground was before the sea.
      const islandNoise = .88 + noise(x * .005 + 3, z * .005 + 1) * .24;
      let islands = 0;
      for (let i = 0; i < S.islands.length; i++) { const k = S.islands[i]; islands += k[3] * smooth(k[2], k[2] * .15, Math.sqrt((x - k[0]) ** 2 + (z - k[1]) ** 2) * islandNoise); }
      h = mix(h, Math.min(bed, h) + islands, (1 - smooth(1.04, 1.25, e)) * north);
    }
  }
  // Kervenn: islands standing out of a drowned coast, cliffs where the coast is hard.
  if (x < -24500 && z > 42000) {
    const e = Math.sqrt(((x - K.x) / K.rx) ** 2 + ((z - K.z) / K.rz) ** 2) + (noise(x * .0003 + 131, z * .0003 + 137) - .5) * .3;
    const weight = (1 - smooth(.82, 1.06, e)) * (1 - smooth(K.edge - 2500, K.edge + 2500, Math.max(-x, z) + (noise(x * .0005 + 5, z * .0005 + 9) - .5) * 3000));
    if (weight > 0) {
      // More land toward the walls (headlands and coves along the bay's rim, open water in
      // its heart), but none across its mouth, where it opens into the Mer d'Aurin.
      const land = fbm(x * K.scale + 101, z * K.scale + 211) * .8 + fbm(x * .0011 + 7, z * .0011 + 13) * .2 + smooth(.55, 1.05, e) * smooth(-29000, -36000, x) * .12 - K.land;
      const sheer = noise(x * .0007 + 41, z * .0007 + 43);
      const top = mix(K.cliff[0], K.cliff[1], sheer) + Math.max(land, 0) * K.rise + (fbm(x * .002 + 3, z * .002 + 5) - .5) * 24;
      const bed = mix(K.floor + (fbm(x * .0009 + 17, z * .0009 + 19) - .5) * 20, -6, smooth(-.09, 0, land));
      let isle = mix(bed, top, smooth(-.002, mix(.03, .006, sheer), land));
      // A field's island: its graded box (airports.js gradingBox) and the blend round it
      // in a squarish ring r (8-norm, 1 at the blend's edge), its top falling gently
      // outward to cliffs beyond the blend. Nothing else stands within the blend, and
      // the land round it rises no higher than the field until well beyond it.
      for (let i = 0; i < ISLE_FIELDS.length; i++) {
        const g = ISLE_FIELDS[i], dx = x - g.airport.x, dz = z - g.airport.z;
        const along = Math.abs(dx * g.sin - dz * g.cos - g.along) - g.halfAlong, across = Math.abs(dx * g.cos + dz * g.sin - g.cross) - g.halfCross;
        const ea = Math.max(along, 0) / g.blendAlong, ec = Math.max(across, 0) / g.blendCross;
        const a2 = ea * ea, c2 = ec * ec, r = Math.sqrt(Math.sqrt(Math.sqrt(a2 * a2 * a2 * a2 + c2 * c2 * c2 * c2)));
        if (r > 1.7) continue;
        // The cliff: within 30 m (and a wobble of up to 40) of a ring a tenth of the blend beyond it.
        const pa = Math.max(along - g.blendAlong * 1.1, 0), pc = Math.max(across - g.blendCross * 1.1, 0), p2 = pa * pa, q2 = pc * pc;
        const beyond = Math.sqrt(Math.sqrt(Math.sqrt(p2 * p2 * p2 * p2 + q2 * q2 * q2 * q2))) - noise(x * .0015 + 11, z * .0015 + 17) * 40;
        const own = mix(bed, g.airport.elevation - 1 - 12 * r * r + (fbm(x * .003 + 7, z * .003 + 3) - .5) * 6 * smooth(0, .4, r), smooth(30, 0, beyond));
        isle = mix(own, Math.max(own, mix(Math.min(isle, g.airport.elevation - 1), isle, smooth(1.1, 1.7, r))), smooth(1.1, 1.25, r));
      }
      h = mix(h, isle, weight);
    }
  }
  // Les Mille Lacs: rock knolls and long lakes where the ice scoured the ground.
  if (x > 34000 && z < -38000) {
    const e = Math.sqrt(((x - M.x) / M.rx) ** 2 + ((z - M.z) / M.rz) ** 2) + (noise(x * .0003 + 211, z * .0003 + 223) - .5) * .3;
    const weight = (1 - smooth(.8, 1.05, e)) * (1 - smooth(M.edge - 2500, M.edge + 2500, Math.max(x, -z) + (noise(x * .0005 + 227, z * .0005 + 229) - .5) * 3000));
    if (weight > 0) {
      const u = x * FLOW_C + z * FLOW_S, w = z * FLOW_C - x * FLOW_S;
      const k = fbm(u * M.scale * .45 + 301, w * M.scale + 307) * .75 + fbm(x * .0021 + 311, z * .0021 + 313) * .25 - M.water;
      // Bare knolls of ice-smoothed rock, up to twenty metres, on the higher ground.
      const knolls = (fbm(x * .004 + 317, z * .004 + 331) - .5) * 40 * smooth(0, .06, k);
      h = mix(h, k < 0 ? Math.max(M.floor, 11 + k * M.relief * 1.5) : 11 + k * M.relief + knolls, weight);
    }
  }
  // Vauclair: the glacial trough and the cirques in its walls.
  if (x > TROUGH_BOX[0] && x < TROUGH_BOX[2] && z > TROUGH_BOX[1] && z < TROUGH_BOX[3]) {
    const tx = x + (noise(x * .0004 + 53, z * .0004 + 59) - .5) * 1400, tz = z + (noise(x * .0004 + 67, z * .0004 + 71) - .5) * 1400;
    // Moraine hummocks and outwash on the floor.
    h = troughCut(tx, tz, h, (fbm(x * .0016 + 3, z * .0016 + 9) - .5) * 36);
    for (let i = 0; i < T.cirques.length; i++) {
      const c = T.cirques[i], d = Math.sqrt((tx - c[0]) ** 2 + (tz - c[1]) ** 2);
      if (d < c[2] * 1.6) h = Math.min(h, mix(c[3] + (d / c[2]) ** 2 * 700, h, smooth(c[2] * .9, c[2] * 1.6, d)));
    }
  }
  return h;
}

export function referenceHeight(x, z) {
  // The original central valley, unchanged within 6 km of its lake.
  const curve = valleyCurve(z);
  const dist = Math.abs(x - curve + (noise(x * .00055, z * .00055) - .5) * 230);
  const foot = smooth(1000, 4900, dist);
  const ridges = ridge(x * .00049 + 14, z * .00049 + 8) * .58 + ridge(x * .00118 + 4, z * .00118 + 11) * .28 + ridge(x * .0027, z * .0027) * .14;
  let h = -48 + Math.pow(capDistance(dist) * .008, 2) * .13 + foot * (720 + ridges * 1850);
  h += foot * (noise(x * .0073, z * .0073) - .5) * 165;
  h += foot * (noise(x * .017, z * .017) - .5) * 43;
  h += smooth(-6500, -14500, z) * (700 + ridges * 1800) * (1 - foot * .45);
  h += (fbm(x * .0015, z * .0015) - .45) * (28 + foot * 90);
  // Sharp alpine crests on the high ground, away from the original valley.
  let alpine = smooth(ALPINE.low, ALPINE.high, h) * alpineSpread(x, z, dist);
  if (alpine > 0) alpine *= approachGuard(x, z);
  if (alpine > 0) h += alpineFace(x, z, h, alpine);
  // Val Verdance: a broad meadow floor between the western ranges.
  // (The cheap tests ahead of each region skip work whose weight would be zero;
  // the GLSL twin computes it anyway and gets the same height.)
  const westCurve = z > W.head ? westValleyCurve(z) : Infinity;
  const westOffset = Math.abs(x - westCurve) < W.wall + 360 ? Math.abs(x - westCurve + (noise(x * .0006 + 7, z * .0006 + 3) - .5) * 700) : Infinity;
  const westWeight = westOffset < W.wall ? (1 - smooth(W.floor, W.wall, westOffset)) * smooth(W.head, W.headTop, z) : 0;
  if (westWeight > 0) {
    let floor = mix(W.high, W.low, smooth(W.headTop, -4000, z));
    floor = mix(floor, W.shore, smooth(W.bendFrom + 4000, W.bendTo, z));
    floor += (westOffset / W.floor) ** 2 * 22 + (fbm(x * .0012 + 5, z * .0012 + 9) - .5) * 46;
    h = mix(h, floor, westWeight);
  }
  // Orvane Plateau: rolling tableland and its flat-topped buttes.
  const plateauCore = Math.sqrt(((x - P.x) / P.rx) ** 2 + ((z - P.z) / P.rz) ** 2);
  const plateauWeight = plateauCore < 1.13 ? 1 - smooth(.8, 1.02, plateauCore + (noise(x * .00035 + 2, z * .00035 + 5) - .5) * .2) : 0;
  if (plateauWeight > 0) {
    let top = P.elevation + (fbm(x * .0004 + 3, z * .0004 + 1) - .5) * 240 + (noise(x * .0021, z * .0021) - .5) * 28;
    const butteNoise = .9 + noise(x * .004, z * .004) * .2;
    for (let i = 0; i < P.buttes.length; i++) { const b = P.buttes[i]; top += b[3] * smooth(b[2], b[2] * .78, Math.sqrt((x - b[0]) ** 2 + (z - b[1]) ** 2) * butteNoise); }
    h = mix(h, top, plateauWeight);
  }
  // Passes and gorges between the regions.
  let cx = NaN, cz = NaN, corridorDetail = 0;
  for (let r = 0; r < CARVED.length; r++) {
    const route = CARVED[r], box = route.box;
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
    if (cx !== cx) {
      cx = x + (noise(x * .0011 + 41, z * .0011 + 13) - .5) * 520; cz = z + (noise(x * .0011 + 23, z * .0011 + 37) - .5) * 520;
      corridorDetail = (fbm(x * .0019 + 29, z * .0019 + 7) - .5) * 60;
    }
    h = corridorCut(cx, cz, h, route, corridorDetail);
  }
  // The Divide (the original world's rim) and the new rim at the world's edge.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(D.from, D.to, edge) * D.height * (1 - smooth(D.fadeFrom, D.fadeTo, edge));
  h += smooth(R.from, WORLD.maxX, edge) * R.height;
  // Serein Basin: a broad lake bed, soft foothills and three islands.
  const basinNorth = smooth(B.north, B.northFull, z), basinCore = basinNorth > 0 ? basinDistance(x, z) : Infinity;
  if (basinCore < 2.36) {
    const e = basinCore + (noise(x * .00042 + 3, z * .00042 + 9) - .5) * .22;
    h = mix(h, 60 + Math.max(h - 60, 0) * .42 + Math.min(h - 60, 0), (1 - smooth(1.35, 2.25, e)) * basinNorth);
    if (e < 1.7) {
      let bed = B.floor + smooth(.5, 1.03, e) * 104 + (fbm(x * .0011 + 8, z * .0011 + 2) - .5) * 30 * smooth(.85, 1.15, e);
      const islandNoise = .88 + noise(x * .006, z * .006) * .24;
      for (let i = 0; i < B.islands.length; i++) { const k = B.islands[i]; bed += k[3] * smooth(k[2], k[2] * .15, Math.sqrt((x - k[0]) ** 2 + (z - k[1]) ** 2) * islandNoise); }
      h = mix(h, Math.min(bed, h), (1 - smooth(1.03, 1.7, e)) * basinNorth);
    }
  }
  // The outer regions, and the routes that run on into them through the Divide.
  if (edge > CORE.maxX) h = outerHeight(x, z, h);
  for (let r = 0; r < OUTER_CARVED.length; r++) {
    const route = OUTER_CARVED[r], box = route.box;
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
    if (cx !== cx) {
      cx = x + (noise(x * .0011 + 41, z * .0011 + 13) - .5) * 520; cz = z + (noise(x * .0011 + 23, z * .0011 + 37) - .5) * 520;
      corridorDetail = (fbm(x * .0019 + 29, z * .0019 + 7) - .5) * 60;
    }
    h = corridorCut(cx, cz, h, route, corridorDetail);
  }
  // A lake-side apron, wide enough to make an actual flyable runway.
  const airportDistance = Math.sqrt(((x - airportX) / 410) ** 2 + ((z - airportZ) / 840) ** 2);
  h = mix(h, airportY, 1 - smooth(.79, 1.65, airportDistance));
  // The network's other fields: flat over a rectangle in runway-local
  // coordinates (airports.js gradingBox), easing back to the natural ground.
  for (let i = 0; i < GRADED_AIRPORTS.length; i++) {
    const g = GRADED_AIRPORTS[i], dx = x - g.airport.x, dz = z - g.airport.z;
    if (dx * dx + dz * dz > g.reach * g.reach) continue;
    const ea = Math.max(Math.abs(dx * g.sin - dz * g.cos - g.along) - g.halfAlong, 0) / g.blendAlong;
    const ec = Math.max(Math.abs(dx * g.cos + dz * g.sin - g.cross) - g.halfCross, 0) / g.blendCross;
    h = mix(h, g.airport.elevation, 1 - smooth(0, 1, Math.sqrt(ea * ea + ec * ec)));
  }
  // Last, the Vérane's channel and Lac Vérane (riverKnots is null while the river's own profile is measured).
  if (riverKnots && z > RIVER.from - 200 && z < RIVER.lake.z + RIVER.lake.rz * 1.5 && Math.abs(x - westCurve) < 3500) h = lakeCarve(x, z, riverCarve(x, z, h));
  return h;
}

// The river's surface knots, from the ground along its line before it is cut: each
// a little under the lowest ground within half a knot either side (so the channel is
// cut a few metres into the floor it crosses), easing to the lake's level at the
// mouth, and rounded so the GLSL and C++ twins hold the same numbers.
riverKnots = (() => {
  const knots = [], n = Math.round((RIVER.to - RIVER.from) / RIVER.step);
  for (let i = 0; i <= n; i++) {
    let low = Infinity;
    for (let z = RIVER.from + (i - .5) * RIVER.step; z <= RIVER.from + (i + .5) * RIVER.step; z += 25) low = Math.min(low, referenceHeight(riverX(z), z));
    const lake = smooth(RIVER.mouth - 2500, RIVER.mouth, RIVER.from + i * RIVER.step);
    knots.push(Math.round(mix(low - RIVER.drop, RIVER.level, lake) * 100) / 100);
  }
  return knots;
})();

// The JS implementation remains the fallback and behavioral reference.
export function groundHeight(x, z) {
  const k = numerics();
  return k ? k.terrain_height(x, z) : referenceHeight(x, z);
}
groundHeight[nativeTerrain] = true;
export const surfaceHeight = (x, z) => Math.max(10, groundHeight(x, z));
surfaceHeight[nativeSurface] = true;

/** Sample a regular grid in one native batch, retaining arbitrary height callbacks. */
export function heightGrid(target, x, z, dx, dz, width, height, heightAt = groundHeight, indexX = 0, indexZ = 0, stride = 1) {
  if ((heightAt[nativeTerrain] || heightAt[nativeSurface])
    && sampleNativeGrid(target, x, z, dx, dz, width, height, !!heightAt[nativeSurface], indexX, indexZ, stride)) return target;
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) target[j * width + i] = heightAt(x + (indexX + i * stride) * dx, z + (indexZ + j * stride) * dz);
  return target;
}

// ---- GLSL twin -------------------------------------------------------------
const f = n => { const s = String(n); return /[.e]/.test(s) ? s : `${s}.`; };
const v = n => `(${f(n)})`;

// The Vérane and its lake (riverX, riverSurface, riverCarve, lakeCarve), with the surface's knots written out.
function glslRiver() {
  const [m0, m1, m2] = RIVER.meander, A = RIVER.avoid, k = RIVER.lake;
  const knots = riverKnots.slice(1).map((y, i) => `  y += ${v((y - riverKnots[i]) / RIVER.step)} * clamp(z - ${v(RIVER.from + i * RIVER.step)}, 0., ${v(RIVER.step)});`).join('\n');
  return `float groundRiverX(float z) {
  float wc = ${v(W.x)} + sin(z * ${v(W.f1)} + ${v(W.p1)}) * ${v(W.a1)} + sin(z * ${v(W.f2)}) * ${v(W.a2)} + groundSmooth(${v(W.bendFrom)}, ${v(W.bendTo)}, z) * ${v(W.bend)};
  float meander = ${v(m0[0])} * sin(z * ${v(m0[1])} + ${v(m0[2])}) + ${v(m1[0])} * sin(z * ${v(m1[1])} + ${v(m1[2])}) + ${v(m2[0])} * sin(z * ${v(m2[1])} + ${v(m2[2])});
  return mix(wc - (groundNoise(wc * .0006 + 7., z * .0006 + 3.) - .5) * 700. + meander, ${v(A.x + AVOID_SIDE * A.offset)} + meander * .3, 1. - groundSmooth(${v(A.reach[0])}, ${v(A.reach[1])}, abs(z - ${v(A.z)})));
}
float groundRiverSurface(float z) {
  float y = ${v(riverKnots[0])};
${knots}
  return y;
}
float groundRiver(float x, float z, float h) {
  float halfW = mix(${v(RIVER.half[0])}, ${v(RIVER.half[1])}, groundSmooth(${v(RIVER.from)}, ${v(RIVER.mouth)}, z)) * (.4 + .6 * groundSmooth(${v(RIVER.from)}, ${v(RIVER.from + 800)}, z));
  float d = abs(x - groundRiverX(z)), bank = ${v(RIVER.bank)};
  if (d >= halfW + bank * 6.) return h;
  float surface = groundRiverSurface(z);
  if (d < halfW) return min(h, surface - mix(${v(RIVER.depth[0])}, ${v(RIVER.depth[1])}, groundSmooth(${v(RIVER.from)}, ${v(RIVER.mouth)}, z)) * groundSmooth(${v(RIVER.from - 100)}, ${v(RIVER.from + 500)}, z) * (1. - (d / halfW) * (d / halfW)));
  float raised = max(h, surface + 1.), run = bank + (raised - surface) * 1.5;
  if (d < halfW + run) return mix(surface, raised, groundSmooth(halfW, halfW + run, d));
  return mix(raised, h, groundSmooth(halfW + run, halfW + run + bank, d));
}
float groundRiverLake(float x, float z, float h) {
  float ex = (x - ${v(k.x)}) / ${v(k.rx)}, ez = (z - ${v(k.z)}) / ${v(k.rz)}, e = sqrt(ex * ex + ez * ez) + (groundNoise(x * .0012 + 11., z * .0012 + 3.) - .5) * .25;
  if (e >= 1.25) return h;
  return min(h, mix(${v(k.bed)} + e * e * 10., h, groundSmooth(.55, 1.2, e)));
}`;
}

function glslCorridor(route, i, name = 'groundCorridor') {
  const segments = route.points.slice(0, -1).map(([ax, az, ay], k) => {
    const [bx, bz, by] = route.points[k + 1];
    return `  best = min(best, groundSegment(x, z, h, detail, ${v(ax)}, ${v(az)}, ${v(ay)}, ${v(bx)}, ${v(bz)}, ${v(by)}, ${v(route.width)}));`;
  }).join('\n');
  return `float ${name}${i}(float x, float z, float h, float detail) {\n  float best = h;\n${segments}\n  return best;\n}`;
}

// outerHeight, line for line.
const glslOuter = /* glsl */`
float groundTroughSegment(float x, float z, float h, float detail, float ax, float az, float ay, float aw, float bx, float bz, float by, float bw) {
  float dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0., 1.);
  float d = length(vec2(x - ax - dx * t, z - az - dz * t)), w = mix(aw, bw, t), u = max(d / w - .5, 0.);
  return mix(mix(ay, by, groundSmooth(0., 1., t)) + detail + min(u * u, 1.6) * ${v(T.rise)}, h, groundSmooth(w * 1.2, w * 2.2, d));
}
float groundOutletSegment(float x, float z, float h, float detail, float ax, float az, float ay, float aw, float bx, float bz, float by, float bw) {
  float dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0., 1.);
  float d = length(vec2(x - ax - dx * t, z - az - dz * t)), w = mix(aw, bw, t), u = max(d / w - .5, 0.);
  return mix(mix(ay, by, groundSmooth(0., 1., t)) + detail + min(u * u, 1.6) * ${v(I.outletRise)}, h, groundSmooth(w * 1.2, w * 2.2, d));
}
float groundOutletFill(float x, float z, float detail, float ax, float az, float ay, float aw, float bx, float bz, float by, float bw) {
  float dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0., 1.);
  float d = length(vec2(x - ax - dx * t, z - az - dz * t)), w = mix(aw, bw, t);
  return mix(ay, by, groundSmooth(0., 1., t)) + detail - groundSmooth(${v(I.outletFill[0])}, ${v(I.outletFill[1])}, d / w) * ${v(I.outletDrop)} - groundSmooth(${v(I.outletFill[1])}, 1.2, d / w) * 10000.;
}
float groundOuter(float x, float z, float h) {
  if (z > 56000.) h += groundSmooth(56000., 62000., z) * (1. - groundSmooth(1000., 5500., abs(x - (sin(z * .00028) * 480. + sin(z * .00074) * 170.)))) * 900.;
  if (x > 27000.) {
    float lowEdge = ${v(L.edge)} - groundSmooth(36000., 46000., z) * 9000.;
    float weight = groundSmooth(-2500., 3000., x - lowEdge + (groundNoise(x * .0005 + 61., z * .0005 + 17.) - .5) * 3000.)
      * groundSmooth(${v(L.north - 3000)}, ${v(L.north + 3000)}, z + (groundNoise(x * .0005 + 7., z * .0005 + 83.) - .5) * 4000.)
      * (1. - groundSmooth(60500., 67000., max(x, z) + (groundNoise(x * .0006 + 11., z * .0006 + 61.) - .5) * 3000.));
    if (weight > 0.) {
      float river = ${v(L.river.x)} + sin(z * .00012 + .4) * 3800. + sin(z * .00041 + 1.3) * 1100. + sin(z * .0011) * 260. + groundSmooth(${v(L.river.bendFrom)}, ${v(L.river.bendTo)}, z) * ${v(L.river.bend)};
      float d = abs(x - river + (groundNoise(x * .0008 + 9., z * .0008 + 27.) - .5) * 300.);
      float plain = mix(${v(L.top)}, ${v(L.foot)}, groundSmooth(${v(L.north)}, 48000., z)) + (groundFbm(x * .0011 + 71., z * .0011 + 3.) - .5) * 16.;
${L.terraces.map(([at, rise]) => `      plain += ${v(rise)} * groundSmooth(${v(at - 300)}, ${v(at + 300)}, d);`).join('\n')}
      plain += groundSmooth(9000., 16000., d) * (groundFbm(x * .0007 + 13., z * .0007 + 5.) - .25) * 420.;
      plain = mix(plain, -4., (1. - groundSmooth(${v(L.river.width * .6)}, ${v(L.river.width * 2.2)}, d)) * (1. - groundSmooth(${v(L.river.mouth)}, ${v(L.river.mouth + 4000)}, z)));
${OXBOWS.map(([ox, oz, r, ux, uz]) => `      {
        float ox = x - ${v(ox)}, oz = z - ${v(oz)}, r = length(vec2(ox, oz)) + 1e-3;
        plain = mix(plain, -2., (1. - groundSmooth(60., 150., abs(r - ${v(r)}))) * groundSmooth(.45, .15, (ox * ${v(ux)} + oz * ${v(uz)}) / r));
      }`).join('\n')}
      h = mix(h, plain, weight);
    }
  }
  if (x < -36500.) {
    float zw = z + (groundNoise(x * .0005 + 89., z * .0005 + 5.) - .5) * 5000.;
    float weight = (1. - groundSmooth(${v(H.edge - 4000)}, ${v(H.edge + 2000)}, x + (groundNoise(x * .0005 + 3., z * .0005 + 47.) - .5) * 3000.)) * groundSmooth(-46000., -40000., zw) * (1. - groundSmooth(36000., 42000., zw))
      * groundSmooth(-67500., -62000., x + (groundNoise(x * .0006 + 11., z * .0006 + 61.) - .5) * 3000.);
    if (weight > 0.) {
      float top = ${v(H.elevation)} + (groundFbm(x * .00035 + 31., z * .00035 + 19.) - .5) * 300. + (groundFbm(x * .0012 + 5., z * .0012 + 2.) - .5) * 70.;
      float farm = 1. - groundSmooth(.55, 1., length(vec2((x - ${v(H.farmland.x)}) / ${v(H.farmland.rx)}, (z - ${v(H.farmland.z)}) / ${v(H.farmland.rz)})));
      top = mix(top, ${v(H.farmland.elevation)} + (groundFbm(x * .0007 + 17., z * .0007 + 13.) - .5) * 26., farm);
      float coneNoise = .92 + groundNoise(x * .003 + 7., z * .003 + 7.) * .16;
${H.cones.map(([cx, cz, r, rise, crater]) => `      {
        float d = length(vec2(x - ${v(cx)}, z - ${v(cz)})) * coneNoise;
        top += ${v(rise)} * groundSmooth(${v(r)}, ${v(r * .2)}, d) - ${v(crater)} * groundSmooth(${v(r * .24)}, ${v(r * .05)}, d);
      }`).join('\n')}
      float dc = length(vec2(x - ${v(H.caldera.x)}, z - ${v(H.caldera.z)})) * (.95 + groundNoise(x * .0012 + 19., z * .0012 + 23.) * .1);
${FLOWS.map(([ux, uz, length, width, thick]) => `      {
        float ox = x - ${v(H.caldera.x)}, oz = z - ${v(H.caldera.z)}, along = ox * ${v(ux)} + oz * ${v(uz)}, across = abs(ox * ${v(uz)} - oz * ${v(ux)}) * coneNoise;
        top += ${v(thick)} * groundSmooth(${v(width)}, ${v(width * .6)}, across) * groundSmooth(${v(H.caldera.r * .9)}, ${v(H.caldera.r * 1.3)}, along) * groundSmooth(${v(H.caldera.r + length)}, ${v(H.caldera.r + length - 700)}, along);
      }`).join('\n')}
      if (dc < ${v(H.caldera.r)}) {
        top = mix(${v(H.caldera.bed)}, ${v(H.caldera.rim)}, groundSmooth(${v(H.caldera.r * .72)}, ${v(H.caldera.r)}, dc)) + ${v(H.caldera.island[3])} * groundSmooth(${v(H.caldera.island[2])}, ${v(H.caldera.island[2] * .15)}, length(vec2(x - ${v(H.caldera.island[0])}, z - ${v(H.caldera.island[1])})));
      } else top = mix(top, ${v(H.caldera.rim)}, groundSmooth(${v(H.caldera.r * 2.7)}, ${v(H.caldera.r)}, dc));
      h = mix(h, top, weight);
    }
  }
  if (x < -38000. && z < -40000.) {
    float e = length(vec2((x - ${v(I.x)}) / ${v(I.rx)}, (z - ${v(I.z)}) / ${v(I.rz)})) + (groundNoise(x * .0003 + 401., z * .0003 + 409.) - .5) * .25;
    float weight = (1. - groundSmooth(.78, 1.02, e)) * (1. - groundSmooth(${v(I.edge - 2500)}, ${v(I.edge + 2500)}, max(-x, -z) + (groundNoise(x * .0005 + 419., z * .0005 + 421.) - .5) * 3000.));
    if (weight > 0.) {
      float reach = min(e, 1.);
      float dome = ${v(I.top)} - ${v(I.top - I.rim)} * (reach * reach) + (groundFbm(x * .0005 + 431., z * .0005 + 433.) - .5) * 70. + (groundNoise(x * .004 + 439., z * .004 + 443.) - .5) * 6.;
      float summit = groundSmooth(${v(I.summit[1])}, ${v(I.summit[0])}, length(vec2(x - ${v(I.x)}, z - ${v(I.z)}))) * ${v(I.summit[2])};
      h = mix(h, max(dome, h - ${v(I.bury)} - summit), weight);
${NUNATAKS.map(n => `      {
        float dx = x - ${v(n.x)}, dz = z - ${v(n.z)};
        if (dx * dx + dz * dz <= ${v(n.r * n.r * 2.6)}) {
          float reach = max(max(dx * ${v(n.faces[0][0])} + dz * ${v(n.faces[0][1])}, dx * ${v(n.faces[1][0])} + dz * ${v(n.faces[1][1])}), max(dx * ${v(n.faces[2][0])} + dz * ${v(n.faces[2][1])}, dx * ${v(n.faces[3][0])} + dz * ${v(n.faces[3][1])}));
          reach += (groundNoise(x * .006 + 461., z * .006 + 467.) - .5) * ${v(n.r * .3)};
          h += ${v(n.rise)} * pow(clamp(1. - reach / ${v(n.r)}, 0., 1.), .85) * weight;
        }
      }`).join('\n')}
    }
  }
  if (x > ${v(LAKE_BOX[0])} && x < ${v(LAKE_BOX[2])} && z > ${v(LAKE_BOX[1])} && z < ${v(LAKE_BOX[3])}) {
${I.lakes.map(L => `    {
      float lx = (x - ${v(L.x)}) / ${v(L.rx)}, lz = (z - ${v(L.z)}) / ${v(L.rz)}, e = sqrt(lx * lx + lz * lz);
      if (e < 1.5) {
        float w = e + (groundNoise(x * .004 + 471., z * .004 + 479.) - .5) * .12;
        h = mix(${v(L.level)} - ${v(L.depth)} * (1. - groundSmooth(.2, .8, w)) + 12. * groundSmooth(.8, 1., w), h, groundSmooth(1., 1.5, e));
      }
    }`).join('\n')}
  }
  if (x > ${v(OUTLET_BOX[0])} && x < ${v(OUTLET_BOX[2])} && z > ${v(OUTLET_BOX[1])} && z < ${v(OUTLET_BOX[3])}) {
    float detail = (groundNoise(x * .004 + 451., z * .004 + 457.) - .5) * 8.;
    float best = h, fill = -1e5;
${I.outlets.flatMap(o => o.points.slice(0, -1).map(([ax, az, ay, aw], k) => { const [bx, bz, by, bw] = o.points[k + 1], args = `${v(ax)}, ${v(az)}, ${v(ay)}, ${v(aw)}, ${v(bx)}, ${v(bz)}, ${v(by)}, ${v(bw)}`; return `    best = min(best, groundOutletSegment(x, z, h, detail, ${args}));\n    fill = max(fill, groundOutletFill(x, z, detail, ${args}));`; })).join('\n')}
    h = max(best, fill);
  }
  if (z > ${v(S.north - 700)}) {
    float north = groundSmooth(${v(S.north)}, ${v(S.northFull)}, z + (groundNoise(x * .0007 + 97., z * .0007 + 11.) - .5) * 1400.);
    float e = length(vec2((x - ${v(S.x)}) / ${v(S.rx)}, (z - ${v(S.z)}) / ${v(S.rz)})) + (groundNoise(x * .0004 + 13., z * .0004 + 29.) - .5) * .16;
    float coastWeight = (1. - groundSmooth(1.35, 1.8, e)) * (1. - groundSmooth(.72, .97, abs(x - ${v(S.x)}) / ${v(S.rx)} + (groundNoise(x * .0006 + 31., z * .0006 + 3.) - .5) * .2)) * north;
    if (coastWeight > 0.) h = mix(h, min(12. + max(e - 1., 0.) * 160. + (groundFbm(x * .0009 + 37., z * .0009 + 41.) - .5) * 16., h), coastWeight);
    if (e < 1.25) {
      float bed = ${v(S.floor)} + groundSmooth(.35, 1.06, e) * ${v(16 - S.floor)} + (groundFbm(x * .0011 + 43., z * .0011 + 47.) - .5) * 24. * groundSmooth(.8, 1.1, e);
      float islandNoise = .88 + groundNoise(x * .005 + 3., z * .005 + 1.) * .24, islands = 0.;
${S.islands.map(([ix, iz, r, rise]) => `      islands += ${v(rise)} * groundSmooth(${v(r)}, ${v(r * .15)}, length(vec2(x - ${v(ix)}, z - ${v(iz)})) * islandNoise);`).join('\n')}
      h = mix(h, min(bed, h) + islands, (1. - groundSmooth(1.04, 1.25, e)) * north);
    }
  }
  if (x < -24500. && z > 42000.) {
    float e = length(vec2((x - ${v(K.x)}) / ${v(K.rx)}, (z - ${v(K.z)}) / ${v(K.rz)})) + (groundNoise(x * .0003 + 131., z * .0003 + 137.) - .5) * .3;
    float weight = (1. - groundSmooth(.82, 1.06, e)) * (1. - groundSmooth(${v(K.edge - 2500)}, ${v(K.edge + 2500)}, max(-x, z) + (groundNoise(x * .0005 + 5., z * .0005 + 9.) - .5) * 3000.));
    if (weight > 0.) {
      float land = groundFbm(x * ${v(K.scale)} + 101., z * ${v(K.scale)} + 211.) * .8 + groundFbm(x * .0011 + 7., z * .0011 + 13.) * .2 + groundSmooth(.55, 1.05, e) * groundSmooth(-29000., -36000., x) * .12 - ${v(K.land)};
      float sheer = groundNoise(x * .0007 + 41., z * .0007 + 43.);
      float top = mix(${v(K.cliff[0])}, ${v(K.cliff[1])}, sheer) + max(land, 0.) * ${v(K.rise)} + (groundFbm(x * .002 + 3., z * .002 + 5.) - .5) * 24.;
      float bed = mix(${v(K.floor)} + (groundFbm(x * .0009 + 17., z * .0009 + 19.) - .5) * 20., -6., groundSmooth(-.09, 0., land));
      float isle = mix(bed, top, groundSmooth(-.002, mix(.03, .006, sheer), land));
${ISLE_FIELDS.map(g => `      {
        float dx = x - ${v(g.airport.x)}, dz = z - ${v(g.airport.z)};
        float along = abs(dx * ${v(g.sin)} - dz * ${v(g.cos)} - ${v(g.along)}) - ${v(g.halfAlong)}, across = abs(dx * ${v(g.cos)} + dz * ${v(g.sin)} - ${v(g.cross)}) - ${v(g.halfCross)};
        float ea = max(along, 0.) / ${v(g.blendAlong)}, ec = max(across, 0.) / ${v(g.blendCross)};
        float a2 = ea * ea, c2 = ec * ec, r = sqrt(sqrt(sqrt(a2 * a2 * a2 * a2 + c2 * c2 * c2 * c2)));
        if (r <= 1.7) {
          float pa = max(along - ${v(g.blendAlong * 1.1)}, 0.), pc = max(across - ${v(g.blendCross * 1.1)}, 0.), p2 = pa * pa, q2 = pc * pc;
          float beyond = sqrt(sqrt(sqrt(p2 * p2 * p2 * p2 + q2 * q2 * q2 * q2))) - groundNoise(x * .0015 + 11., z * .0015 + 17.) * 40.;
          float own = mix(bed, ${v(g.airport.elevation - 1)} - 12. * r * r + (groundFbm(x * .003 + 7., z * .003 + 3.) - .5) * 6. * groundSmooth(0., .4, r), groundSmooth(30., 0., beyond));
          isle = mix(own, max(own, mix(min(isle, ${v(g.airport.elevation - 1)}), isle, groundSmooth(1.1, 1.7, r))), groundSmooth(1.1, 1.25, r));
        }
      }`).join('\n')}
      h = mix(h, isle, weight);
    }
  }
  if (x > 34000. && z < -38000.) {
    float e = length(vec2((x - ${v(M.x)}) / ${v(M.rx)}, (z - ${v(M.z)}) / ${v(M.rz)})) + (groundNoise(x * .0003 + 211., z * .0003 + 223.) - .5) * .3;
    float weight = (1. - groundSmooth(.8, 1.05, e)) * (1. - groundSmooth(${v(M.edge - 2500)}, ${v(M.edge + 2500)}, max(x, -z) + (groundNoise(x * .0005 + 227., z * .0005 + 229.) - .5) * 3000.));
    if (weight > 0.) {
      float u = x * ${v(FLOW_C)} + z * ${v(FLOW_S)}, w = z * ${v(FLOW_C)} - x * ${v(FLOW_S)};
      float k = groundFbm(u * ${v(M.scale * .45)} + 301., w * ${v(M.scale)} + 307.) * .75 + groundFbm(x * .0021 + 311., z * .0021 + 313.) * .25 - ${v(M.water)};
      float knolls = (groundFbm(x * .004 + 317., z * .004 + 331.) - .5) * 40. * groundSmooth(0., .06, k);
      h = mix(h, k < 0. ? max(${v(M.floor)}, 11. + k * ${v(M.relief * 1.5)}) : 11. + k * ${v(M.relief)} + knolls, weight);
    }
  }
  if (x > ${v(TROUGH_BOX[0])} && x < ${v(TROUGH_BOX[2])} && z > ${v(TROUGH_BOX[1])} && z < ${v(TROUGH_BOX[3])}) {
    float tx = x + (groundNoise(x * .0004 + 53., z * .0004 + 59.) - .5) * 1400., tz = z + (groundNoise(x * .0004 + 67., z * .0004 + 71.) - .5) * 1400.;
    float best = h, detail = (groundFbm(x * .0016 + 3., z * .0016 + 9.) - .5) * 36.;
${T.points.slice(0, -1).map(([ax, az, ay, aw], k) => { const [bx, bz, by, bw] = T.points[k + 1]; return `    best = min(best, groundTroughSegment(tx, tz, h, detail, ${v(ax)}, ${v(az)}, ${v(ay)}, ${v(aw)}, ${v(bx)}, ${v(bz)}, ${v(by)}, ${v(bw)}));`; }).join('\n')}
    h = best;
${T.cirques.map(([cx, cz, r, floor]) => `    {
      float d = length(vec2(tx - ${v(cx)}, tz - ${v(cz)}));
      if (d < ${v(r * 1.6)}) h = min(h, mix(${v(floor)} + (d / ${v(r)}) * (d / ${v(r)}) * 700., h, groundSmooth(${v(r * .9)}, ${v(r * 1.6)}, d)));
    }`).join('\n')}
  }
  return h;
}
`;

// For the terrain's colour: the Vérane's line and width (riverLineX, riverLineHalf), with
// noise of its own so it stands apart from the height shader. riverBanks() paints the
// gravel at the water's edge and the lusher grass along it.
export const riverBankShader = (() => {
  const [m0, m1, m2] = RIVER.meander, A = RIVER.avoid;
  return /* glsl */`
float riverLineHash(float x, float z) { uint h = uint(int(x)) * 374761393u + uint(int(z)) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h) / 4294967295.; }
float riverLineNoise(float x, float z) { float ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3. - 2. * fx), sz = fz * fz * (3. - 2. * fz); return mix(mix(riverLineHash(ix, iz), riverLineHash(ix + 1., iz), sx), mix(riverLineHash(ix, iz + 1.), riverLineHash(ix + 1., iz + 1.), sx), sz); }
float riverLineX(float z) {
  float wc = ${v(W.x)} + sin(z * ${v(W.f1)} + ${v(W.p1)}) * ${v(W.a1)} + sin(z * ${v(W.f2)}) * ${v(W.a2)} + smoothstep(${v(W.bendFrom)}, ${v(W.bendTo)}, z) * ${v(W.bend)};
  float meander = ${v(m0[0])} * sin(z * ${v(m0[1])} + ${v(m0[2])}) + ${v(m1[0])} * sin(z * ${v(m1[1])} + ${v(m1[2])}) + ${v(m2[0])} * sin(z * ${v(m2[1])} + ${v(m2[2])});
  return mix(wc - (riverLineNoise(wc * .0006 + 7., z * .0006 + 3.) - .5) * 700. + meander, ${v(A.x + AVOID_SIDE * A.offset)} + meander * .3, 1. - smoothstep(${v(A.reach[0])}, ${v(A.reach[1])}, abs(z - ${v(A.z)})));
}
float riverLineHalf(float z) { return mix(${v(RIVER.half[0])}, ${v(RIVER.half[1])}, smoothstep(${v(RIVER.from)}, ${v(RIVER.mouth)}, z)) * (.4 + .6 * smoothstep(${v(RIVER.from)}, ${v(RIVER.from + 800)}, z)); }
vec3 riverBanks(vec3 ground, vec2 p, float height, float grain) {
  // Lac Vérane's beaches: pale sand where its shore shelves into the water, darker where it is wet.
  vec2 lake = (p - vec2(${v(RIVER.lake.x)}, ${v(RIVER.lake.z)})) / vec2(${v(RIVER.lake.rx)}, ${v(RIVER.lake.rz)});
  if (dot(lake, lake) < 2.) {
    float top = ${v(WATER_LEVEL + .7)} + riverLineNoise(p.x * .02, p.y * .02) * .7;
    vec3 sand = mix(vec3(.55, .5, .38), vec3(.66, .6, .46), riverLineNoise(p.x * .3, p.y * .3)) * (.9 + grain * .2);
    sand = mix(sand * .7, sand, smoothstep(${v(WATER_LEVEL + .1)}, ${v(WATER_LEVEL + .6)}, height));
    ground = mix(sand, ground, smoothstep(top - .4, top + .4, height));
  }
  if (p.y < ${v(RIVER.from - 100)} || p.y > ${v(RIVER.to + 100)} || abs(p.x - ${v(W.x + 2000)}) > 9000.) return ground;
  float d = abs(p.x - riverLineX(p.y)), halfW = riverLineHalf(p.y);
  if (d > halfW + 40.) return ground;
  // Shingle and sand at the water's edge, darker where it is wet; then a strip of lusher grass and sedge.
  float shingle = halfW + 3. + riverLineNoise(p.x * .08, p.y * .08) * 4. + grain * 2.;
  vec3 stones = mix(vec3(.36, .34, .29), vec3(.5, .47, .4), grain) * (.85 + riverLineNoise(p.x * .9, p.y * .9) * .3);
  stones = mix(stones * .62, stones, smoothstep(halfW + .5, halfW + 2.5, d));
  vec3 lush = ground * vec3(.78, 1.02, .82);
  ground = mix(ground, lush, 1. - smoothstep(shingle + 4., shingle + 16., d));
  return mix(stones, ground, smoothstep(shingle - 1., shingle + 1., d));
}
`;
})();

// groundHeight, bit for bit, so the lake knows its own depth along every shore.
export const groundShader = /* glsl */`
float groundHash(float x, float z) { uint h = uint(int(x)) * 374761393u + uint(int(z)) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h) / 4294967295.; }
float groundNoise(float x, float z) { float ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3. - 2. * fx), sz = fz * fz * (3. - 2. * fz); return mix(mix(groundHash(ix, iz), groundHash(ix + 1., iz), sx), mix(groundHash(ix, iz + 1.), groundHash(ix + 1., iz + 1.), sx), sz); }
float groundRidge(float x, float z) { return 1. - abs(groundNoise(x, z) * 2. - 1.); }
float groundFbm(float x, float z) { return groundNoise(x, z) * .55 + groundNoise(x * 2.03 + 17., z * 2.03 + 31.) * .27 + groundNoise(x * 4.13 + 51., z * 4.13 + 11.) * .12 + groundNoise(x * 8.17, z * 8.17) * .06; }
float groundSmooth(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
float groundCap(float d) { return d < 6000. ? d : 6000. + 3000. * (1. - exp((6000. - d) / 3000.)); }
float groundSegment(float x, float z, float h, float detail, float ax, float az, float ay, float bx, float bz, float by, float width) {
  float dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0., 1.);
  float d = length(vec2(x - ax - dx * t, z - az - dz * t));
  return mix(mix(ay, by, groundSmooth(0., 1., t)) + detail, h, groundSmooth(width * .5, width * 4., d));
}
${CARVED.map((route, i) => glslCorridor(route, i)).join('\n')}
${OUTER_CARVED.map((route, i) => glslCorridor(route, i, 'groundOuterCorridor')).join('\n')}
${glslOuter}
${glslRiver()}
float groundAlpineBroad(float x, float z) {
  float r1 = groundRidge(x * .00085 + 21., z * .00085 + 37.), r2 = groundRidge(x * .0019 + 5., z * .0019 + 43.);
  return r1 * r1 * .55 + r1 * r2 * r2 * .3;
}
float groundAlpineFace(float x, float z, float h, float alpine) {
  float r1 = groundRidge(x * .00085 + 21., z * .00085 + 37.), r2 = groundRidge(x * .0019 + 5., z * .0019 + 43.), r3 = groundRidge(x * .0041 + 29., z * .0041 + 3.);
  float gx = (groundAlpineBroad(x + ${v(ALPINE.probe)}, z) - groundAlpineBroad(x - ${v(ALPINE.probe)}, z)) / ${v(2 * ALPINE.probe)};
  float gz = (groundAlpineBroad(x, z + ${v(ALPINE.probe)}) - groundAlpineBroad(x, z - ${v(ALPINE.probe)})) / ${v(2 * ALPINE.probe)};
  float g = sqrt(gx * gx + gz * gz) + 1e-9, steep = groundSmooth(${v(ALPINE.steep[0])}, ${v(ALPINE.steep[1])}, g * ${v(ALPINE.relief)}) * alpine;
  float lift = alpine * (r1 * r1 * .55 + r1 * r2 * r2 * .3 + r2 * r3 * r3 * .15 - .3) * ${v(ALPINE.relief)};
  if (steep > 0.) {
    float wander = (groundNoise(x * .0031 + 13., z * .0031 + 19.) - .5) * ${v(ALPINE.couloir * 1.5)}, u = x / ${v(ALPINE.lattice)}, w = z / ${v(ALPINE.lattice)}, i = floor(u), j = floor(w);
    float su = groundSmooth(0., 1., u - i), sv = groundSmooth(0., 1., w - j), groove = 0., total = 0.;
${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => `    {
      float across = ((x - (i + ${a}.) * ${v(ALPINE.lattice)}) * gz - (z - (j + ${b}.) * ${v(ALPINE.lattice)}) * gx) / g + wander + groundHash(i + ${a + 701}., j + ${b + 709}.) * ${v(ALPINE.couloir)};
      float w0 = ${a ? 'su' : '(1. - su)'} * ${b ? 'sv' : '(1. - sv)'}, wk = w0 * w0 * w0 * w0 + 1e-6;
      groove += wk * groundSmooth(.72, .98, 1. - abs(sin(across * ${v(Math.PI / ALPINE.couloir)}))); total += wk;
    }`).join('\n')}
    lift -= groove / total * ${v(ALPINE.depth)} * steep;
    float f = (h + lift) / ${v(ALPINE.band)}, stepped = (floor(f) + groundSmooth(.55, 1., f - floor(f))) * ${v(ALPINE.band)};
    lift += (stepped - h - lift) * ${v(ALPINE.bands)} * steep;
  }
  return lift;
}
float groundHeight(float x, float z) {
  float curve = sin(z * .00028) * 480. + sin(z * .00074) * 170.;
  float dist = abs(x - curve + (groundNoise(x * .00055, z * .00055) - .5) * 230.);
  float foot = groundSmooth(1000., 4900., dist);
  float ridges = groundRidge(x * .00049 + 14., z * .00049 + 8.) * .58 + groundRidge(x * .00118 + 4., z * .00118 + 11.) * .28 + groundRidge(x * .0027, z * .0027) * .14;
  float capped = groundCap(dist) * .008;
  float h = -48. + capped * capped * .13 + foot * (720. + ridges * 1850.);
  h += foot * (groundNoise(x * .0073, z * .0073) - .5) * 165.;
  h += foot * (groundNoise(x * .017, z * .017) - .5) * 43.;
  h += groundSmooth(-6500., -14500., z) * (700. + ridges * 1800.) * (1. - foot * .45);
  h += (groundFbm(x * .0015, z * .0015) - .45) * (28. + foot * 90.);
  float alpine = groundSmooth(${v(ALPINE.low)}, ${v(ALPINE.high)}, h) * max(groundSmooth(${v(CORE.maxX)}, ${v(CORE.maxX + ALPINE.edge)}, max(abs(x), abs(z))), groundSmooth(${v(ALPINE.valley[0])}, ${v(ALPINE.valley[1])}, dist));
  if (alpine > 0.) {
    float guard = 1.;
${GUARDED.map(a => `    {
      float dx = x - ${v(a.x)}, dz = z - ${v(a.z)}, along = max(abs(dx * ${v(a.sin)} - dz * ${v(a.cos)}) - ${v(a.reach)}, 0.), cross = dx * ${v(a.cos)} + dz * ${v(a.sin)};
      guard = min(guard, groundSmooth(${v(ALPINE.guard[0])}, ${v(ALPINE.guard[1])}, sqrt(along * along + cross * cross)));
    }`).join('\n')}
    alpine *= guard;
  }
  if (alpine > 0.) h += groundAlpineFace(x, z, h, alpine);
  float westCurve = ${v(W.x)} + sin(z * ${v(W.f1)} + ${v(W.p1)}) * ${v(W.a1)} + sin(z * ${v(W.f2)}) * ${v(W.a2)} + groundSmooth(${v(W.bendFrom)}, ${v(W.bendTo)}, z) * ${v(W.bend)};
  float westOffset = abs(x - westCurve + (groundNoise(x * .0006 + 7., z * .0006 + 3.) - .5) * 700.);
  float westWeight = (1. - groundSmooth(${v(W.floor)}, ${v(W.wall)}, westOffset)) * groundSmooth(${v(W.head)}, ${v(W.headTop)}, z);
  if (westWeight > 0.) {
    float floorY = mix(${v(W.high)}, ${v(W.low)}, groundSmooth(${v(W.headTop)}, -4000., z));
    floorY = mix(floorY, ${v(W.shore)}, groundSmooth(${v(W.bendFrom + 4000)}, ${v(W.bendTo)}, z));
    float across = westOffset / ${v(W.floor)};
    floorY += across * across * 22. + (groundFbm(x * .0012 + 5., z * .0012 + 9.) - .5) * 46.;
    h = mix(h, floorY, westWeight);
  }
  float plateauEdge = length(vec2((x - ${v(P.x)}) / ${v(P.rx)}, (z - ${v(P.z)}) / ${v(P.rz)})) + (groundNoise(x * .00035 + 2., z * .00035 + 5.) - .5) * .2;
  float plateauWeight = 1. - groundSmooth(.8, 1.02, plateauEdge);
  if (plateauWeight > 0.) {
    float top = ${v(P.elevation)} + (groundFbm(x * .0004 + 3., z * .0004 + 1.) - .5) * 240. + (groundNoise(x * .0021, z * .0021) - .5) * 28.;
    float butteNoise = .9 + groundNoise(x * .004, z * .004) * .2;
${P.buttes.map(([bx, bz, r, rise]) => `    top += ${v(rise)} * groundSmooth(${v(r)}, ${v(r * .78)}, length(vec2(x - ${v(bx)}, z - ${v(bz)})) * butteNoise);`).join('\n')}
    h = mix(h, top, plateauWeight);
  }
  float cx = x + (groundNoise(x * .0011 + 41., z * .0011 + 13.) - .5) * 520., cz = z + (groundNoise(x * .0011 + 23., z * .0011 + 37.) - .5) * 520.;
  float corridorDetail = (groundFbm(x * .0019 + 29., z * .0019 + 7.) - .5) * 60.;
${CARVED.map((_, i) => `  h = groundCorridor${i}(cx, cz, h, corridorDetail);`).join('\n')}
  float edge = max(abs(x), abs(z));
  h += groundSmooth(${v(D.from)}, ${v(D.to)}, edge) * ${v(D.height)} * (1. - groundSmooth(${v(D.fadeFrom)}, ${v(D.fadeTo)}, edge));
  h += groundSmooth(${v(R.from)}, ${v(WORLD.maxX)}, edge) * ${v(R.height)};
  float basinNorth = groundSmooth(${v(B.north)}, ${v(B.northFull)}, z);
  if (basinNorth > 0.) {
    float e = length(vec2((x - ${v(B.x)}) / ${v(B.rx)}, (z - ${v(B.z)}) / ${v(B.rz)})) + (groundNoise(x * .00042 + 3., z * .00042 + 9.) - .5) * .22;
    h = mix(h, 60. + max(h - 60., 0.) * .42 + min(h - 60., 0.), (1. - groundSmooth(1.35, 2.25, e)) * basinNorth);
    float bed = ${v(B.floor)} + groundSmooth(.5, 1.03, e) * 104. + (groundFbm(x * .0011 + 8., z * .0011 + 2.) - .5) * 30. * groundSmooth(.85, 1.15, e);
    float islandNoise = .88 + groundNoise(x * .006, z * .006) * .24;
${B.islands.map(([ix, iz, r, rise]) => `    bed += ${v(rise)} * groundSmooth(${v(r)}, ${v(r * .15)}, length(vec2(x - ${v(ix)}, z - ${v(iz)})) * islandNoise);`).join('\n')}
    h = mix(h, min(bed, h), (1. - groundSmooth(1.03, 1.7, e)) * basinNorth);
  }
  if (edge > ${v(CORE.maxX)}) h = groundOuter(x, z, h);
${OUTER_CARVED.map((_, i) => `  h = groundOuterCorridor${i}(cx, cz, h, corridorDetail);`).join('\n')}
  float airport = length(vec2((x - ${v(airportX)}) / 410., (z - ${v(airportZ)}) / 840.));
  h = mix(h, ${v(airportY)}, 1. - groundSmooth(.79, 1.65, airport));
${GRADED_AIRPORTS.map(g => `  {
    float dx = x - ${v(g.airport.x)}, dz = z - ${v(g.airport.z)};
    float ea = max(abs(dx * ${v(g.sin)} - dz * ${v(g.cos)} - ${v(g.along)}) - ${v(g.halfAlong)}, 0.) / ${v(g.blendAlong)};
    float ec = max(abs(dx * ${v(g.cos)} + dz * ${v(g.sin)} - ${v(g.cross)}) - ${v(g.halfCross)}, 0.) / ${v(g.blendCross)};
    h = mix(h, ${v(g.airport.elevation)}, 1. - groundSmooth(0., 1., sqrt(ea * ea + ec * ec)));
  }`).join('\n')}
  if (z > ${v(RIVER.from - 200)} && z < ${v(RIVER.lake.z + RIVER.lake.rz * 1.5)} && abs(x - westCurve) < 3500.) h = groundRiverLake(x, z, groundRiver(x, z, h));
  return h;
}
`;
