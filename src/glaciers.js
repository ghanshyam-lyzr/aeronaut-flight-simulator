// La Calotte's outlet glaciers as they look: tongues of ice pouring from the cap
// through the gaps in its walls (regions.js SHAPES.icecap.outlets, cut by terrain.js),
// white with firn high up and bare, blue-grey ice below the firn line, torn by
// crevasses where they steepen (chevrons pointing up the glacier, opening from its
// margins) and broken into seracs in the icefalls, striped with medial moraines and
// edged with lateral ones, dirtier toward the rounded snout. The terrain shader
// paints them over the ground; trees and fields keep off them (glacierAt).
import { SHAPES } from './regions.js';

const I = SHAPES.icecap;
/**
 * The ice reaches `edge` of the valley's half-width; snow lies on it above the firn line (`firn` m, blended over
 * `firnBlend`); crevasses open every `crevasse` metres of height where its slope (1 - normal.y) passes `steep`, and
 * seracs stand where it passes `icefall`; medial moraines run at `medial` of the half-width from its line.
 */
export const GLACIER = Object.freeze({
  edge: Object.freeze([.6, .8]), firn: 2050, firnBlend: 160, crevasse: 7, steep: Object.freeze([.008, .05]), icefall: Object.freeze([.05, .11]),
  medial: Object.freeze([.26, -.17]),
  // The cap's crevassed margins, from this far out in its ellipse.
  margin: Object.freeze([.6, .8]),
});

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const SEGMENTS = I.outlets.flatMap((o, n) => {
  // Each segment knows how far down its glacier it starts and ends (0 at the cap, 1 at the snout).
  const lengths = o.points.slice(1).map((b, k) => Math.hypot(b[0] - o.points[k][0], b[1] - o.points[k][1])), total = lengths.reduce((a, b) => a + b, 0);
  let run = 0;
  return o.points.slice(0, -1).map((a, k) => { const from = run / total; run += lengths[k]; return { a, b: o.points[k + 1], from, to: run / total, glacier: n }; });
});
const BOX = (() => {
  const all = I.outlets.flatMap(o => o.points), reach = Math.max(...all.map(p => p[3])) + 100, xs = all.map(p => p[0]), zs = all.map(p => p[1]);
  return [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
})();

/**
 * The glacier at (x, z): { ice (0 to 1), across (signed distance from its line in half-widths), along (0 at the cap
 * to 1 at the snout), glacier (its index) }, or ice 0 off every glacier.
 */
export function glacierAt(x, z) {
  const none = { ice: 0, across: 0, along: 0, glacier: -1 };
  if (x < BOX[0] || x > BOX[2] || z < BOX[1] || z > BOX[3]) return none;
  let best = null;
  for (const s of SEGMENTS) {
    const [ax, az, , aw] = s.a, [bx, bz, , bw] = s.b, dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const ex = x - ax - dx * t, ez = z - az - dz * t, w = aw + (bw - aw) * t, r = Math.hypot(ex, ez) / w;
    if (!best || r < Math.abs(best.across)) best = { across: (dx * ez - dz * ex < 0 ? -1 : 1) * r, along: s.from + (s.to - s.from) * t, glacier: s.glacier };
  }
  const ice = 1 - smooth(GLACIER.edge[0], GLACIER.edge[1], Math.abs(best.across));
  return ice > 0 ? { ice, ...best } : none;
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// glacierAt's twin (vec4: ice, across, along, unused), and the ice's surface painted over the ground. It needs farmNoise
// and farmHash (farmland.js's shader) before it.
export const glacierShader = /* glsl */`
vec4 glacierAt(vec2 p) {
  if (p.x < ${g(BOX[0])} || p.x > ${g(BOX[2])} || p.y < ${g(BOX[1])} || p.y > ${g(BOX[3])}) return vec4(0.);
  float best = 1e9, across = 0., along = 0.;
${SEGMENTS.map(s => `  {
    vec2 a = vec2(${g(s.a[0])}, ${g(s.a[1])}), ab = vec2(${g(s.b[0] - s.a[0])}, ${g(s.b[1] - s.a[1])});
    float t = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.);
    vec2 e = p - a - ab * t;
    float r = length(e) / mix(${g(s.a[3])}, ${g(s.b[3])}, t);
    if (r < best) { best = r; across = (ab.x * e.y - ab.y * e.x < 0. ? -1. : 1.) * r; along = mix(${g(s.from)}, ${g(s.to)}, t); }
  }`).join('\n')}
  return vec4(1. - smoothstep(${g(GLACIER.edge[0])}, ${g(GLACIER.edge[1])}, best), across, along, 0.);
}
// A line every period of f, about width of it wide, thinned to its coverage once it is under a pixel.
float glacierLines(float f, float width) { float c = abs(fract(f) - .5), fw = max(fwidth(f), 1e-3); return (1. - smoothstep(width - fw, width + fw, c)) * min(1., width / fw); }
// How much of the pixel glacierSurface painted as ice, for the normal's bend to follow.
float glacierIce = 0.;
// The cap's own margins, where it steepens toward its walls and spills into the outlets: crevassed, and scoured by
// the wind to bare blue ice in patches.
vec3 capMargin(vec3 ground, vec3 p, float slope) {
  float e = length((p.xz - vec2(${g(I.x)}, ${g(I.z)})) / vec2(${g(I.rx)}, ${g(I.rz)}));
  float margin = smoothstep(${g(GLACIER.margin[0])}, ${g(GLACIER.margin[1])}, e) * (1. - smoothstep(.98, 1.08, e)) * smoothstep(${g(GLACIER.firn + 100)}, ${g(GLACIER.firn + 350)}, p.y);
  if (margin <= 0.) return ground;
  float blue = smoothstep(.58, .72, farmNoise(p.xz * .0011 + vec2(5., 2.)) * .8 + farmNoise(p.xz * .006) * .2) * margin;
  ground = mix(ground, vec3(.5, .66, .78) * (.9 + farmNoise(p.xz * vec2(.003, .03)) * .2), blue * .75);
  // Crevasse fields here and there where it steepens, not everywhere: short, narrow, wandering cracks.
  float field = smoothstep(.55, .68, farmNoise(p.xz * .0016 + vec2(9., 4.)));
  float steep = smoothstep(${g(GLACIER.steep[0] * 2)}, ${g(GLACIER.steep[1] * 1.5)}, slope) * field;
  if (steep <= 0.) return ground;
  float f = p.y / ${g(GLACIER.crevasse * 1.3)} + farmNoise(p.xz * .015) * 1.4 + farmNoise(p.xz * .08) * .25;
  float crevasse = glacierLines(f, .06) * step(.5, farmNoise(p.xz * .03 + vec2(f * .4, 3.)));
  return mix(ground, vec3(.2, .36, .5), crevasse * steep * margin * .8);
}
vec3 glacierSurface(vec3 ground, vec3 p, float slope, float grain, float detail, vec3 snowColor) {
  ground = capMargin(ground, p, slope);
  vec4 gl = glacierAt(p.xz);
  if (gl.x <= 0.) return ground;
  glacierIce = gl.x;
  float across = gl.y, along = gl.z, side = abs(across);
  // Firn above the firn line; below it bare glacier ice, blue-white, greyer and dirtier toward the snout.
  float firn = smoothstep(${g(GLACIER.firn - GLACIER.firnBlend)}, ${g(GLACIER.firn + GLACIER.firnBlend)}, p.y + (farmNoise(p.xz * .002 + vec2(3., 1.)) - .5) * 220.);
  vec3 ice = mix(vec3(.55, .67, .75), vec3(.74, .83, .88), grain * .7 + detail * .3);
  ice *= .92 + farmNoise(p.xz * vec2(.004, .05) + along * 9.) * .16;
  ice = mix(ice, vec3(.47, .48, .48) * (.85 + grain * .3), smoothstep(.7, 1., along) * .55);
  ice = mix(ice, snowColor, firn);
  // Medial moraines down the ice below the firn, lateral moraines along its edges: dark rock debris.
  // They wander a little and swell and thin as they go.
  float wander = (farmNoise(vec2(along * 26., 3.)) - .5) * .12, girth = .5 + farmNoise(vec2(along * 40., 9.));
  float moraine = max(1. - smoothstep(.02, .07, abs(across + wander - ${g(GLACIER.medial[0])}) / girth), (1. - smoothstep(.015, .055, abs(across - wander - ${g(GLACIER.medial[1])}) / girth)) * .6) * smoothstep(.2, .45, along);
  moraine = max(moraine, smoothstep(.46, .6, side + (farmNoise(p.xz * .01) - .5) * .1) * .75);
  moraine *= .55 + farmNoise(p.xz * .03) * .45;
  ice = mix(ice, vec3(.33, .32, .3) * (.8 + grain * .4), moraine * (1. - firn * .85) * .8);
  // Crevasses where the ice steepens: lines along its contours, bowed down toward the margins so they open
  // up-glacier from them as chevrons, broken into lengths; deep blue in their shade.
  float steep = smoothstep(${g(GLACIER.steep[0])}, ${g(GLACIER.steep[1])}, slope) * (1. - smoothstep(.45, .6, side));
  float f = p.y / ${g(GLACIER.crevasse)} + side * side * 2.2 + farmNoise(p.xz * .02) * .7;
  float crevasse = glacierLines(f + farmNoise(p.xz * .08) * .25, .1) * step(.36, farmNoise(p.xz * .035 + vec2(f * .5, 0.)));
  // Icefalls: seracs, blocks of ice standing among the gaps, where it is steepest.
  float icefall = smoothstep(${g(GLACIER.icefall[0])}, ${g(GLACIER.icefall[1])}, slope) * (1. - smoothstep(.5, .62, side));
  vec2 cell = floor(p.xz / 22. + vec2(farmNoise(p.xz * .05), farmNoise(p.xz * .05 + 7.)) * .6);
  float serac = farmHash(cell.x, cell.y), gap = glacierLines(p.x / 22. + farmNoise(p.xz * .05) * .6, .1) + glacierLines(p.y / 22. + farmNoise(p.xz * .05 + 7.) * .6, .1);
  vec3 shade = vec3(.16, .3, .43);
  ice = mix(ice, shade, clamp(crevasse * steep * .85 + icefall * min(gap, 1.) * .75, 0., 1.));
  ice *= 1. - icefall * (serac - .5) * .3;
  return mix(ground, ice, gl.x);
}
`;
