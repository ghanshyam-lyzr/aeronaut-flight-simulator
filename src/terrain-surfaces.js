import * as THREE from 'three';

/**
 * Real terrain surfaces. Six ground materials — grass, dry grass, rock, scree, snow and sand — are synthesised once
 * as tileable textures: an albedo layer and a normal-and-height layer each, packed into two texture arrays. The
 * terrain shader (src/world.js) samples them instead of flat colours: at two scales to hide tiling, with rock
 * projected from three sides so cliffs read as rock faces, and with their normal maps lighting every pebble, crack and
 * grass clump. Balanced and High quality only; Performance keeps the flat procedural shading.
 *
 * Everything is generated from seeded, periodic noise, so the textures need no assets and tile seamlessly.
 */

/**
 * How the mountains are built up from the surfaces (metres): gully spacing across the slope and length down it, the
 * height between rock bands, and the band of altitude where open slopes turn from alpine meadow to rock and scree.
 */
export const MOUNTAIN = Object.freeze({ gullySpacing: 60, gullyLength: 420, bandSpacing: 130, alpineFrom: 1100, alpineTo: 1650 });

export const SURFACES = Object.freeze(['grass', 'dry', 'rock', 'scree', 'snow', 'sand']);
export const SURFACE_SIZE = 512;
/**
 * The coarser scales, as multiples of a surface's tile, and the view distances (m) over which the fine scale fades
 * out and the far one fades in.
 */
export const SURFACE_SCALES = Object.freeze({ mid: 9, far: 60, nearFade: Object.freeze([40, 300]), farFade: Object.freeze([900, 5000]) });
/** Metres one texture tile covers on the ground, per surface (the fine scale). */
export const SURFACE_TILE = Object.freeze({ grass: 7, dry: 7, rock: 22, scree: 9, snow: 11, sand: 6 });

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function random(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Periodic value noise on a `period`×`period` lattice: tiles exactly over the texture. */
function lattice(period, seed) {
  const rand = random(seed), values = new Float32Array(period * period);
  for (let i = 0; i < values.length; i++) values[i] = rand();
  return (u, v) => {
    const x = u * period, y = v * period, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const x0 = ((ix % period) + period) % period, y0 = ((iy % period) + period) % period, x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    return lerp(lerp(values[y0 * period + x0], values[y0 * period + x1], fx), lerp(values[y1 * period + x0], values[y1 * period + x1], fx), fy);
  };
}

/** Fractal sum of periodic noise from `period` up, `octaves` deep: 0–1, tileable. */
function fbm(period, octaves, seed, gain = .5) {
  const layers = Array.from({ length: octaves }, (_, i) => lattice(period << i, seed + i * 7919));
  let norm = 0; for (let i = 0, a = 1; i < octaves; i++, a *= gain) norm += a;
  return (u, v) => { let sum = 0, a = 1; for (const n of layers) { sum += n(u, v) * a; a *= gain; } return sum / norm; };
}

/** Periodic jittered-cell (Worley) noise: distance to the nearest and second-nearest point and the nearest cell's id. */
function cells(period, seed) {
  const rand = random(seed), px = new Float32Array(period * period), py = new Float32Array(period * period), id = new Float32Array(period * period);
  for (let i = 0; i < px.length; i++) { px[i] = rand(); py[i] = rand(); id[i] = rand(); }
  return (u, v) => {
    const x = u * period, y = v * period, ix = Math.floor(x), iy = Math.floor(y);
    let f1 = 9, f2 = 9, nearest = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, k = (((cy % period) + period) % period) * period + (((cx % period) + period) % period);
      const d = Math.hypot(cx + px[k] - x, cy + py[k] - y);
      if (d < f1) { f2 = f1; f1 = d; nearest = id[k]; } else if (d < f2) f2 = d;
    }
    return { f1, f2, id: nearest };
  };
}

/**
 * The recipe for each surface: at texture coordinates (u, v), 0–1, its colour (linear RGB) and height (0–1).
 * `h` is reused per pixel to avoid allocation.
 */
