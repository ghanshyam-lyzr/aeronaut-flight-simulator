import * as THREE from 'three';

/**
 * Pavement that reads as pavement. The fields' runways, taxiways, aprons and markings were flat colours; here they get
 * the surfaces of a real airfield, all from two small textures worked out once (no image files) and a shader chunk
 * added to their materials:
 * - asphalt: its aggregate grain, a slight relief, blotches of older and newer surface, the paving lanes' joints, sealed
 *   cracks and rectangular repairs; on a runway, the black tyre rubber laid down in each touchdown zone, streaked along
 *   the centre and the main-gear tracks, a worn centre all the way along and dustier, little-used edges;
 * - concrete: slabs with their joints, each slab a shade of its own, oil stains;
 * - paint: the markings worn, chipped, and blackened by the same rubber where wheels touch down.
 * A runway's own frame (where its thresholds are, how wide it is) rides in its geometry's uv, packed by runwayUv:
 * the stripes and the runway share one batched mesh per material, so it cannot be a uniform.
 */

export const PAVEMENT = Object.freeze({
  /** Metres covered by one tile of the fine grain, of the second (turned) grain, of the blotches and of the broad tone. */
  grain: 3.2, grain2: 11.3, blotch: 97, broad: 383,
  /** Sealed cracks: metres per tile of the crack network. */
  cracks: 29,
  /** Concrete slabs (m) and their joints' width (m). */
  slab: 7.5, joint: .1,
  /** Repairs: the grid they are cut on (m, across and along) and the share of cells that have one. */
  patch: Object.freeze([9, 31]), patches: .11,
  /**
   * Tyre rubber, by distance from the threshold (m): it starts, is full, starts to fade and is gone (the last two at most
   * this share of the runway's length); and its spread across, as shares of the runway's width (the centre band, the
   * main-gear tracks' offset and width).
   */
  rubber: Object.freeze({ start: 70, full: 260, fade: 650, end: 1100, fadeShare: .3, endShare: .45, band: .19, track: .09, trackWidth: .05 }),
  /** The texture's size (texels a side). */
  size: 256,
});

/** Packing of a runway's frame into uv: u = along (m from its middle) + WIDTH·width, v = across (m from its centreline) + LENGTH·length. */
const WIDTH = 8192, LENGTH = 128;

/** The uv a point `along`/`across` (m) of a runway `length` × `width` m carries. */
export function packRunway(along, across, length, width) {
  return [along + WIDTH * Math.round(width), across + LENGTH * Math.round(length)];
}

/** Back from uv: { along, across, length, width } (length 0: not on a runway). The shader does the same. */
export function unpackRunway(u, v) {
  const length = Math.floor(v / LENGTH + .5), width = Math.floor(u / WIDTH + .5);
  return { along: u - WIDTH * width, across: v - LENGTH * length, length, width };
}

/**
 * Gives `geometry` (in its field's frame, a runway along z) the uv of `runway` ({ x, z, length, width }: its middle,
 * metres) when it lies wholly on that runway, and returns whether it did. Anything else keeps its own uv (0–1), which
 * unpacks as no runway.
 */
export function runwayUv(geometry, runway) {
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  if (!uv) return false;
  const { x, z, length, width } = runway, slack = .05;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i) - x) > width / 2 + slack || Math.abs(position.getZ(i) - z) > length / 2 + slack) return false;
  }
  for (let i = 0; i < position.count; i++) uv.setXY(i, ...packRunway(position.getZ(i) - z, position.getX(i) - x, length, width));
  uv.needsUpdate = true;
  return true;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The share of tyre rubber (0–1) at `toEnd` metres from the nearer threshold and `across` metres from the centreline of
 * a runway `length` × `width`; `streak` (0–1) is the lengthwise streaking. The shader does the same.
 */
export function rubberShare(toEnd, across, length, width, streak = .7) {
  const R = PAVEMENT.rubber;
  const zone = smooth(R.start, R.full, toEnd) * (1 - smooth(Math.min(R.fade, length * R.fadeShare), Math.min(R.end, length * R.endShare), toEnd));
  const band = Math.exp(-((across / (width * R.band)) ** 2));
  const tracks = Math.exp(-(((Math.abs(across) - width * R.track) / (width * R.trackWidth)) ** 2));
  return Math.min(1, Math.max(0, zone * Math.min(1, band + tracks * .5) * (.5 + .8 * streak)));
}

