// Farmland: the open lowland between the forest stands is divided into a
// patchwork of fields (ripe wheat, young green crops, maize, ploughed earth,
// hay, rapeseed and pasture) edged by hedgerows and farm lanes. The terrain
// shader paints it, so it costs no geometry and no draw calls.
//
// The land is cut into blocks (FIELD.block metres, turned to FIELD.angle, each
// row of blocks shifted) with a lane round each. Inside a block the fields lie
// in strips at the block's own slight turn: every strip has its own width and
// every field its own length. A field is farmed or left as meadow as a whole,
// from the same noise the forest stands grow from, so farms take the open land
// between the woods. fieldAt() is the shader's twin, used to keep trees out of
// the fields.
import { noise, hash } from './terrain.js';

export const FIELD = Object.freeze({
  angle: .42,             // radians: the blocks' axis, from east
  block: 1100,            // metres between lanes
  turn: .5,               // radians: the most a block's fields turn from its axis
  strip: [55, 85],        // a strip's width: least, plus up to
  length: [110, 220],     // a field's length: least, plus up to
  open: .47,              // farmed where the forest noise is below this
  altitude: [22, 1180],   // above the beaches, below the high pastures
  slope: [.035, .085],    // 1 - normal.y: full farmland on the flat, none past ~23°
});

const COS = Math.cos(FIELD.angle), SIN = Math.sin(FIELD.angle);

/** The broadest octave of the noise the regions' forest stands grow from (see buildForest), 0 to 1. */
export const openness = (x, z) => noise(x * .0011 + 3, z * .0011 + 7);

/** How fully ground of this slope (1 - normal.y) and height is farmed, 0 to 1. */
export function farmable(slope, height) {
  const s = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  return (1 - s(FIELD.slope[0], FIELD.slope[1], slope)) * s(FIELD.altitude[0], FIELD.altitude[0] + 14, height) * (1 - s(FIELD.altitude[1] - 120, FIELD.altitude[1], height));
}

/**
 * The field a ground point lies in: its block, strip and field, its crop and
 * tint (0 to 1), its centre, whether it is farmed, and the distances in metres
 * to the block's lane and to the field's sides and ends.
 */
export function fieldAt(x, z) {
  const a = COS * x + SIN * z, b = -SIN * x + COS * z;
  const bj = Math.floor(b / FIELD.block), shift = hash(bj, 7), au = a / FIELD.block + shift, bi = Math.floor(au);
  const lx = (au - bi - .5) * FIELD.block, lz = (b / FIELD.block - bj - .5) * FIELD.block;
  const turn = (hash(bi, bj) - .5) * FIELD.turn, ct = Math.cos(turn), st = Math.sin(turn);
  const u = ct * lx + st * lz, v = -st * lx + ct * lz;
  const width = FIELD.strip[0] + hash(bi + 13, bj + 29) * FIELD.strip[1], strip = Math.floor(v / width);
  const sx = bi * 97 + strip, sz = bj * 89;
  const length = FIELD.length[0] + hash(sx, sz + 5) * FIELD.length[1], offset = hash(sx, sz + 6);
  const along = u / length + offset, field = Math.floor(along);
  const crop = hash(bi * 1009 + field, bj * 1013 + strip), tint = hash(bi * 1009 + field + 59, bj * 1013 + strip + 887);
  // The field's centre, back in world metres.
  const uc = (field + .5 - offset) * length, vc = (strip + .5) * width;
  const ac = (bi + .5 - shift) * FIELD.block + ct * uc - st * vc, bc = (bj + .5) * FIELD.block + st * uc + ct * vc;
  const cx = COS * ac - SIN * bc, cz = SIN * ac + COS * bc;
  const fv = v / width - strip, fa = along - field;
  return {
    block: [bi, bj], strip, field, crop, tint, x: cx, z: cz, farmed: openness(cx, cz) < FIELD.open,
    lane: FIELD.block / 2 - Math.max(Math.abs(lx), Math.abs(lz)), side: Math.min(fv, 1 - fv) * width, end: Math.min(fa, 1 - fa) * length,
    sideHedge: hash(sx, sz + 7) >= .35, endHedge: tint >= .45,
  };
}

/**
 * True where a tree would stand inside a farmed field (not on its hedgerow or
 * lane). slope is a number or a function giving it, asked only when needed.
 */