function recipes(seed) {
  const grassFine = fbm(64, 3, seed + 1), grassClump = fbm(8, 3, seed + 2), grassBlade = lattice(256, seed + 3);
  const dryFine = fbm(64, 3, seed + 11), dryPatch = fbm(8, 3, seed + 12), dryBlade = lattice(256, seed + 13);
  const rockLarge = fbm(4, 5, seed + 21), rockCrack = fbm(8, 4, seed + 22), rockLichen = fbm(8, 3, seed + 23), rockFine = fbm(64, 2, seed + 24);
  const pebbles = cells(28, seed + 31), pebbleFine = fbm(64, 2, seed + 32), screeDust = fbm(8, 2, seed + 33);
  const snowDrift = fbm(4, 3, seed + 41), snowFine = fbm(128, 2, seed + 42);
  const sandRipple = fbm(4, 3, seed + 51), sandFine = lattice(256, seed + 52), sandPatch = fbm(8, 2, seed + 53);
  return {
    grass(u, v, out) {
      const clump = grassClump(u, v), fine = grassFine(u, v), blade = grassBlade(u, v);
      const h = clamp01(clump * .45 + fine * .35 + blade * .3);
      // Deep olive in the hollows, sunlit yellow-green on the tufts, with sparse dark clover.
      const light = clamp01(h * 1.15 - .1), clover = smooth(clamp01((.36 - clump) * 6));
      out[0] = lerp(.055, .19, light) * (1 - clover * .35); out[1] = lerp(.10, .27, light) * (1 - clover * .2); out[2] = lerp(.03, .07, light);
      return h;
    },
    dry(u, v, out) {
      const patch = dryPatch(u, v), fine = dryFine(u, v), blade = dryBlade(u, v);
      const h = clamp01(patch * .35 + fine * .35 + blade * .35);
      const light = clamp01(h * 1.2 - .12), bare = smooth(clamp01((.4 - patch) * 5));
      out[0] = lerp(lerp(.16, .36, light), .2, bare * .5); out[1] = lerp(lerp(.14, .29, light), .15, bare * .5); out[2] = lerp(lerp(.05, .12, light), .08, bare * .5);
      return h;
    },
    rock(u, v, out) {
      const large = rockLarge(u, v), crackN = rockCrack(u, v), fine = rockFine(u, v);
      const ridge = 1 - Math.abs(crackN * 2 - 1);                 // sharp creases where the noise crosses its middle
      const crack = smooth(clamp01((ridge - .82) * 7));
      const strata = (Math.sin((v + large * .6) * Math.PI * 2 * 5) * .5 + .5) * (.4 + large * .6);
      const h = clamp01(large * .6 + fine * .2 + strata * .08 - crack * .35 + .1);
      const lichen = smooth(clamp01((rockLichen(u, v) - .62) * 5)) * (1 - crack);
      const tone = .7 + large * .45 + fine * .15 - crack * .45;
      out[0] = .2 * tone; out[1] = .2 * tone; out[2] = .19 * tone;
      // Warm iron staining in the banding, grey-green lichen on the faces.
      out[0] += strata * .025; out[1] += strata * .012;
      out[0] = lerp(out[0], .17, lichen * .45); out[1] = lerp(out[1], .19, lichen * .45); out[2] = lerp(out[2], .12, lichen * .45);
      return h;
    },
    scree(u, v, out) {
      const c = pebbles(u, v), edge = clamp01((c.f2 - c.f1) * 4), fine = pebbleFine(u, v), dust = screeDust(u, v);
      const stone = smooth(clamp01(edge * 1.6)), h = clamp01(stone * (.55 + c.id * .3) + fine * .15);
      const grey = .12 + c.id * .17 + fine * .05, warm = c.id > .7 ? .025 : 0;
      // Pebbles of mixed greys with the odd brown one; fine grit and dust between them.
      const gap = 1 - stone, grit = .1 + dust * .06;
      out[0] = lerp(grey + warm, grit + .02, gap); out[1] = lerp(grey + warm * .4, grit, gap); out[2] = lerp(grey * .96, grit * .85, gap);
      return h;
    },
    snow(u, v, out) {
      const drift = snowDrift(u, v), fine = snowFine(u, v);
      const ripple = Math.sin((u * 3 + drift * 1.3) * Math.PI * 2 * 6) * .5 + .5;
      const h = clamp01(drift * .6 + ripple * .25 + fine * .15);
      const shade = .86 + h * .14;
      out[0] = .8 * shade; out[1] = .84 * shade; out[2] = .9 * shade;
      return h;
    },
    sand(u, v, out) {
      const ripple = Math.sin((v * 2 + sandRipple(u, v) * .9) * Math.PI * 2 * 14) * .5 + .5, fine = sandFine(u, v), patch = sandPatch(u, v);
      const h = clamp01(ripple * .45 + fine * .3 + patch * .25);
      const tone = .85 + fine * .2 + patch * .1, wet = smooth(clamp01((.38 - patch) * 4));
      out[0] = .4 * tone * (1 - wet * .3); out[1] = .34 * tone * (1 - wet * .28); out[2] = .23 * tone * (1 - wet * .2);
      return h;
    },
  };
}