// Tileable noise for the textures: value noise on lattices that wrap every `period` cells (tables made once per
// period and seed), summed in octaves; and cells whose borders make cracks.
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function lattice(period, seed) {
  const table = new Float32Array(period * period);
  for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) table[y * period + x] = hash(x, y, seed);
  return table;
}
function valueNoise(table, period, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = ix % period, y0 = (iy % period) * period, x1 = (x0 + 1) % period, y1 = ((iy + 1) % period) * period;
  const a = table[y0 + x0], b = table[y0 + x1], c = table[y1 + x0], d = table[y1 + x1];
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
/** Octaves of value noise over the unit square, wrapping: fbm(u, v) for u, v in [0, 1). */
function fbmOf(base, octaves, seed) {
  const tables = [], periods = [];
  let weight = 0;
  for (let o = 0, a = 1; o < octaves; o++, a *= .5) { periods.push(base << o); tables.push(lattice(base << o, seed + o)); weight += a; }
  return (u, v) => {
    let sum = 0;
    for (let o = 0, a = 1; o < octaves; o++, a *= .5) sum += valueNoise(tables[o], periods[o], u * periods[o], v * periods[o]) * a;
    return sum / weight;
  };
}
// The distance to the nearest cell border (F2 − F1 of the nearest two seed points), in cell units; u, v in [0, 1).
function cellBorder(u, v, cells, seed) {
  const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
    const dx = cx + hash(wx, wy, seed) - x, dy = cy + hash(wx, wy, seed + 1) - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return f2 - f1;
}

/**
 * The two textures' texels, each size × size RGBA bytes, tileable:
 * detail R the aggregate grain, G blotches, B sealed cracks (1 on a crack), A streaks and wear;
 * normal RG the grain's relief as a normal's x and z (0.5 flat).
 */
export function pavementTexels(size = PAVEMENT.size) {
  const detail = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), height = new Float32Array(size * size);
  const byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  const stonesAt = fbmOf(48, 3, 11), warpU = fbmOf(4, 3, 21), warpV = fbmOf(4, 3, 31), cracked = fbmOf(3, 2, 51), blotches = fbmOf(4, 5, 61), streaks = fbmOf(8, 4, 71);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = y * size + x;
    // Aggregate: stones a few centimetres across, in a binder, with a little texel noise.
    const stones = stonesAt(u, v), speck = hash(x, y, 5);
    const grain = Math.min(1, Math.max(0, .5 + (stones - .5) * 2.2 + (speck - .5) * .35));
    height[i] = stones + speck * .15;
    // Cracks wander: the cell borders, their domain warped by a broad noise (kept in [0, 1) so they still wrap).
    const wu = (u + (warpU(u, v) - .5) * .14 + 1) % 1, wv = (v + (warpV(u, v) - .5) * .14 + 1) % 1;
    const crackAt = cracked(u, v), crack = crackAt < .42 ? 0 : (1 - smooth(.005, .018, cellBorder(wu, wv, 5, 41))) * smooth(.42, .6, crackAt);
    const o = i * 4;
    detail[o] = byte(grain); detail[o + 1] = byte(blotches(u, v)); detail[o + 2] = byte(crack); detail[o + 3] = byte(streaks(u, v));
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const h = (xx, yy) => height[((yy + size) % size) * size + ((xx + size) % size)];
    const dx = (h(x + 1, y) - h(x - 1, y)) * 6, dz = (h(x, y + 1) - h(x, y - 1)) * 6;
    const l = Math.sqrt(dx * dx + dz * dz + 1), o = (y * size + x) * 4;
    normal[o] = byte(-dx / l * .5 + .5); normal[o + 1] = byte(-dz / l * .5 + .5); normal[o + 2] = normal[o + 3] = 255;
  }
  return { detail, normal, size };
}

let textures = null;
/** The pavement's two textures, made on first use and shared. */
export function pavementTextures() {
  if (textures) return textures;
  const { detail, normal, size } = pavementTexels();
  const make = data => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  };
  textures = { detail: make(detail), normal: make(normal) };
  return textures;
}

const f = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const R = PAVEMENT.rubber;

