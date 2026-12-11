// Airfield grounds: the grass round every field is kept as an airfield keeps it. The
// farmland's patchwork used to run up to the runway's edge, ploughed earth and ripe
// wheat beside the asphalt; now each field sits in its own mown ground, cut in the
// broad light and dark stripes a gang mower leaves, parallel to the runway, with a
// crisp mown edge, a band of rough, longer grass beyond it, and then the farms. Along
// each runway's edges a shoulder of dry, worn grass where the blast and the mowers'
// wheels keep it short, and a scorched, bare patch off each end. The terrain shader
// paints it all (no geometry); airfieldGroundsAt() is its twin for the tests.
import { AIRPORTS, footprint, localCoordinates } from './airports.js';

export const AIRFIELD_GROUNDS = Object.freeze({
  /** Mown beyond the field's footprint (m): across and along the runway. */
  margin: Object.freeze({ cross: 60, along: 45 }),
  /** The rough beyond the mown edge (m): full, then giving way to the farms. */
  rough: Object.freeze([22, 48]),
  /** The mown edge's wobble (m), so the ground is not drawn with a ruler. */
  wobble: 14,
  /** A mower's pass (m): the stripes repeat every two passes. */
  pass: 7.5,
  /** The worn shoulder beside each runway (m from its edge), and the bare patch off each end (m beyond it). */
  shoulder: Object.freeze([3, 9]), blast: Object.freeze([45, 95]),
});

const f = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/**
 * Each field's ground in its runway's frame: its centre and heading, the mown box ([along from, along to, cross from,
 * cross to]) and its runways ({ cross, along: [from, to], half }: the main one and a hub's parallel). The glacier
 * strip has none: it lies on the ice.
 */
export function groundsFrames(airports = AIRPORTS) {
  const m = AIRFIELD_GROUNDS.margin;
  return airports.filter(a => a.kind !== 'glacier').map(a => {
    const fp = footprint(a), p = a.parallel;
    const runways = [{ cross: 0, along: [0, a.runwayLength], half: a.runwayWidth / 2 }];
    if (p) runways.push({ cross: p.cross, along: p.along, half: p.width / 2 });
    return { airport: a, box: [fp.along[0] - m.along, fp.along[1] + m.along, fp.cross[0] - m.cross, fp.cross[1] + m.cross], runways };
  });
}

/**
 * The ground at world (x, z): { mown, rough } shares (0–1, without the edge's wobble), and the field it belongs to.
 * The shader's twin.
 */
export function airfieldGroundsAt(x, z, frames = groundsFrames()) {
  const G = AIRFIELD_GROUNDS;
  for (const frame of frames) {
    const { along, cross } = localCoordinates(frame.airport, x, z), [a0, a1, c0, c1] = frame.box;
    const out = Math.max(a0 - along, along - a1, c0 - cross, cross - c1);
    if (out > G.rough[1]) continue;
    const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    return { mown: 1 - smooth(-2, 2, out), rough: 1 - smooth(G.rough[0], G.rough[1], out), airport: frame.airport.id };
  }
  return { mown: 0, rough: 0, airport: null };
}

/**
 * GLSL, after farmland.js's shader (it uses farmNoise, cropBands and farmCrop): airfieldGrounds(ground, grass,
 * p, grain) paints a field's ground over `ground` (the meadow and its fields), from `grass` (the meadow before the farms).
 */
