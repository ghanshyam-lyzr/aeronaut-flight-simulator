// Les Mille Lacs as a boreal lake district. Where the ice scoured the ground there
// are no fields and no sandy shores: a closed forest of spruce and pine runs down to
// the water, and the bedrock shows through it, grey-pink granite smoothed by the ice,
// as a bare lip round every lake and as domes on the knolls. The terrain shader paints
// it (the forest floor through canopy.js); the forest's 3D trees follow the same
// tests (world.js), and farmland.js leaves the district unfarmed.
import { noise } from './terrain.js';
import { SHAPES, WATER_LEVEL } from './regions.js';

const M = SHAPES.lakes;
/**
 * The district (an ellipse a little inside the terrain's, full within `inner` and gone at `outer`), how
 * fully its land is wooded (the forest noise band, beside the regions' [.55, .63]), the lowest wooded
 * ground, and the granite: a lip `rim` metres above the water round every shore and bare domes where the
 * outcrop noise passes `knoll`.
 */
export const BOREAL = Object.freeze({
  inner: .78, outer: 1, forest: Object.freeze([.22, .34]), floor: WATER_LEVEL + 3,
  rim: Object.freeze([WATER_LEVEL + 2, WATER_LEVEL + 6.5]), knoll: Object.freeze([.64, .72]),
  // Granite's tint over the usual rock, a cool pale grey; the open ground between the woods is heath and bog.
  granite: Object.freeze([1.02, 1.04, 1.1]), heath: Object.freeze([.15, .155, .085]),
  // Of the trees, the share of birch among the spruce and pine.
  birch: .08,
});

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How far (x, z) lies within the boreal district: 1 inside, 0 outside. */
export function borealAt(x, z) {
  const e = Math.sqrt(((x - M.x) / M.rx) ** 2 + ((z - M.z) / M.rz) ** 2);
  return 1 - smooth(BOREAL.inner, BOREAL.outer, e);
}

/** How bare the granite is at (x, z) on ground of this height: 0 to 1, and 0 outside the district. */
export function graniteAt(x, z, height) {
  const w = borealAt(x, z);
  if (w <= 0) return 0;
  const rim = 1 - smooth(BOREAL.rim[0], BOREAL.rim[1], height + (noise(x * .021 + 7, z * .021 + 3) - .5) * 5);
  const knoll = smooth(BOREAL.knoll[0], BOREAL.knoll[1], noise(x * .0031 + 5, z * .0031 + 9) * .8 + noise(x * .017 + 1, z * .017 + 2) * .2) * smooth(WATER_LEVEL + 4, WATER_LEVEL + 20, height);
  return Math.max(rim, knoll) * w;
}

/** True for a tree of the district that is a birch, not a spruce or pine (the same each time). */
export const borealBirch = (x, z) => noise(x * .37 + 11, z * .37 + 13) < BOREAL.birch * 1.6 && noise(x * .003 + 2, z * .003 + 8) > .45;

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The district's mask in GLSL: no dependencies, so it comes before farmland.js's shader, which uses it.
export const borealMaskShader = /* glsl */`
float borealAt(vec2 p) {
  vec2 d = (p - vec2(${g(M.x)}, ${g(M.z)})) / vec2(${g(M.rx)}, ${g(M.rz)});
  return 1. - smoothstep(${g(BOREAL.inner)}, ${g(BOREAL.outer)}, length(d));
}
`;

// graniteAt's twin; it needs farmNoise (terrain.js's noise, bit for bit), so it follows farmland.js's shader.
export const graniteShader = /* glsl */`
float borealGranite(vec2 p, float height) {
  float w = borealAt(p);
  if (w <= 0.) return 0.;
  float rim = 1. - smoothstep(${g(BOREAL.rim[0])}, ${g(BOREAL.rim[1])}, height + (farmNoise(p * .021 + vec2(7., 3.)) - .5) * 5.);
  float knoll = smoothstep(${g(BOREAL.knoll[0])}, ${g(BOREAL.knoll[1])}, farmNoise(p * .0031 + vec2(5., 9.)) * .8 + farmNoise(p * .017 + vec2(1., 2.)) * .2) * smoothstep(${g(WATER_LEVEL + 4)}, ${g(WATER_LEVEL + 20)}, height);
  return max(rim, knoll) * w;
}
`;
