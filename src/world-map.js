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
  pass: 'Mountain pass strip', alpage: 'Alpine pasture strip', farm: 'Farm strip', altiport: 'Altiport' });

/** Pin size class: the big paved airports, the paved fields, and the strips. */
export const pinClass = a => a.runwayLength >= 2500 ? 'major' : a.surface === 'grass' || a.runwayLength < 1000 ? 'strip' : 'field';

/** Every airport as the map shows it, with how it suits the aircraft `aircraftId` (a fleet id). */
export function mapAirports(aircraftId) {
  return AIRPORTS.map(a => {
    const fit = suitability(a, aircraftId);
    return { id: a.id, name: a.name, ident: a.ident, x: a.x, z: a.z, heading: a.heading, runway: a.runway, reciprocal: a.reciprocal,
      runwayLength: a.runwayLength, runwayWidth: a.runwayWidth, surface: a.surface, lit: !!a.lit, elevation: a.elevation,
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
  return { runways, apron: quad(ap.along[0], ap.along[1], ap.cross[0], ap.cross[1]), footprint: f, surface: airport.surface };
}