/** How strongly each surface's height bends its normal (relief). */
const RELIEF = Object.freeze({ grass: 2.2, dry: 2, rock: 5.5, scree: 4.5, snow: 1.2, sand: 1.6 });

const toSrgb = c => { const x = clamp01(c); return Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)); };

/**
 * Synthesises the surface textures: `{ albedo, normal, mean }` where albedo and normal are DataArrayTextures with one
 * layer per SURFACES entry (albedo sRGB; normal tangent-space xyz in rgb and height in alpha), and `mean` the linear
 * mean colour of each albedo layer. Deterministic for the same size and seed.
 */
export function synthesiseSurfaces(size = SURFACE_SIZE, seed = 4711) {
  return surfaceTextures(synthesiseSurfaceData(size, seed));
}

/** The textures' pixels as plain arrays, `{ albedo, normal, mean, size }`: no three.js, so a worker can make them (surface-worker.js). */
export function synthesiseSurfaceData(size = SURFACE_SIZE, seed = 4711) {
  const layerBytes = size * size * 4, albedo = new Uint8Array(layerBytes * SURFACES.length), normal = new Uint8Array(layerBytes * SURFACES.length);
  const make = recipes(seed), rgb = new Float32Array(3), heights = new Float32Array(size * size), mean = {};
  SURFACES.forEach((name, layer) => {
    const recipe = make[name], base = layer * layerBytes;
    let r = 0, g = 0, b = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, h = recipe((x + .5) / size, (y + .5) / size, rgb);
      heights[i] = h; r += rgb[0]; g += rgb[1]; b += rgb[2];
      albedo[base + i * 4] = toSrgb(rgb[0]); albedo[base + i * 4 + 1] = toSrgb(rgb[1]); albedo[base + i * 4 + 2] = toSrgb(rgb[2]); albedo[base + i * 4 + 3] = 255;
    }
    const n = size * size; mean[name] = [r / n, g / n, b / n];
    const relief = RELIEF[name];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const at = (xx, yy) => heights[((yy + size) % size) * size + ((xx + size) % size)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * relief, dy = (at(x, y + 1) - at(x, y - 1)) * relief;
      const len = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      normal[base + i] = Math.round((-dx / len * .5 + .5) * 255); normal[base + i + 1] = Math.round((-dy / len * .5 + .5) * 255);
      normal[base + i + 2] = Math.round((1 / len * .5 + .5) * 255); normal[base + i + 3] = Math.round(heights[y * size + x] * 255);
    }
  });
  return { albedo, normal, mean, size };
}

/** The two texture arrays from synthesiseSurfaceData's pixels. */
export function surfaceTextures({ albedo, normal, mean, size }) {
  const texture = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, size, size, SURFACES.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  };
  return { albedo: texture(albedo, true), normal: texture(normal, false), mean, size };
}

const vec3 = c => `vec3(${c.map(v => Math.max(v, 1e-3).toFixed(4)).join(', ')})`;
const layer = name => `${SURFACES.indexOf(name)}.`;