const vertexChunk = /* glsl */`
  vPaveXZ = position.xz; vPaveRun = uv; vPaveTop = normal.y;
  vPaveTX = normalize((modelViewMatrix * vec4(1., 0., 0., 0.)).xyz);
  vPaveTZ = normalize((modelViewMatrix * vec4(0., 0., 1., 0.)).xyz);
`;
const varyings = 'varying vec2 vPaveXZ, vPaveRun;\nvarying float vPaveTop;\nvarying vec3 vPaveTX, vPaveTZ;\n';
const fragmentHead = /* glsl */`
  uniform sampler2D paveDetail, paveNormal;
  float paveHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // A line every 'spacing' metres along coordinate c, 'width' wide, antialiased and fading as it shrinks under a pixel.
  float paveLine(float c, float spacing, float width) {
    float fw = max(fwidth(c), 1e-4), d = abs(fract(c / spacing + .5) - .5) * spacing;
    return (1. - smoothstep(width * .5 - fw, width * .5 + fw, d)) * clamp(width / fw, 0., 1.);
  }
`;
// The surface: colour, then (later chunks) roughness and relief from what this works out.
const colourChunk = /* glsl */`
  vec2 pavePos = vPaveXZ;
  float paveTop = smoothstep(.7, .95, vPaveTop), paveRubber = 0., paveRough = 1., paveRelief = .35;
  {
  vec2 pp = pavePos;
  vec4 fine = texture2D(paveDetail, pp / ${f(PAVEMENT.grain)});
  vec4 fine2 = texture2D(paveDetail, mat2(.8, .6, -.6, .8) * pp / ${f(PAVEMENT.grain2)} + .37);
  vec4 blotchy = texture2D(paveDetail, pp / ${f(PAVEMENT.blotch)});
  vec4 broad = texture2D(paveDetail, mat2(.6, -.8, .8, .6) * pp / ${f(PAVEMENT.broad)} + .61);
  float grain = fine.r * .6 + fine2.r * .4, blotch = blotchy.g * .6 + broad.g * .4;
  // The runway's own frame, when this lies on one (runwayUv): along from its middle, across, its length and width.
  float runLength = floor(vPaveRun.y / ${f(LENGTH)} + .5), runWidth = floor(vPaveRun.x / ${f(WIDTH)} + .5);
  float onRunway = step(10., runLength) * step(4., runWidth);
  float across = vPaveRun.y - runLength * ${f(LENGTH)}, alongMid = vPaveRun.x - runWidth * ${f(WIDTH)};
  float toEnd = runLength * .5 - abs(alongMid), halfWidth = runWidth * .5;
  if (onRunway > .5) {
    float zone = smoothstep(${f(R.start)}, ${f(R.full)}, toEnd) * (1. - smoothstep(min(${f(R.fade)}, runLength * ${f(R.fadeShare)}), min(${f(R.end)}, runLength * ${f(R.endShare)}), toEnd));
    float band = exp(-pow(across / (runWidth * ${f(R.band)}), 2.));
    float tracks = exp(-pow((abs(across) - runWidth * ${f(R.track)}) / (runWidth * ${f(R.trackWidth)}), 2.));
    float streak = texture2D(paveDetail, vec2(across / 7.3, alongMid / 260.)).a * .7 + fine.a * .3;
    paveRubber = clamp(zone * min(1., band + tracks * .5) * (.5 + .8 * smoothstep(.2, .8, streak)), 0., 1.) * paveTop;
  }
  #ifdef PAVE_ASPHALT
    float shade = (.7 + .6 * grain) * (.62 + .76 * blotch);
    if (onRunway > .5) {
      // Worn down the middle all the way along; the edges see few wheels and gather dust.
      shade *= 1. - .14 * exp(-pow(across / (runWidth * .25), 2.)) * smoothstep(20., 200., toEnd);
      shade *= 1. + .22 * smoothstep(halfWidth - 7., halfWidth - 1., abs(across));
      // The paving lanes' joints, sealed dark.
      float lanes = max(1., floor(runWidth / 7.5 + .5));
      shade *= 1. - .35 * paveLine(across + halfWidth, runWidth / lanes, .16) * paveTop;
    }
    // Repairs: here and there a rectangle of newer (darker) or older (paler) surface, with crisp edges.
    vec2 cellSize = vec2(${f(PAVEMENT.patch[0])}, ${f(PAVEMENT.patch[1])}), cell = floor(pp / cellSize), inCell = fract(pp / cellSize);
    float h = paveHash(cell), h2 = paveHash(cell + 17.3), h3 = paveHash(cell + 41.1);
    vec2 lo = vec2(.06 + .3 * h2, .05 + .4 * h3), hi = lo + vec2(.3 + .5 * h3, .25 + .5 * h2);
    vec2 fw = fwidth(pp / cellSize);
    float patchMask = step(h, ${f(PAVEMENT.patches)}) * paveTop
      * smoothstep(lo.x - fw.x, lo.x + fw.x, inCell.x) * (1. - smoothstep(hi.x - fw.x, hi.x + fw.x, inCell.x))
      * smoothstep(lo.y - fw.y, lo.y + fw.y, inCell.y) * (1. - smoothstep(hi.y - fw.y, hi.y + fw.y, inCell.y));
    shade *= mix(1., h2 > .5 ? .72 : 1.25, patchMask);
    // Sealed cracks: thin lines of black tar, most where the surface is old.
    float crack = texture2D(paveDetail, pp / ${f(PAVEMENT.cracks)} + .13).b * (1. - patchMask);
    shade *= 1. - .42 * crack * paveTop * (.5 + .5 * smoothstep(.35, .65, blotch));
    diffuseColor.rgb = mix(diffuseColor.rgb * shade, vec3(.009, .009, .01), paveRubber * .88);
    // Rubber is smoother than the bare aggregate; fresh repairs a little too.
    paveRough = (1. - .28 * paveRubber) * (.94 + .12 * grain) * mix(1., .93, patchMask);
    paveRelief = .35 * (1. - .6 * paveRubber);
  #endif
  #ifdef PAVE_CONCRETE
    // Slabs, each its own shade, with dark joints and the odd oil stain (on top faces: walls keep only the grain).
    vec2 slab = floor(pp / ${f(PAVEMENT.slab)});
    float joints = max(paveLine(pp.x, ${f(PAVEMENT.slab)}, ${f(PAVEMENT.joint)}), paveLine(pp.y, ${f(PAVEMENT.slab)}, ${f(PAVEMENT.joint)})) * paveTop;
    float oil = smoothstep(.6, .82, blotchy.a * .65 + fine2.g * .35) * paveTop;
    float shade = (.88 + .24 * grain) * mix(1., .9 + .18 * paveHash(slab), paveTop) * (.9 + .2 * blotch);
    shade *= (1. - .5 * joints) * (1. - .4 * oil);
    diffuseColor.rgb *= shade;
    paveRough = (.95 + .1 * grain) * (1. - .2 * oil);
    paveRelief = .2;
  #endif
  #ifdef PAVE_PAINT
    // Paint fills the grain but not all of it, wears through where the traffic and the weather have been, and the
    // touchdown zones' rubber blackens it as it does the asphalt.
    float wear = smoothstep(.56, .8, fine2.a * .45 + blotchy.a * .35 + fine.r * .3) * .75 + step(.86, fine.r) * .35;
    vec3 under = vec3(.03, .036, .038) * (.7 + .6 * grain);
    diffuseColor.rgb = mix(diffuseColor.rgb * (.9 + .2 * grain), under, clamp(wear, 0., 1.) * paveTop);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.013, .013, .014), paveRubber * .78);
    paveRough = 1. - .2 * paveRubber;
    paveRelief = .2;
  #endif
  }
`;
const roughnessChunk = 'roughnessFactor = clamp(roughnessFactor * paveRough, .04, 1.);\n';
const reliefChunk = /* glsl */`
  vec2 paveBump = texture2D(paveNormal, pavePos / ${f(PAVEMENT.grain)}).xy * 2. - 1.;
  normal = normalize(normal + (paveBump.x * vPaveTX + paveBump.y * vPaveTZ) * paveRelief * paveTop);
`;

/**
 * Gives a standard material the pavement's surface: `kind` 'asphalt', 'concrete' or 'paint'. Chains any hook it
 * already has; works in the mesh's own frame (a field's batched meshes: the field's runway frame).
 */
export function makePaved(material, kind) {
  const previous = material.onBeforeCompile, { detail, normal } = pavementTextures();
  material.defines = { ...material.defines, [`PAVE_${kind.toUpperCase()}`]: 1 };
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.paveDetail = { value: detail }; shader.uniforms.paveNormal = { value: normal };
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${vertexChunk}`);
    shader.fragmentShader = varyings + fragmentHead + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colourChunk}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${roughnessChunk}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefChunk}`);
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => 'pavement:' + kind + ':' + key();
  material.userData.paved = kind;
  return material;
}
