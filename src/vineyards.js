// Vineyards: on the sunny, south-facing slopes of the low valleys, patches of
// vine parcels with their rows running along the contour, bare soil between
// the rows and a pale track round each parcel. The terrain shader paints them,
// so they cost no geometry. They keep out of the woods; the fields paint over them.
import { noise, hash } from './terrain.js';
import { canopyAt } from './canopy.js';

export const VINES = Object.freeze({
  slope: [.025, .05, .22, .32],     // 1 - normal.y: none on the flat, none on cliffs
  altitude: [180, 240, 720, 820],   // metres: the warm low slopes
  facing: [.15, .45],                // how far the slope must face south (+z), from its downhill direction
  patches: [.48, .56],              // the broad noise that gathers parcels into vineyards
  parcel: [70, 50],                 // metres, east-west by north-south
  planted: .3,                      // parcels with a hash below this lie fallow
  row: 2.6,                         // metres between vine rows
});

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** False where no vineyard can be at any slope: too high or low, outside the patches, or a fallow parcel. Cheap. */
export function mayBeVineyard(x, z, height) {
  return height > VINES.altitude[0] && height < VINES.altitude[3] && noise(x * .0016 + 13, z * .0016 + 41) > VINES.patches[0]
    && hash(Math.floor(x / VINES.parcel[0]) + 401, Math.floor(z / VINES.parcel[1]) + 977) >= VINES.planted;
}

/** How fully a ground point is vineyard, 0 to 1, given its height and unit normal. */
export function vineyardAt(x, z, height, nx, ny, nz) {
  const slope = 1 - Math.max(ny, 0), tilt = Math.hypot(nx, nz), [s0, s1, s2, s3] = VINES.slope, [a0, a1, a2, a3] = VINES.altitude;
  const lie = smooth(s0, s1, slope) * (1 - smooth(s2, s3, slope)) * smooth(a0, a1, height) * (1 - smooth(a2, a3, height)) * smooth(VINES.facing[0], VINES.facing[1], nz / Math.max(tilt, 1e-4));
  if (lie <= 0) return 0;
  const patchy = smooth(VINES.patches[0], VINES.patches[1], noise(x * .0016 + 13, z * .0016 + 41));
  const parcel = hash(Math.floor(x / VINES.parcel[0]) + 401, Math.floor(z / VINES.parcel[1]) + 977) >= VINES.planted ? 1 : 0;
  if (!patchy || !parcel) return 0;
  return lie * patchy * parcel * (1 - smooth(.05, .3, canopyAt(x, z, height, slope)));
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The GLSL twin; it needs farmHash and farmNoise from farmland.js's shader spliced in before it,
// and `cover`, canopy.js's canopyCover at the pixel.
export const vineyardShader = /* glsl */`
vec3 vineyard(vec3 ground, vec3 p, vec3 n, float slope, float cover) {
  float tilt = max(length(n.xz), 1e-4);
  float lie = smoothstep(${g(VINES.slope[0])}, ${g(VINES.slope[1])}, slope) * (1. - smoothstep(${g(VINES.slope[2])}, ${g(VINES.slope[3])}, slope))
    * smoothstep(${g(VINES.altitude[0])}, ${g(VINES.altitude[1])}, p.y) * (1. - smoothstep(${g(VINES.altitude[2])}, ${g(VINES.altitude[3])}, p.y))
    * smoothstep(${g(VINES.facing[0])}, ${g(VINES.facing[1])}, n.z / tilt);
  if (lie <= 0.) return ground;
  float patchy = smoothstep(${g(VINES.patches[0])}, ${g(VINES.patches[1])}, farmNoise(p.xz * .0016 + vec2(13., 41.)));
  vec2 size = vec2(${g(VINES.parcel[0])}, ${g(VINES.parcel[1])}), cell = floor(p.xz / size), at = fract(p.xz / size);
  float mask = lie * patchy * step(${g(VINES.planted)}, farmHash(cell.x + 401., cell.y + 977.));
  if (mask <= 0.) return ground;
  mask *= 1. - smoothstep(.05, .3, cover);
  // Rows along the contour, which on these south-facing slopes runs about east-west: each parcel's
  // rows cross it from its own corner, a little turned, and fade to their average before they shimmer.
  float turn = (farmHash(cell.x + 7., cell.y + 3.) - .5) * .4;
  vec2 local = at * size;
  float across = (local.y * cos(turn) + local.x * sin(turn)) * ${g(6.2832 / VINES.row)};
  float rows = sin(across) * .5 + .5, sharp = 1. - smoothstep(.15, .4, fwidth(across) / 6.2832);
  vec3 vines = vec3(.12, .19, .05), soil = vec3(.3, .25, .16);
  vec3 col = mix(mix(vines, soil, .42), mix(soil, vines, rows), sharp);
  // A pale track round each parcel.
  float edge = min(min(at.x, 1. - at.x) * size.x, min(at.y, 1. - at.y) * size.y);
  col = mix(col, vec3(.34, .31, .25), (1. - smoothstep(1.4, 2.8, edge)) * .6);
  return mix(ground, col, mask);
}
`;
