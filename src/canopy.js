// Woodland floor: where the forest stands grow, the terrain shader paints the
// ground dark and dappled like a closed canopy seen from above, so a stand
// reads as woods rather than trees dotted over meadow. The 3D trees stand on
// it as the tallest crowns. It costs no geometry and no draw calls.
//
// The stands follow the same noise as the forest (see buildForest): its two
// broad octaves, the valley's own in the core box and the regions' elsewhere.
import { noise } from './terrain.js';
import { BOREAL, borealAt, graniteAt } from './boreal.js';

export const CANOPY = Object.freeze({
  core: [.5, .6],         // the valley's forest noise: no canopy below, full above
  regions: [.55, .63],    // the regions' forest noise
  altitude: [30, 1180, 1460],  // above the beaches; thinning out to the tree line
  slope: [.45, .7],       // 1 - normal.y: cliffs stay rock
  box: [9800, 13100],     // the valley's forest box (half-width, half-depth)
  edge: [.0062, .019, .24, .1],   // the outline's detail: two noise frequencies (per metre) and their weights
  stand: .0075,           // the frequency (per metre) of the stands of one kind of tree
});

/** The stand at (x, z): 0 to 1, low for light birch and young growth, high for dark spruce and fir (canopy() paints the same). */
export const standAt = (x, z) => noise(x * CANOPY.stand + 13, z * CANOPY.stand + 57);

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const broad = (x, z) => (noise(x, z) * .55 + noise(x * 2.03 + 17, z * 2.03 + 31) * .27) / .82;
/**
 * The woods' outline at the scales the eye reads from the air: bays and spurs some 160 m across and clearings and
 * outliers some 50 m across, added to the forest noise, so an edge is ragged, not a smooth lobe a kilometre round.
 */
export const edgeDetail = (x, z) => (noise(x * CANOPY.edge[0] + 51, z * CANOPY.edge[0] + 23) - .5) * CANOPY.edge[2] + (noise(x * CANOPY.edge[1] + 7, z * CANOPY.edge[1] + 91) - .5) * CANOPY.edge[3];

