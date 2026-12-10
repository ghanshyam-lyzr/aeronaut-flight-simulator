// The high cirques: small glaciers lying in the bowls of every high range, found by
// the ground itself (world.js relief: + in a hollow), not drawn by hand. Ice lies where
// the ground is high, hollow and not too steep; firn and snow on its upper reaches,
// bare blue-grey ice lower down, crevasses opening across it where it steepens (along
// the contours, every few metres of height), and a rim of grey moraine round its edge.
// Below the cliffs, scree fans spread where the steep ground meets the hollow at its foot.

/** Where the cirque glaciers form: their height band, the slope they need, and the moraine's colour. */
export const CIRQUES = Object.freeze({
  height: [2000, 2300],     // ice begins (lower in deep hollows)
  hollow: 380,              // metres lower the ice comes for a full hollow
  slope: [.22, .4],         // 1 - normal.y: none on the steep faces
  firn: [2500, 2800],       // bare ice gives way to firn above this
  crevasse: 6,              // metres of height between crevasses
  scree: Object.freeze({ height: [900, 1250], slope: [.16, .3, .5, .66] }),
});

const g = n => Number.isInteger(n) ? `${n}.` : String(n);
const C = CIRQUES;

// It needs alpineNoise (world.js terrainShader) before it.
export const cirqueShader = /* glsl */`
// How fully (0 to 1) the ground at p, of this slope and hollowness, lies under a cirque glacier.
float cirqueIce(vec3 p, float slope, float hollow) {
  float high = smoothstep(${g(C.height[0])}, ${g(C.height[1])}, p.y + hollow * ${g(C.hollow)} + (alpineNoise(p.xz * .004 + 5.) - .5) * 300.);
  if (high <= 0.) return 0.;
  float gentle = 1. - smoothstep(${g(C.slope[0])}, ${g(C.slope[1])}, slope);
  float bowl = smoothstep(.08, .42, hollow + (alpineNoise(p.xz * .009 + 11.) - .5) * .5);
  // A finer noise frays the edge, so it does not follow the mesh's triangles.
  return high * gentle * bowl * smoothstep(.25, .55, alpineNoise(p.xz * .035 + 17.) * .6 + bowl * .5);
}
vec3 cirqueGlacier(vec3 ground, vec3 p, float slope, float hollow, float grain, float detail) {
  float ice = cirqueIce(p, slope, hollow);
  if (ice <= .05) return ground;
  // Firn above, bare blue-grey ice below, streaked with the dirt it carries.
  float bare = 1. - smoothstep(${g(C.firn[0])}, ${g(C.firn[1])}, p.y + grain * 70.);
  vec3 col = mix(vec3(.93, .95, .97), vec3(.48, .62, .72) * (.88 + grain * .18), bare * .9);
  col *= 1. - bare * smoothstep(.55, .8, alpineNoise(p.xz * .05 + 3.)) * .12;
  // Crevasses across the flow where the ice steepens: short dark gashes along the contours, in broken fields,
  // fading out before they are under a pixel apart.
  float cv = p.y / ${g(C.crevasse)} + (alpineNoise(p.xz * .03) - .5) * 1.6, fw = fwidth(cv);
  float field = smoothstep(.55, .75, alpineNoise(p.xz * .06 + 9.)) * smoothstep(.14, .26, slope) * smoothstep(.4, .8, ice);
  float crevasse = (1. - smoothstep(.03, .06 + fw, abs(fract(cv) - .5))) * field * (1. - smoothstep(.15, .45, fw));
  // (Further off, where the gashes would shimmer, the field only darkens the ice.)
  col = mix(col, vec3(.12, .2, .28), max(crevasse * .7, field * smoothstep(.15, .45, fw) * .3));
  // Toward its edge the ice is grey with the rock it carries, and gives way to moraine.
  col = mix(col, vec3(.3, .29, .27) * (.85 + detail * .3), (1. - smoothstep(.15, .5, ice)) * .85);
  return mix(ground, col, smoothstep(.05, .35, ice));
}
// Mountain relief finer than the terrain mesh, in metres: ridged buttresses and gullies some 60 m apart and knobs
// some 15 m apart, each scaled by how near (0 to 1) it is drawn (world.js fades them by pixel footprint).
float mountainRelief(vec2 q, float buttressNear, float knobNear) {
  return (1. - abs(alpineNoise(q * .016 + vec2(3., 9.)) * 2. - 1.)) * 14. * buttressNear
    + (1. - abs(alpineNoise(q * .07 + vec2(41., 7.)) * 2. - 1.)) * 3.5 * knobNear;
}
// Scree fans: how much of the ground at the foot of a steep slope is loose scree.
float cirqueScree(vec3 p, float slope, float hollow) {
  return smoothstep(${g(C.scree.height[0])}, ${g(C.scree.height[1])}, p.y) * smoothstep(.05, .4, hollow)
    * smoothstep(${g(C.scree.slope[0])}, ${g(C.scree.slope[1])}, slope) * (1. - smoothstep(${g(C.scree.slope[2])}, ${g(C.scree.slope[3])}, slope));
}
`;
