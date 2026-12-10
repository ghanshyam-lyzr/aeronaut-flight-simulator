// The world map selector's arithmetic: a painted relief of the whole world (hypsometric tints, hillshade, water by
// depth), the map view (pan, zoom, fit a region), the airports as pins with what the preview card says about them,
// and each field's diagram (runways and apron) in world coordinates. Pure: no DOM, no three.js, so the worker, the
// screen and the tests share it. Metres; +x east, +z south (north is up on the map).
import { WORLD, WATER_LEVEL, REGIONS, region } from './regions.js';
import { AIRPORTS, suitability, footprint } from './airports.js';
import { runwayPoint } from './airfield.js';

// ---- Relief -----------------------------------------------------------------------------------------------------

// Land tints by height above the datum: valley meadows, farm terraces, the olive plateau, tan highlands, brown rock,
// grey rock, then snow. Water by depth below its surface: bright shallows to deep blue.
export const LAND_TINTS = Object.freeze([
  [10, [104, 140, 86]], [250, [126, 152, 92]], [600, [158, 166, 106]], [1000, [184, 170, 122]],
  [1500, [164, 142, 114]], [2100, [150, 136, 122]], [2900, [148, 144, 140]], [3500, [196, 200, 206]], [4100, [238, 241, 245]], [5000, [250, 251, 254]],
]);
export const WATER_TINTS = Object.freeze([[0, [116, 178, 186]], [12, [72, 146, 166]], [60, [40, 104, 138]], [200, [26, 72, 108]]]);
// Light from the north-west, 40° up, as maps are lit. Coarse whole-world reliefs shade true slopes; close-ups steepen
// them (`exaggeration`) so gentle country still reads.
const LIGHT = (() => { const e = 40 * Math.PI / 180, a = 315 * Math.PI / 180; return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]; })();
const EXAGGERATION = 1;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function ramp(stops, v, out) {
  let k = 1;
  while (k < stops.length - 1 && v > stops[k][0]) k++;
  const [v0, c0] = stops[k - 1], [v1, c1] = stops[k], t = clamp((v - v0) / (v1 - v0), 0, 1);
  for (let i = 0; i < 3; i++) out[i] = c0[i] + (c1[i] - c0[i]) * t;
  return out;
}