export function inField(x, z, slope, height) {
  if (farmable(0, height) <= .25) return false;
  const f = fieldAt(x, z);
  return f.farmed && f.lane > 7 && f.side > 6 && f.end > 6 && farmable(typeof slope === 'function' ? slope() : slope, height) > .25;
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The GLSL twin of fieldAt and farmable; farmHash is terrain.js's hash, bit for
// bit. farmland() paints the point's field over the meadow colour.
export const farmlandShader = /* glsl */`
float farmHash(float x, float z) { uint h = uint(int(x)) * 374761393u + uint(int(z)) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h) / 4294967295.; }
float farmNoise(vec2 p) { vec2 i = floor(p), t = p - i, s = t * t * (3. - 2. * t); return mix(mix(farmHash(i.x, i.y), farmHash(i.x + 1., i.y), s.x), mix(farmHash(i.x, i.y + 1.), farmHash(i.x + 1., i.y + 1.), s.x), s.y); }
// 1 inside a band of half-width w around a border at distance d, thinned to its coverage once it is under a pixel.
float farmLine(float d, float w) { float fw = max(fwidth(d), 1e-3); return (1. - smoothstep(w - fw, w + fw, d)) * min(1., w / fw); }
vec3 farmland(vec3 meadow, vec2 p, float slope, float height, float grain) {
  float lie = (1. - smoothstep(${g(FIELD.slope[0])}, ${g(FIELD.slope[1])}, slope)) * smoothstep(${g(FIELD.altitude[0])}, ${g(FIELD.altitude[0] + 14)}, height) * (1. - smoothstep(${g(FIELD.altitude[1] - 120)}, ${g(FIELD.altitude[1])}, height));
  if (lie <= 0.) return meadow;
  const float BLOCK = ${g(FIELD.block)};
  float a = ${g(COS)} * p.x + ${g(SIN)} * p.y, b = ${g(-SIN)} * p.x + ${g(COS)} * p.y;
  float bj = floor(b / BLOCK), shift = farmHash(bj, 7.), au = a / BLOCK + shift, bi = floor(au);
  float lx = (au - bi - .5) * BLOCK, lz = (b / BLOCK - bj - .5) * BLOCK;
  float turn = (farmHash(bi, bj) - .5) * ${g(FIELD.turn)}, ct = cos(turn), st = sin(turn);
  float u = ct * lx + st * lz, v = -st * lx + ct * lz;
  float width = ${g(FIELD.strip[0])} + farmHash(bi + 13., bj + 29.) * ${g(FIELD.strip[1])}, strip = floor(v / width);
  float sx = bi * 97. + strip, sz = bj * 89.;
  float len = ${g(FIELD.length[0])} + farmHash(sx, sz + 5.) * ${g(FIELD.length[1])}, offset = farmHash(sx, sz + 6.);
  float along = u / len + offset, field = floor(along);
  float uc = (field + .5 - offset) * len, vc = (strip + .5) * width;
  float ac = (bi + .5 - shift) * BLOCK + ct * uc - st * vc, bc = (bj + .5) * BLOCK + st * uc + ct * vc;
  vec2 centre = vec2(${g(COS)} * ac - ${g(SIN)} * bc, ${g(SIN)} * ac + ${g(COS)} * bc);
  if (farmNoise(centre * .0011 + vec2(3., 7.)) >= ${g(FIELD.open)}) return meadow;
  float crop = farmHash(bi * 1009. + field, bj * 1013. + strip), tint = farmHash(bi * 1009. + field + 59., bj * 1013. + strip + 887.);
  vec3 col = crop < .16 ? meadow * vec3(1.1, 1.16, 1.04)                // pasture
    : crop < .32 ? vec3(.40, .33, .15)                                  // ripe wheat
    : crop < .46 ? vec3(.18, .27, .075)                                 // young green crop
    : crop < .58 ? vec3(.10, .175, .055)                                // maize
    : crop < .70 ? vec3(.215, .15, .085)                                // ploughed earth
    : crop < .82 ? vec3(.34, .32, .19)                                  // hay and stubble
    : crop < .88 ? vec3(.47, .42, .09)                                  // rapeseed
    : vec3(.27, .28, .13);                                              // fallow
  col *= .9 + tint * .18;
  // Hedgerows along the strips and some field ends; a pale lane round the block.
  float fv = v / width - strip, fa = along - field, laneDistance = BLOCK * .5 - max(abs(lx), abs(lz));
  float hedge = max(farmLine(min(fv, 1. - fv) * width, 2.6) * step(.35, farmHash(sx, sz + 7.)), farmLine(min(fa, 1. - fa) * len, 2.4) * step(.45, tint));
  hedge = max(hedge, farmLine(laneDistance - 3.2, 2.2));
#ifdef FARMLAND_DETAIL
  // Uneven growth, furrows or drill rows along the strip (faded out before they shimmer), gaps in the hedges.
  col *= .86 + grain * .24;
  col *= 1. - (sin(u * (tint < .5 ? 1.3 : .6)) * .5 + .5) * (1. - smoothstep(.7, 2.2, fwidth(u))) * (crop < .16 ? .03 : .12);
  hedge *= smoothstep(.1, .2, fract(dot(p, vec2(.0193, .0151)) + tint));
#endif
  col = mix(col, vec3(.055, .1, .038), hedge * .85);
  col = mix(col, vec3(.33, .31, .25), farmLine(laneDistance, 2.2) * .9);
  return mix(meadow, col, lie);
}
`;