/** GLSL helpers for the terrain shader; `mean` from synthesiseSurfaces normalises the grass layers' detail. */
export function surfaceShader(mean) {
  const inverse = name => `(1. / ${vec3(mean[name])})`;
  return /* glsl */`
#ifdef TERRAIN_TEXTURES
uniform highp sampler2DArray terrainAlbedo;
uniform highp sampler2DArray terrainNormal;
// Three scales chosen by distance: the fine tile near the ground, ${SURFACE_SCALES.mid}× for the middle distance and
// ${SURFACE_SCALES.far}× far out, each rotated and offset from the last, so the ground shows its grain close up, its
// patches and banding from cruise height, and no repeat anywhere.
// The view distance of the fragment being shaded, set by the terrain shader before any surface is sampled.
float surfaceDistance = 0.;
float surfaceNear() { return 1. - smoothstep(${SURFACE_SCALES.nearFade[0]}., ${SURFACE_SCALES.nearFade[1]}., surfaceDistance); }
float surfaceFar() { return smoothstep(${SURFACE_SCALES.farFade[0]}., ${SURFACE_SCALES.farFade[1]}., surfaceDistance); }
vec4 surfaceTap(highp sampler2DArray map, float layer, vec2 p, float tile) {
  float near = surfaceNear(), far = surfaceFar();
  vec4 c = texture(map, vec3(mat2(.8, -.6, .6, .8) * p / (tile * ${SURFACE_SCALES.mid}.) + .37, layer));
  if (near > 0.) c = mix(c, mix(texture(map, vec3(p / tile, layer)), c, .3), near);
  if (far > 0.) c = mix(c, texture(map, vec3(mat2(.6, .8, -.8, .6) * p / (tile * ${SURFACE_SCALES.far}.) + .71, layer)), far * .75);
  return c;
}
vec3 surfaceAlbedo(float layer, vec2 p, float tile) { return surfaceTap(terrainAlbedo, layer, p, tile).rgb; }
vec3 surfaceNormal(float layer, vec2 p, float tile) { return surfaceTap(terrainNormal, layer, p, tile).xyz * 2. - 1.; }
// Rock projected from the three axes, blended by the surface normal: faces read as rock from any side.
vec3 rockAlbedo(vec3 p, vec3 w) {
  float t = ${SURFACE_TILE.rock}.;
  return surfaceTap(terrainAlbedo, ${layer('rock')}, p.zy, t).rgb * w.x + surfaceTap(terrainAlbedo, ${layer('rock')}, p.xz, t).rgb * w.y
    + surfaceTap(terrainAlbedo, ${layer('rock')}, p.xy, t).rgb * w.z;
}
// World-space normal offsets: each projection's tangent-space normal turned onto its axis.
vec3 rockBend(vec3 p, vec3 w) {
  float t = ${SURFACE_TILE.rock}.;
  vec3 nx = surfaceTap(terrainNormal, ${layer('rock')}, p.zy, t).xyz * 2. - 1.;
  vec3 ny = surfaceTap(terrainNormal, ${layer('rock')}, p.xz, t).xyz * 2. - 1.;
  vec3 nz = surfaceTap(terrainNormal, ${layer('rock')}, p.xy, t).xyz * 2. - 1.;
  return vec3(0., nx.y, nx.x) * w.x + vec3(ny.x, 0., ny.y) * w.y + vec3(nz.x, nz.y, 0.) * w.z;
}
vec3 flatBend(vec3 n) { return vec3(n.x, 0., n.y); }
// The rock's own relief (0–1), to let rock break through grass where its texture stands proud.
float rockRelief(vec2 p) { return surfaceTap(terrainNormal, ${layer('rock')}, p, ${SURFACE_TILE.rock}.).a; }
// Alpine structure, in world metres. A hash that stays exact at large coordinates (sin-based hashes break up into
// blocks there), and value noise on it.
float stableHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float stableNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(stableHash(i), stableHash(i + vec2(1, 0)), f.x), mix(stableHash(i + vec2(0, 1)), stableHash(i + 1.), f.x), f.y);
}
// Gullies: a network of narrow creases (ridged, domain-warped noise) cut into the steeper slopes, tens of metres apart.
float alpineGully(vec2 p, float slope) {
  vec2 q = p / ${MOUNTAIN.gullySpacing}.;
  q += vec2(stableNoise(q * .23 + 7.), stableNoise(q * .23 + 19.)) * 2.4;
  float g = 1. - abs(stableNoise(q) * 2. - 1.), h = 1. - abs(stableNoise(q * 2.1 + 5.) * 2. - 1.);
  return smoothstep(.62, .97, max(g, h * .8)) * smoothstep(.12, .35, slope);
}
// Bands: soft ledges of rock at irregular heights across the slopes.
float alpineBand(vec3 p, float slope) {
  float f = fract(p.y / ${MOUNTAIN.bandSpacing}. + stableNoise(p.xz / 480.) * .9);
  // Broken into lengths, not continuous terraces.
  float run = smoothstep(.45, .7, stableNoise(p.xz / 260. + 3.));
  return smoothstep(.35, .58, f) * (1. - smoothstep(.72, .95, f)) * smoothstep(.12, .3, slope) * run;
}
const vec3 GRASS_DETAIL = ${inverse('grass')};
const vec3 DRY_DETAIL = ${inverse('dry')};
const float ROCK_LAYER = ${layer('rock')}, GRASS_LAYER = ${layer('grass')}, DRY_LAYER = ${layer('dry')}, SCREE_LAYER = ${layer('scree')}, SNOW_LAYER = ${layer('snow')}, SAND_LAYER = ${layer('sand')};
#endif
`;
}
