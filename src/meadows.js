// Flower meadows: across the open grass, drifts of the ground come into bloom.
// Close to, the terrain shader dots them with flowers; from the air the flowers
// merge into a wash of their colour, so a hillside reads yellow with buttercups,
// white with daisies, pink with clover, or blue-violet and gold in the alpine
// meadows. Woods, cliffs, fields and the high snow keep their own colour.
// groundcover.js grows more flowering tufts where the meadow blooms.
import { noise } from './terrain.js';

export const MEADOWS = Object.freeze({
  patches: [.5, .7],        // the bloom noise: none below, full above
  scale: .0045,             // the bloom noise's frequency, per metre (drifts a couple of hundred metres across)
  altitude: [30, 2000, 2250],  // above the shore; thinning out towards the snow
  slope: [.3, .5],          // 1 - normal.y: the steep ground is grass or rock
  alpine: [1000, 1250],     // where the valley flowers give way to the alpine ones
  spacing: .7,              // metres between flower spots
  density: .8,              // the share of spots in flower where the bloom is full
});

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How fully the meadow at (x, z), of this height and slope, is in bloom: 0 to 1 (before woods and fields). */
export function meadowBloom(x, z, height, slope = 0) {
  const [beach, thin, top] = MEADOWS.altitude;
  return smooth(MEADOWS.patches[0], MEADOWS.patches[1], noise(x * MEADOWS.scale + 71, z * MEADOWS.scale + 23))
    * smooth(beach, beach + 12, height) * (1 - smooth(thin, top, height)) * (1 - smooth(MEADOWS.slope[0], MEADOWS.slope[1], slope));
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The GLSL twin; it needs farmHash and farmNoise from farmland.js's shader spliced in before it,
// and `cover`, canopy.js's canopyCover at the pixel.
export const meadowShader = /* glsl */`
vec3 meadowFlowers(vec3 meadow, vec2 p, float height, float slope, float cover) {
  float bloom = smoothstep(${g(MEADOWS.patches[0])}, ${g(MEADOWS.patches[1])}, farmNoise(p * ${g(MEADOWS.scale)} + vec2(71., 23.)))
    * smoothstep(${g(MEADOWS.altitude[0])}, ${g(MEADOWS.altitude[0] + 12)}, height) * (1. - smoothstep(${g(MEADOWS.altitude[1])}, ${g(MEADOWS.altitude[2])}, height))
    * (1. - smoothstep(${g(MEADOWS.slope[0])}, ${g(MEADOWS.slope[1])}, slope)) * (1. - smoothstep(.1, .35, cover));
  if (bloom <= 0.) return meadow;
  // Which flowers: buttercup, daisy or clover in the valleys; gentian blue-violet or alpine gold up high.
  // Each spot picks one (dithered, so drifts of different flowers interleave at their edges); the wash blends them.
  float kind = farmNoise(p * .0023 + vec2(131., 7.)), alpine = smoothstep(${g(MEADOWS.alpine[0])}, ${g(MEADOWS.alpine[1])}, height);
  vec2 q = p / ${g(MEADOWS.spacing)}, cell = floor(q), at = fract(q) - .5;
  float pick = farmHash(cell.x + 7., cell.y + 1301.), ox = farmHash(cell.x + 911., cell.y + 3.), oz = farmHash(cell.x + 57., cell.y + 419.);
  float kSpot = kind + (oz - .5) * .12;
  vec3 yellow = vec3(.78, .56, .02), white = vec3(.82, .82, .76), pink = vec3(.64, .2, .38), gentian = vec3(.3, .17, .68), gold = vec3(.82, .6, .06);
  vec3 spotColour = mix(kSpot < .42 ? yellow : kSpot < .68 ? white : pink, kSpot < .5 ? gentian : gold, step(.5, alpine + (ox - .5) * .3));
  float daisy = smoothstep(.38, .46, kind) * (1. - smoothstep(.64, .72, kind));
  vec3 washColour = mix(mix(mix(yellow, white, smoothstep(.38, .46, kind)), pink, smoothstep(.64, .72, kind)), mix(gentian, gold, smoothstep(.46, .54, kind)), alpine);
  float speck = step(pick, bloom * ${g(MEADOWS.density)}) * (1. - smoothstep(.2, .3, length(at - (vec2(ox, oz) - .5) * .4)));
  // Further off, the flowers merge into a wash of their colour, mottled where they grow thicker
  // (white ones wash in less: from the air a white drift otherwise reads as bare, dry ground).
  float wash = bloom * ${g(MEADOWS.density)} * .32 * mix(1., .45, daisy * (1. - alpine)) * (.7 + farmNoise(p * .03 + vec2(5., 9.)) * .6);
  float far = smoothstep(.3, .9, fwidth(q.x) + fwidth(q.y));
  float amount = mix(speck, wash, far);
  vec3 flower = mix(spotColour, washColour, far);
  return mix(meadow, flower * (.85 + ox * .3), amount);
}
`;