/** How fully the ground at (x, z), of this height and slope (1 - normal.y), is under canopy: 0 to 1. */
export function canopyAt(x, z, height, slope = 0) {
  const core = Math.abs(x) < CANOPY.box[0] && Math.abs(z) < CANOPY.box[1];
  const n = (core ? broad(x * .001, z * .001) : broad(x * .0011 + 3, z * .0011 + 7)) + edgeDetail(x, z), [lo, hi] = core ? CANOPY.core : CANOPY.regions;
  const [beach, thin, line] = CANOPY.altitude;
  const cover = smooth(lo, hi, n) * smooth(beach, beach + 12, height) * (1 - smooth(thin, line, height)) * (1 - smooth(CANOPY.slope[0], CANOPY.slope[1], slope));
  // The Mille Lacs (boreal.js): closed forest down to the water, but for its bare granite.
  const w = core ? 0 : borealAt(x, z);
  if (w <= 0) return cover;
  const boreal = smooth(BOREAL.forest[0], BOREAL.forest[1], n) * smooth(BOREAL.floor, BOREAL.floor + 4, height) * (1 - smooth(CANOPY.slope[0], CANOPY.slope[1], slope)) * (1 - graniteAt(x, z, height));
  return cover + (boreal - cover) * w;
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The GLSL twin; it needs farmNoise from farmland.js's shader and boreal.js's shaders, spliced in before it.
// canopy() paints the woodland floor over the ground colour it is given.
export const canopyShader = /* glsl */`
float canopyBroad(vec2 p) { return (farmNoise(p) * .55 + farmNoise(p * 2.03 + vec2(17., 31.)) * .27) / .82; }
float canopyCover(vec2 p, float height, float slope) {
  bool core = abs(p.x) < ${g(CANOPY.box[0])} && abs(p.y) < ${g(CANOPY.box[1])};
  // One noise call on whichever coordinates apply: shader compilers may run both sides of a ternary of calls.
  float n = canopyBroad(core ? p * .001 : p * .0011 + vec2(3., 7.))
    + (farmNoise(p * ${g(CANOPY.edge[0])} + vec2(51., 23.)) - .5) * ${g(CANOPY.edge[2])} + (farmNoise(p * ${g(CANOPY.edge[1])} + vec2(7., 91.)) - .5) * ${g(CANOPY.edge[3])};
  vec2 band = core ? vec2(${g(CANOPY.core[0])}, ${g(CANOPY.core[1])}) : vec2(${g(CANOPY.regions[0])}, ${g(CANOPY.regions[1])});
  float cover = smoothstep(band.x, band.y, n) * smoothstep(${g(CANOPY.altitude[0])}, ${g(CANOPY.altitude[0] + 12)}, height)
    * (1. - smoothstep(${g(CANOPY.altitude[1])}, ${g(CANOPY.altitude[2])}, height)) * (1. - smoothstep(${g(CANOPY.slope[0])}, ${g(CANOPY.slope[1])}, slope));
  // The Mille Lacs (boreal.js): closed forest down to the water, but for its bare granite.
  float w = core ? 0. : borealAt(p);
  if (w <= 0.) return cover;
  float boreal = smoothstep(${g(BOREAL.forest[0])}, ${g(BOREAL.forest[1])}, n) * smoothstep(${g(BOREAL.floor)}, ${g(BOREAL.floor + 4)}, height)
    * (1. - smoothstep(${g(CANOPY.slope[0])}, ${g(CANOPY.slope[1])}, slope)) * (1. - borealGranite(p, height));
  return mix(cover, boreal, w);
}
// cover is canopyCover(p, height, slope), worked out once per pixel for the vineyards too.
vec3 canopy(vec3 ground, vec2 p, float height, float slope, float grain, float broad, float pasture, float cover) {
#ifdef FARMLAND_DETAIL
  // The woods cast their shadow on the open ground beside them, on the side away from the sun (alpineSun points to
  // it): a soft dark band along every edge, which makes a stand stand up from the meadow seen from the air.
  if (cover < .6) {
    vec2 toSun = normalize(alpineSun.xz + vec2(1e-4));
    float shade = (smoothstep(.3, .7, canopyCover(p + toSun * 14., height, slope)) + smoothstep(.3, .7, canopyCover(p + toSun * 30., height, slope))) * .5;
    ground *= 1. - shade * (1. - smoothstep(.3, .6, cover)) * .5;
  }
#endif
  if (cover <= 0.) return ground;
  // Fresher, yellower broadleaf greens low down; dark conifer greens higher up; patches of each mixed in.
  // In the Mille Lacs, the dark blue-green of spruce and pine at any height.
  float bw = borealAt(p);
  vec3 leaf = mix(vec3(.085, .14, .045), vec3(.045, .088, .04), clamp(smoothstep(420., 1150., height) + (broad - .5) * .9 + bw * 1.2, 0., 1.));
  leaf = mix(leaf, vec3(.036, .07, .045), bw * .6);
  // Stands, not a speckle: patches some 130 m across of dark spruce and fir, and of light birch and young growth
  // (the 3D trees follow the same patches: trees.js, world.js stand).
  float stand = farmNoise(p * ${g(CANOPY.stand)} + vec2(13., 57.));
  leaf = mix(leaf, vec3(.028, .055, .038), smoothstep(.6, .74, stand) * .75);
  leaf = mix(leaf, vec3(.13, .18, .065), (1. - smoothstep(.26, .4, stand)) * .65 * (1. - bw));
  // Clumps of crowns some thirty metres across, lit on top and dark in the gaps between,
  // then single crowns a tree across (both above Performance); each fades out before it shimmers.
  leaf *= .82 + grain * .26;
#ifdef FARMLAND_DETAIL
  vec2 cp = p * .035, tp = p * .09;
  leaf *= 1. + (farmNoise(cp) - .5) * .7 * (1. - smoothstep(.4, 1., length(fwidth(cp))));
  leaf *= 1. + (farmNoise(tp) - .5) * .4 * (1. - smoothstep(.35, 1., length(fwidth(tp))));
#endif
  // The stand's edge is ragged, with glades and outliers, not a hard line.
  float edge = cover + (pasture - .5) * .7 + (grain - .5) * .3;
  return mix(ground, leaf, smoothstep(.3, .6, edge));
}
`;