/** Hillshade for a surface gradient (rise per metre east and south): 0 in full shadow, 1 facing the light. */
export function hillshade(gx, gz, exaggeration = EXAGGERATION) {
  const nx = -gx * exaggeration, ny = 1, nz = -gz * exaggeration, len = Math.hypot(nx, ny, nz);
  return clamp((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len, 0, 1);
}

/** RGB for one relief pixel: ground height (below WATER_LEVEL is water of that depth) and its gradient. */
export function reliefColour(height, gx, gz, out = [0, 0, 0], exaggeration = EXAGGERATION) {
  if (height < WATER_LEVEL) return ramp(WATER_TINTS, WATER_LEVEL - height, out);
  ramp(LAND_TINTS, height, out);
  // Shade around a flat-ground level so plains keep their tint; slopes away from the light fall into cool shadow.
  const flat = hillshade(0, 0), s = hillshade(gx, gz, exaggeration), k = s - flat;
  const light = k > 0 ? 1 + k * .8 : 1 + Math.max(k, -.6) * .9;
  out[0] = clamp(out[0] * light + (k < 0 ? k * 10 : 0), 0, 255);
  out[1] = clamp(out[1] * light + (k < 0 ? k * 6 : 0), 0, 255);
  out[2] = clamp(out[2] * light - (k < 0 ? k * 14 : 0), 0, 255);
  return out;
}

/**
 * Paint a relief image from a grid of ground heights sampled at pixel centres (`cols` × `rows`, `dx`/`dz` metres
 * apart). Water is edged with a light shoreline; `contour` (metres) draws a faint line at every multiple of it, as
 * close-up charts do. Returns RGBA bytes.
 */
export function paintRelief(heights, cols, rows, dx, dz = dx, { exaggeration = EXAGGERATION, contour = 0 } = {}) {
  const data = new Uint8ClampedArray(cols * rows * 4), c = [0, 0, 0];
  const at = (i, j) => heights[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const h = at(i, j), o = (j * cols + i) * 4;
    reliefColour(h, (at(i + 1, j) - at(i - 1, j)) / (2 * dx), (at(i, j + 1) - at(i, j - 1)) / (2 * dz), c, exaggeration);
    if (h < WATER_LEVEL && (at(i + 1, j) >= WATER_LEVEL || at(i - 1, j) >= WATER_LEVEL || at(i, j + 1) >= WATER_LEVEL || at(i, j - 1) >= WATER_LEVEL)) {
      c[0] = c[0] * .45 + 225 * .55; c[1] = c[1] * .45 + 238 * .55; c[2] = c[2] * .45 + 232 * .55; // shoreline
    } else if (contour && h >= WATER_LEVEL && (Math.floor(h / contour) !== Math.floor(at(i + 1, j) / contour) || Math.floor(h / contour) !== Math.floor(at(i, j + 1) / contour))) {
      const major = Math.floor(Math.max(h, at(i + 1, j), at(i, j + 1)) / contour) % 5 === 0, k = major ? .78 : .88;
      c[0] *= k; c[1] *= k; c[2] *= k;
    }
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  return data;
}

/** The sample grid for a relief of `bounds` [x0, z0, x1, z1] at `cols` × `rows` pixels: first sample and spacing. */
export function reliefGrid(bounds, cols, rows) {
  const [x0, z0, x1, z1] = bounds, dx = (x1 - x0) / cols, dz = (z1 - z0) / rows;
  return { x: x0 + dx / 2, z: z0 + dz / 2, dx, dz, cols, rows };
}

export const WORLD_BOUNDS = Object.freeze([WORLD.minX, WORLD.minZ, WORLD.maxX, WORLD.maxZ]);

// ---- View -------------------------------------------------------------------------------------------------------

/** Closest zoom: metres per CSS pixel. */
export const MIN_MPP = 6;

/** World point → canvas pixel for a view { x, z, mpp } on a w × h canvas. */
export const project = (view, w, h, x, z) => [w / 2 + (x - view.x) / view.mpp, h / 2 + (z - view.z) / view.mpp];
/** Canvas pixel → world point. */
export const unproject = (view, w, h, px, py) => [view.x + (px - w / 2) * view.mpp, view.z + (py - h / 2) * view.mpp];

/** The part of the canvas the map may use: `inset` { left, right, top, bottom } is covered by panels. */
const usable = (w, h, inset = {}) => ({ w: Math.max(1, w - (inset.left ?? 0) - (inset.right ?? 0)), h: Math.max(1, h - (inset.top ?? 0) - (inset.bottom ?? 0)),
  ox: ((inset.left ?? 0) - (inset.right ?? 0)) / 2, oy: ((inset.top ?? 0) - (inset.bottom ?? 0)) / 2 });

/** The widest zoom: the whole world fits the usable area. */
export function maxMpp(w, h, inset) { const u = usable(w, h, inset); return Math.max(WORLD.size / u.w, WORLD.size / u.h) * 1.04; }

/** A view showing `bounds` [x0, z0, x1, z1] inside the usable area with `pad` pixels to spare. */
export function fitBounds(bounds, w, h, inset = {}, pad = 40) {
  const [x0, z0, x1, z1] = bounds, u = usable(w, h, inset);
  const mpp = clamp(Math.max((x1 - x0) / Math.max(1, u.w - pad * 2), (z1 - z0) / Math.max(1, u.h - pad * 2)), MIN_MPP, maxMpp(w, h, inset));
  return clampView({ x: (x0 + x1) / 2 - u.ox * mpp, z: (z0 + z1) / 2 - u.oy * mpp, mpp }, w, h, inset);
}

/**
 * Keep the zoom within its limits and the world filling the usable area: when the world is wider (or taller) than
 * the area, no edge of it comes inside; when it is smaller, it sits centred.
 */
export function clampView(view, w, h, inset = {}) {
  const mpp = clamp(view.mpp, MIN_MPP, maxMpp(w, h, inset)), u = usable(w, h, inset);
  const axis = (c, half, min, max) => half * 2 >= max - min ? (min + max) / 2 : clamp(c, min + half, max - half);
  const cx = axis(view.x + u.ox * mpp, u.w / 2 * mpp, WORLD.minX, WORLD.maxX), cz = axis(view.z + u.oy * mpp, u.h / 2 * mpp, WORLD.minZ, WORLD.maxZ);
  return { x: cx - u.ox * mpp, z: cz - u.oy * mpp, mpp };
}

/** Zoom by `factor` (> 1 zooms in) keeping the world point under pixel (px, py) where it is. */
export function zoomAbout(view, w, h, px, py, factor, inset = {}) {
  const [wx, wz] = unproject(view, w, h, px, py), mpp = clamp(view.mpp / factor, MIN_MPP, maxMpp(w, h, inset));
  return clampView({ x: wx - (px - w / 2) * mpp, z: wz - (py - h / 2) * mpp, mpp }, w, h, inset);
}

/** A view part way from `a` to `b` (t 0–1), zooming on a log scale so the motion feels even. */
export function blendView(a, b, t) {
  const e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  return { x: a.x + (b.x - a.x) * e, z: a.z + (b.z - a.z) * e, mpp: Math.exp(Math.log(a.mpp) + (Math.log(b.mpp) - Math.log(a.mpp)) * e) };
}

// ---- Airports and regions ---------------------------------------------------------------------------------------

export const KIND_LABELS = Object.freeze({ valley: 'Valley field', regional: 'Regional airport', grass: 'Grass strip', lakeside: 'Lakeside field',
  mountain: 'Mountain altiport', international: 'International airport', coastal: 'Coastal airport', commercial: 'Commercial airport',
  pass: 'Mountain pass strip', alpage: 'Alpine pasture strip', farm: 'Farm strip', altiport: 'Altiport', island: 'Island airport', islet: 'Island strip', lakeland: 'Lake country strip', glacier: 'Glacier strip' });

/** Pin size class: the big paved airports, the paved fields, and the strips. */
export const pinClass = a => a.runwayLength >= 2500 ? 'major' : a.surface === 'grass' || a.runwayLength < 1000 ? 'strip' : 'field';

/** Every airport as the map shows it, with how it suits the aircraft `aircraftId` (a fleet id). */
export function mapAirports(aircraftId) {
  return AIRPORTS.map(a => {
    const fit = suitability(a, aircraftId);
    return { id: a.id, name: a.name, ident: a.ident, x: a.x, z: a.z, heading: a.heading, runway: a.runway, reciprocal: a.reciprocal,
      runwayLength: a.runwayLength, runwayWidth: a.runwayWidth, surface: a.kind === 'glacier' ? 'snow' : a.surface, lit: !!a.lit, elevation: a.elevation,
      kind: KIND_LABELS[a.kind] ?? 'Airfield', region: a.region, regionName: region(a.region)?.name ?? '',
      summary: a.summary, caution: a.caution, pin: pinClass(a), fit: fit.rating, fitReason: fit.reason, parallel: !!a.parallel };
  });
}

/** The regions a pilot can fly to (not the ranges between them), each with its airports, in a west-to-east order of interest. */
export function mapRegions() {
  return REGIONS.filter(r => r.id !== 'outer-ranges').map(r => ({ id: r.id, name: r.name, kind: r.kind, summary: r.summary, bounds: r.bounds,
    airports: AIRPORTS.filter(a => a.region === r.id).map(a => a.id) })).filter(r => r.airports.length);
}

/** The view bounds for a region: its own box, grown to take in all its airports with room around them. */
export function regionBounds(r) {
  let [x0, z0, x1, z1] = r.bounds;
  for (const id of r.airports) { const a = AIRPORTS.find(f => f.id === id); x0 = Math.min(x0, a.x - 3000); x1 = Math.max(x1, a.x + 3000); z0 = Math.min(z0, a.z - 3000); z1 = Math.max(z1, a.z + 3000); }
  return [Math.max(WORLD.minX, x0), Math.max(WORLD.minZ, z0), Math.min(WORLD.maxX, x1), Math.min(WORLD.maxZ, z1)];
}

/**
 * Bounds of the preview around a field, `aspect` wide per unit tall: its runways and apron, whichever way they point,
 * with room around them for the runway numbers and a few kilometres of country.
 */
export function previewBounds(airport, aspect = 16 / 9) {
  const d = airportDiagram(airport), points = [...d.apron, ...d.runways.flatMap(r => r.polygon)];
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const pad = Math.max(x1 - x0, z1 - z0) * .3 + 700, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  let w = Math.max(x1 - x0 + pad * 2, 5000), h = z1 - z0 + pad * 2;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  return [cx - w / 2, cz - h / 2, cx + w / 2, cz + h / 2];
}

/**
 * A field's diagram in world coordinates: its runways (with designators at their thresholds) and its apron, each a
 * four-corner polygon, for drawing over the relief.
 */
export function airportDiagram(airport) {
  const quad = (a0, a1, c0, c1) => [[a0, c0], [a1, c0], [a1, c1], [a0, c1]].map(([along, cross]) => { const p = runwayPoint(along, cross, airport); return [p.x, p.z]; });
  const half = airport.runwayWidth / 2, L = airport.runwayLength;
  const runways = [{ polygon: quad(0, L, -half, half), ends: [airport.runway, airport.reciprocal],
    // Designators at each threshold, with the unit vector pointing out beyond that end.
    labels: [[0, -1, airport.runway], [L, 1, airport.reciprocal]].map(([along, out, text]) => {
      const p = runwayPoint(along, 0, airport), q = runwayPoint(along + out, 0, airport); return { x: p.x, z: p.z, ux: q.x - p.x, uz: q.z - p.z, text };
    }) }];
  const p = airport.parallel;
  if (p) runways.push({ polygon: quad(p.along[0], p.along[1], p.cross - p.width / 2, p.cross + p.width / 2), ends: [], labels: [] });
  const ap = airport.apron, f = footprint(airport);
  return { runways, apron: quad(ap.along[0], ap.along[1], ap.cross[0], ap.cross[1]), footprint: f, surface: airport.kind === 'glacier' ? 'snow' : airport.surface };
}

// ---- Air starts -------------------------------------------------------------------------------------------------

/** Heights above the ground a pilot can start at, in metres. */
export const AIR_START_HEIGHTS = Object.freeze([
  Object.freeze({ id: 'low', label: 'Low', agl: 300 }), Object.freeze({ id: 'cruise', label: 'Cruise', agl: 900 }), Object.freeze({ id: 'high', label: 'High', agl: 2000 }),
]);

/** Heading (radians clockwise from north) from one point to another. */
export const headingToward = (from, to) => ((Math.atan2(to.x - from.x, -(to.z - from.z)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/**
 * Starting altitude for an air start at (x, z) flying `heading`: `agl` above the ground there, and never less than
 * half of it above the highest ground in the first 3 km ahead, so a start never faces a wall.
 */
export function airStartHeight(heightAt, x, z, heading, agl) {
  let ahead = -Infinity;
  for (let d = 250; d <= 3000; d += 250) ahead = Math.max(ahead, heightAt(x + Math.sin(heading) * d, z - Math.cos(heading) * d));
  return Math.round(Math.max(heightAt(x, z) + agl, ahead + agl / 2));
}

/** The named place nearest (x, z) from a list of { name, x, z }, with its distance and the bearing from it to the point. */
export function nearestPlace(places, x, z) {
  let best = null, d2 = Infinity;
  for (const p of places) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < d2) { d2 = d; best = p; } }
  return best && { place: best, distance: Math.sqrt(d2), bearing: headingToward(best, { x, z }) };
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** "north-east" for a heading in radians. */
export const compassWord = heading => COMPASS[Math.round(((heading % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 4)) % 8];
/** Three-digit magnetic-style heading text: "090". */
export const headingText = heading => String(Math.round(((heading * 180 / Math.PI) % 360 + 360) % 360) || 360).padStart(3, '0');

// ---- Missions layer ---------------------------------------------------------------------------------------------

/**
 * Catalog missions as the map draws them: each route (start, then every positioned objective, a landing at its
 * field) and a badge where the route first leaves its start, so missions from one airport fan out.
 */
export function missionRoutes(missions) {
  return missions.map(m => {
    const s = m.start, start = s.kind === 'air' ? { x: s.x, z: s.z } : AIRPORTS.find(a => a.id === s.airport);
    const points = [[start.x, start.z]];
    for (const o of m.objectives) {
      const p = o.kind === 'land' ? AIRPORTS.find(a => a.id === o.airport) : Number.isFinite(o.x) && Number.isFinite(o.z) ? o : null;
      if (p && (p.x !== points.at(-1)[0] || p.z !== points.at(-1)[1])) points.push([p.x, p.z]);
    }
    const next = points[1] ?? points[0], t = points.length > 1 ? .55 : 0;
    // A route that never leaves its start (a hover, an aerobatic box) keeps its badge on the start.
    const badge = { x: start.x + (next[0] - start.x) * t, z: start.z + (next[1] - start.z) * t };
    return { id: m.id, kind: m.kind, name: m.name, difficulty: m.difficulty, region: m.region, points, badge };
  });
}

// ---- Search -----------------------------------------------------------------------------------------------------

const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/**
 * Airports, regions and places matching `query` (accents and case ignored), best first: names that start with it,
 * then words that do, then anything containing it; airports before regions before places. At most `limit`.
 */
export function searchMap(query, { airports = [], regions = [], places = [] } = {}, limit = 7) {
  const q = fold(query.trim());
  if (!q) return [];
  const score = name => { const n = fold(name); return n.startsWith(q) ? 0 : n.split(/[\s'’-]+/).some(w => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : null; };
  const all = [...airports.map(a => ({ type: 'airport', id: a.id, name: a.name, detail: `${a.ident} · ${a.regionName}`, x: a.x, z: a.z, rank: 0 })),
    ...regions.map(r => ({ type: 'region', id: r.id, name: r.name, detail: `Region · ${r.kind}`, rank: 1 })),
    ...places.map(p => ({ type: 'place', id: p.name, name: p.name, detail: p.kind, x: p.x, z: p.z, rank: 2 }))];
  const airportIdents = new Map(airports.map(a => [fold(a.ident), a.id]));
  return all.map(r => ({ ...r, score: r.type === 'airport' && airportIdents.get(q) === r.id ? -1 : score(r.name) }))
    .filter(r => r.score !== null).sort((a, b) => a.score - b.score || a.rank - b.rank || a.name.localeCompare(b.name)).slice(0, limit);
}

// ---- Weather over the map ---------------------------------------------------------------------------------------

/** How the map shows each weather preset: cloud cover (0–1) and a soft-light colour grade over the land. */
export const CLOUD_TILE = 70400; // metres one cloud texture spans before it repeats: half the world
export const MAP_WEATHER = Object.freeze({
  clear: Object.freeze({ cover: .14, grade: null }),
  golden: Object.freeze({ cover: .26, grade: Object.freeze({ color: 'hsl(28 95% 55%)', alpha: .6 }) }),
  overcast: Object.freeze({ cover: .74, grade: Object.freeze({ color: 'hsl(212 14% 40%)', alpha: .75 }) }),
});

/**
 * A tileable cloud field `size` pixels square: fractal value noise on wrapping lattices, thresholded so that `cover`
 * of it is at least half opaque, with soft edges. Returns alpha bytes (0–255), one per pixel.
 */
export function cloudField(cover, size = 512, seed = 7) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const octaves = [[6, .42], [12, .28], [24, .16], [48, .09], [96, .05]].map(([period, weight]) => ({ period, weight, lattice: Float32Array.from({ length: period * period }, random) }));
  const values = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let v = 0;
    for (const { period, weight, lattice } of octaves) {
      const x = i / size * period, y = j / size * period, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), x1 = (ix + 1) % period, y1 = (iy + 1) % period;
      const a = lattice[iy * period + ix], b = lattice[iy * period + x1], c = lattice[y1 * period + ix], d = lattice[y1 * period + x1];
      v += weight * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy);
    }
    values[j * size + i] = v;
  }
  const sorted = Float32Array.from(values).sort(), at = q => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
  const edge = at(Math.max(0, 1 - cover - .1)), soft = Math.max(.02, at(Math.min(1, 1 - cover + .1)) - edge), alpha = new Uint8ClampedArray(size * size);
  for (let k = 0; k < values.length; k++) { const t = Math.min(1, Math.max(0, (values[k] - edge) / soft)); alpha[k] = Math.round(t * t * (3 - 2 * t) * 255); }
  return alpha;
}

/**
 * Screen points spread so none sits within `gap` pixels of another: points that crowd together are gathered into a
 * cluster and laid out evenly on a ring around their centre (wide enough for the cluster, and at least `hole` pixels
 * out so whatever sits at the centre, an airport pin, stays clear), in their original order.
 */
export function fanOut(points, gap, hole = 0) {
  const clusters = [];
  points.forEach(([x, y], i) => {
    const c = clusters.find(c => Math.hypot(c.x - x, c.y - y) < gap * (1 + c.members.length * .25));
    if (c) { c.members.push(i); c.x += (x - c.x) / c.members.length; c.y += (y - c.y) / c.members.length; } else clusters.push({ x, y, members: [i] });
  });
  const out = points.map(p => [...p]);
  for (const c of clusters) if (c.members.length > 1) {
    const k = c.members.length, radius = Math.max(hole, gap * .75, gap * k / (2 * Math.PI) * 1.05);
    c.members.forEach((i, n) => { const a = -Math.PI / 2 + n * 2 * Math.PI / k; out[i] = [c.x + Math.cos(a) * radius, c.y + Math.sin(a) * radius]; });
  }
  return out;
}

// ---- Mission kinds ----------------------------------------------------------------------------------------------

// Mission kinds on the map: a colour and a one-letter badge each.
export const KIND_STYLE = { cargo: ['hsl(38 92% 62%)', 'C'], tour: ['hsl(178 60% 58%)', 'T'], race: ['hsl(8 88% 66%)', 'R'], landing: ['hsl(77 88% 67%)', 'L'],
  rescue: ['hsl(352 85% 68%)', 'H'], aerobatic: ['hsl(268 75% 76%)', 'A'], lesson: ['hsl(199 70% 70%)', 'S'], ifr: ['hsl(220 70% 74%)', 'I'], emergency: ['hsl(0 78% 64%)', 'E'], charter: ['hsl(30 80% 66%)', 'J'] };
// A kind added to the catalog later still gets a badge: neutral ivory, its first letter.
export const kindStyle = kind => KIND_STYLE[kind] ?? ['hsl(60 9% 90%)', (kind?.[0] ?? '?').toUpperCase()];