export function airfieldGroundsShader(frames = groundsFrames()) {
  const G = AIRFIELD_GROUNDS;
  const fields = frames.map(({ airport: a, box, runways }) => {
    const reach = Math.hypot(Math.max(Math.abs(box[0] - a.runwayLength / 2), Math.abs(box[1] - a.runwayLength / 2)), Math.max(Math.abs(box[2]), Math.abs(box[3]))) + G.rough[1] + G.wobble;
    const s = Math.sin(a.heading), c = Math.cos(a.heading);
    return `  {
    vec2 d = p - vec2(${f(a.x)}, ${f(a.z)});
    if (abs(d.x) < ${f(Math.ceil(reach))} && abs(d.y) < ${f(Math.ceil(reach))}) {
      float along = d.x * ${f(s)} - d.y * ${f(c)} + ${f(a.runwayLength / 2)}, abreast = d.x * ${f(c)} + d.y * ${f(s)};
      found = true; at = vec2(along, abreast); box = vec4(${box.map(f).join(', ')});
${runways.map(r => `      airfieldRunway(along, abreast - ${f(r.cross)}, ${f(r.along[0])}, ${f(r.along[1])}, ${f(r.half)}, shoulder, blast);`).join('\n')}
    }
  }`;
  }).join('\n');
  return /* glsl */`
// A runway's worn shoulders and the bare patches off its ends, as shares (the largest of the field's runways).
void airfieldRunway(float along, float abreast, float from, float to, float halfWidth, inout float shoulder, inout float blast) {
  float off = abs(abreast) - halfWidth, beyond = max(from - along, along - to);
  shoulder = max(shoulder, step(0., off) * (1. - smoothstep(${f(G.shoulder[0])}, ${f(G.shoulder[1])}, off)) * step(beyond, 0.));
  blast = max(blast, step(0., beyond) * (1. - smoothstep(${f(G.blast[0])}, ${f(G.blast[1])}, beyond)) * (1. - smoothstep(halfWidth - 4., halfWidth + 14., abs(abreast))));
}
vec3 airfieldGround(vec3 ground, vec3 grass, vec2 p, float along, float abreast, vec4 box, float shoulder, float blast, float grain) {
  float wobble = (farmNoise(p * .017 + 5.) - .5) * ${f(G.wobble * 2)};
  float outside = max(max(box.x - along, along - box.y), max(box.z - abreast, abreast - box.w)) + wobble;
  float fw = max(fwidth(outside), 1e-3);
  float mown = 1. - smoothstep(-fw - 1., fw + 1., outside), rough = 1. - smoothstep(${f(G.rough[0])}, ${f(G.rough[1])}, outside);
  if (rough <= 0.) return ground;
  float tussock = farmNoise(p * .23 + 3.), patchy = farmNoise(p * .031 + 11.);
  // The rough: longer grass, darker and yellower, in tussocks; it takes over from the fields and their hedges.
  vec3 roughGrass = vec3(.13, .175, .07) * (.8 + tussock * .3 + patchy * .2) + vec3(.06, .045, .0) * smoothstep(.55, .85, patchy);
  // Mown: short, even, fresher grass in a mower's light and dark stripes along the runway.
  // (The valley's own olive grass, kept even: never a lawn's green.)
  vec3 mownGrass = mix(grass, vec3(.13, .18, .075), .55) * (.9 + grain * .12 + patchy * .1);
  mownGrass *= .92 + cropBands(abreast + 3.7, ${f(G.pass * 2)}) * .16;
  // The worn shoulders, dusty and dry; the scorched, bare earth off the ends where the blast and the wheels wear it.
  mownGrass = mix(mownGrass, vec3(.3, .28, .17) * (.85 + tussock * .3), shoulder * .75);
  mownGrass = mix(mownGrass, mix(vec3(.25, .21, .13), vec3(.19, .2, .1), smoothstep(.4, .7, tussock)) * (.85 + patchy * .3), blast * .8);
  farmCrop *= 1. - rough;
  vec3 kept = mix(ground, roughGrass, rough);
  return mix(kept, mownGrass, mown);
}
// Fields lie far apart: each finds where p lies in its own frame, and only the one p is near is painted.
vec3 airfieldGrounds(vec3 ground, vec3 grass, vec2 p, float grain) {
  bool found = false;
  vec2 at = vec2(0.);
  vec4 box = vec4(0.);
  float shoulder = 0., blast = 0.;
${fields}
  return found ? airfieldGround(ground, grass, p, at.x, at.y, box, shoulder, blast, grain) : ground;
}
`;
}
