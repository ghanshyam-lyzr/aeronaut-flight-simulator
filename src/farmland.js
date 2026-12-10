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
import { borealAt } from './boreal.js';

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
    block: [bi, bj], strip, field, crop, tint, x: cx, z: cz, farmed: openness(cx, cz) < FIELD.open && borealAt(cx, cz) < .5,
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

// Treelines: trees stand along the hedgerows the shader draws and line the farm
// lanes, a tree every HEDGEROW.spacing metres or so with gaps between groups.
export const HEDGEROW = Object.freeze({ spacing: 21, inset: 4.5, keep: .62, rows: .5, lanes: .35 });

/**
 * Where hedgerow and lane trees stand within the square [x0, x0 + size) ×
 * [z0, z0 + size): [x, z] each, only beside farmed fields, the same every call.
 * Yields one block's spots at a time, so a caller can spread the work over
 * frames. Every point belongs to exactly one square, so neighbouring squares
 * never plant the same tree twice.
 */
export function* hedgerowSpots(x0, z0, size) {
  const B = FIELD.block, corners = [[x0, z0], [x0 + size, z0], [x0, z0 + size], [x0 + size, z0 + size]];
  const as = corners.map(([x, z]) => COS * x + SIN * z), bs = corners.map(([x, z]) => -SIN * x + COS * z);
  const keepIn = (x, z) => x >= x0 && x < x0 + size && z >= z0 && z < z0 + size;
  for (let bj = Math.floor(Math.min(...bs) / B); bj <= Math.floor(Math.max(...bs) / B); bj++) {
    const shift = hash(bj, 7);
    for (let bi = Math.floor(Math.min(...as) / B + shift); bi <= Math.floor(Math.max(...as) / B + shift); bi++) {
      const spots = [], turn = (hash(bi, bj) - .5) * FIELD.turn, ct = Math.cos(turn), st = Math.sin(turn);
      const width = FIELD.strip[0] + hash(bi + 13, bj + 29) * FIELD.strip[1], ac = (bi + .5 - shift) * B, bc = (bj + .5) * B, edge = B / 2 - HEDGEROW.inset;
      const world = (lx, lz) => { const a = ac + lx, b = bc + lz; return [COS * a - SIN * b, SIN * a + COS * b]; };
      // A lane tree on farmed ground, checked last as the dearest test.
      const plant = (lx, lz, salt) => {
        if (Math.abs(lx) > edge || Math.abs(lz) > edge) return;
        const [x, z] = world(lx, lz);
        if (keepIn(x, z) && hash(Math.floor(x * 4) + salt, Math.floor(z * 4)) < HEDGEROW.keep && fieldAt(x, z).farmed) spots.push([x, z]);
      };
      // Along the strips: a tree on a border where the shader draws a hedge on either side.
      // The across-strip direction in world metres, to look a step into each strip.
      const nx = COS * -st - SIN * ct, nz = SIN * -st + COS * ct;
      for (let k = Math.ceil(-edge * 1.42 / width); k * width < edge * 1.42; k++) {
        const v = k * width;
        if (hash(bi * 53 + k, bj * 59 + 3) >= HEDGEROW.rows) continue;
        for (let u = -edge * 1.42; u < edge * 1.42; u += HEDGEROW.spacing) {
          const jitter = (hash(bi * 31 + k, Math.floor(u)) - .5) * HEDGEROW.spacing * .6, uu = u + jitter;
          const lx = ct * uu - st * v, lz = st * uu + ct * v;
          if (Math.abs(lx) > edge || Math.abs(lz) > edge) continue;
          const [x, z] = world(lx, lz);
          if (!keepIn(x, z)) continue;
          // The cheap draw first: fieldAt is most of the planting's cost.
          if (hash(Math.floor(x * 4), Math.floor(z * 4)) >= HEDGEROW.keep) continue;
          const hedged = side => { const f = fieldAt(x + nx * side, z + nz * side); return f.farmed && f.sideHedge && f.side < 2.6; };
          if (hedged(1.5) || hedged(-1.5)) spots.push([x, z]);
        }
      }
      // Lanes: some of a block's four sides are lined, just inside the lane.
      for (let side = 0; side < 4; side++) {
        if (hash(bi * 4 + side, bj + 211) >= HEDGEROW.lanes) continue;
        for (let t = -edge; t < edge; t += HEDGEROW.spacing) {
          const along = t + (hash(bi * 5 + side, Math.floor(t) + 977) - .5) * HEDGEROW.spacing * .5;
          const [lx, lz] = side === 0 ? [along, -edge] : side === 1 ? [along, edge] : side === 2 ? [-edge, along] : [edge, along];
          plant(lx, lz, 5);
        }
      }
      yield spots;
    }
  }
}

// Orchards: the fallow fields (crop .88 and up) are planted as orchards, a
// tree every ORCHARD.along metres in rows ORCHARD.across apart, squared to the
// field and kept ORCHARD.margin in from its hedges.
export const ORCHARD = Object.freeze({ crop: .88, along: 9, across: 10, margin: 7 });

/**
 * The orchard trees within the square [x0, x0 + size) × [z0, z0 + size): [x, z]
 * each, in the farmed fallow fields, the same every call. Yields one block's
 * trees at a time; every tree belongs to exactly one square.
 */
export function* orchardSpots(x0, z0, size) {
  const B = FIELD.block, corners = [[x0, z0], [x0 + size, z0], [x0, z0 + size], [x0 + size, z0 + size]];
  const as = corners.map(([x, z]) => COS * x + SIN * z), bs = corners.map(([x, z]) => -SIN * x + COS * z), reach = B * .71;
  for (let bj = Math.floor(Math.min(...bs) / B); bj <= Math.floor(Math.max(...bs) / B); bj++) {
    const shift = hash(bj, 7);
    for (let bi = Math.floor(Math.min(...as) / B + shift); bi <= Math.floor(Math.max(...as) / B + shift); bi++) {
      const spots = [], turn = (hash(bi, bj) - .5) * FIELD.turn, ct = Math.cos(turn), st = Math.sin(turn);
      const width = FIELD.strip[0] + hash(bi + 13, bj + 29) * FIELD.strip[1], ac = (bi + .5 - shift) * B, bc = (bj + .5) * B, edge = B / 2 - 8;
      const world = (u, v) => { const a = ac + ct * u - st * v, b = bc + st * u + ct * v; return [COS * a - SIN * b, SIN * a + COS * b]; };
      for (let strip = Math.floor(-reach / width); strip * width < reach; strip++) {
        const sx = bi * 97 + strip, sz = bj * 89, length = FIELD.length[0] + hash(sx, sz + 5) * FIELD.length[1], offset = hash(sx, sz + 6);
        for (let field = Math.floor(-reach / length + offset); (field - offset) * length < reach; field++) {
          if (hash(bi * 1009 + field, bj * 1013 + strip) < ORCHARD.crop) continue;
          const [cx, cz] = world((field + .5 - offset) * length, (strip + .5) * width);
          if (openness(cx, cz) >= FIELD.open) continue;
          for (let u = (field - offset) * length + ORCHARD.margin; u < (field + 1 - offset) * length - ORCHARD.margin; u += ORCHARD.along) {
            for (let v = strip * width + ORCHARD.margin; v < (strip + 1) * width - ORCHARD.margin; v += ORCHARD.across) {
              const lx = ct * u - st * v, lz = st * u + ct * v;
              if (Math.abs(lx) > edge || Math.abs(lz) > edge) continue;
              const [x, z] = world(u, v);
              if (x >= x0 && x < x0 + size && z >= z0 && z < z0 + size) spots.push([x, z]);
            }
          }
        }
      }
      yield spots;
    }
  }
}

// Farmsteads: about FARMSTEAD.share of the blocks of fields have a farm by one
// corner, FARMSTEAD.inset metres in from the lanes, its buildings squared to
// the block's fields.
export const FARMSTEAD = Object.freeze({ share: .45, inset: 48 });

/**
 * The farmstead sites within [minX, maxX) × [minZ, maxZ): { x, z, angle, seed }
 * each, angle the fields' long axis (radians from +x towards +z), seed 0 to 1.
 * Only blocks whose field at the site is farmed have one; the caller checks the ground.
 */
export function farmsteadSites(minX, minZ, maxX, maxZ) {
  const B = FIELD.block, sites = [], corners = [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ]];
  const as = corners.map(([x, z]) => COS * x + SIN * z), bs = corners.map(([x, z]) => -SIN * x + COS * z);
  for (let bj = Math.floor(Math.min(...bs) / B); bj <= Math.floor(Math.max(...bs) / B); bj++) {
    const shift = hash(bj, 7);
    for (let bi = Math.floor(Math.min(...as) / B + shift); bi <= Math.floor(Math.max(...as) / B + shift); bi++) {
      const seed = hash(bi + 503, bj + 509);
      if (seed >= FARMSTEAD.share) continue;
      const corner = Math.floor(hash(bi + 521, bj + 523) * 4), r = B / 2 - FARMSTEAD.inset;
      const lx = corner & 1 ? r : -r, lz = corner & 2 ? r : -r, a = (bi + .5 - shift) * B + lx, b = (bj + .5) * B + lz;
      const x = COS * a - SIN * b, z = SIN * a + COS * b;
      if (x < minX || x >= maxX || z < minZ || z >= maxZ || !fieldAt(x, z).farmed) continue;
      sites.push({ x, z, angle: FIELD.angle + (hash(bi, bj) - .5) * FIELD.turn, seed: seed / FARMSTEAD.share });
    }
  }
  return sites;
}

const g = n => Number.isInteger(n) ? `${n}.` : String(n);

// The GLSL twin of fieldAt and farmable (it needs boreal.js's mask before it); farmHash is terrain.js's hash, bit for
// bit. farmland() paints the point's field over the meadow colour.
export const farmlandShader = /* glsl */`
float farmHash(float x, float z) { uint h = uint(int(x)) * 374761393u + uint(int(z)) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; return float(h) / 4294967295.; }
float farmNoise(vec2 p) { vec2 i = floor(p), t = p - i, s = t * t * (3. - 2. * t); return mix(mix(farmHash(i.x, i.y), farmHash(i.x + 1., i.y), s.x), mix(farmHash(i.x, i.y + 1.), farmHash(i.x + 1., i.y + 1.), s.x), s.y); }
// 1 inside a band of half-width w around a border at distance d, thinned to its coverage once it is under a pixel.
float farmLine(float d, float w) { float fw = max(fwidth(d), 1e-3); return (1. - smoothstep(w - fw, w + fw, d)) * min(1., w / fw); }
// How much of a point is a cultivated crop (not pasture or orchard), for the terrain's grass texture to stand back.
float farmCrop = 0.;
// A crop's rows: a 0-1 wave across them, settling to its average once a row is under a pixel.
float cropRows(float c, float spacing) { return mix(sin(c * 6.2832 / spacing) * .5 + .5, .5, smoothstep(.2, .5, fwidth(c) / spacing)); }
// Broad bands, as a mower leaves them: nearly square, softened to their average when they get small.
float cropBands(float c, float period) { return mix(clamp(sin(c * 6.2832 / period) * 3., -1., 1.) * .5 + .5, .5, smoothstep(.15, .4, fwidth(c) / period)); }
/**
 * A field's surface as it is seen from the air: drill rows along the strip, turned across it on the
 * headlands at the field's ends where the tractor turns; tramlines (the paired wheel tracks the sprayer
 * follows) through the cereals and rape; ploughed furrows; a mown meadow's light and dark swaths and the
 * windrows of cut hay or straw; uneven growth and a grass margin round the edge. along/back are metres
 * from the field's two ends, side the metres to its nearer side.
 */
vec3 cropTexture(vec3 col, vec3 meadow, vec2 p, float u, float v, float along, float back, float side, float crop, float tint, float grain) {
  float ends = min(along, back), headland = 1. - smoothstep(9.5, 10.5, ends);
  float rowsAlong = mix(v, u, headland);
  vec3 soil = vec3(.2, .145, .085) * (.9 + tint * .2);
  // Tramlines every 18 or 24 m across the strip, each a pair of tracks 1.8 m apart, kept off the headland.
  float tramSpacing = tint < .5 ? 18. : 24., tv = abs(fract(v / tramSpacing + tint) - .5) * tramSpacing;
  float tram = farmLine(abs(tv - .9), .3) * (1. - headland);
  // The passes of the drill or the plough, a little lighter and darker in turn, still there from a few hundred metres up.
  float passes = cropBands(rowsAlong + tint * 40., tint < .5 ? 12. : 16.) - .5;
  float drift = farmNoise(p * .021 + vec2(tint * 61., crop * 37.)), fine = farmNoise(p * .11 + tint * 13.);
  if (crop < .16) {
    // Pasture: a third mown in broad stripes, the rest grazed, with darker tussocks.
    if (tint > .66) col *= .93 + cropBands(rowsAlong, 11.) * .14;
    col *= .92 + fine * .14;
  } else if (crop < .32) {
    // Ripe wheat: wind and ripeness in soft drifts, the headland trodden paler, tramlines darker.
    col *= .86 + drift * .26 + (cropRows(rowsAlong, .9) - .5) * .06;
    col = mix(col, col * vec3(1.08, 1.04, .96), headland * .5);
    col *= 1. + passes * .1;
    col = mix(col, col * vec3(.48, .54, .6), tram);
  } else if (crop < .46) {
    // Young cereal: drill rows over bare soil, thin patches, tramlines down to the soil.
    col = mix(col, soil, (cropRows(rowsAlong, 1.4) * .28 + smoothstep(.62, .85, drift) * .35) * (.7 + fine * .3));
    col *= 1. + passes * .14;
    col = mix(col, soil * 1.05, tram * .9);
  } else if (crop < .58) {
    // Maize: tall dark rows with the soil showing between them.
    float r = cropRows(rowsAlong, 1.5);
    col = mix(soil * .9, col * (1.05 + drift * .2), .55 + r * .45) * (1. + passes * .12);
  } else if (crop < .70) {
    // Ploughed: deep furrows, turned across the headlands; harrowed fields finer and paler, damp hollows darker.
    float furrows = cropRows(rowsAlong, tint < .55 ? 1.2 : .6);
    col *= (tint < .55 ? .68 : .82) + furrows * (tint < .55 ? .6 : .32);
    col *= (.84 + drift * .28) * (1. + passes * .16);
    col = mix(col, col * vec3(1.15, 1.12, 1.08), smoothstep(.6, .9, fine) * .3);
  } else if (crop < .82) {
    if (tint < .5) {
      // Mown hay: the swaths in alternating light and dark, a windrow of cut grass down each.
      col = mix(meadow * vec3(1.25, 1.2, .95), col, .35) * (.86 + cropBands(rowsAlong, 7.) * .24);
      float row = abs(fract(v / 7. + .25) - .5) * 7.;
      col = mix(col, vec3(.42, .42, .2), farmLine(row, .6) * (1. - headland) * .7);
    } else {
      // Stubble: pale straw in fine lines, with the straw raked into windrows.
      col *= .92 + cropRows(rowsAlong, .35) * .1 + drift * .1;
      float row = abs(fract(v / 9. + tint) - .5) * 9.;
      col = mix(col, vec3(.55, .49, .3), farmLine(row, .75) * (1. - headland) * .85);
    }
  } else if (crop < .88) {
    // Rape in flower: bright yellow over green, greener where it flowers late, dark tramlines.
    col = mix(col, vec3(.2, .3, .08), smoothstep(.55, .85, drift) * .45 + fine * .08);
    col *= 1. + passes * .08;
    col = mix(col, vec3(.13, .2, .06), tram * .9);
  }
  // An unploughed grass margin round the edge.
  float margin = (1. - smoothstep(1.4, 2.2, min(ends, side))) * step(.16, crop) * step(crop, .88);
  return mix(col, meadow * (.9 + grain * .2), margin * .85);
}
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
  // The Mille Lacs are left to the forest (boreal.js).
  if (farmNoise(centre * .0011 + vec2(3., 7.)) >= ${g(FIELD.open)} || borealAt(centre) >= .5) return meadow;
  float crop = farmHash(bi * 1009. + field, bj * 1013. + strip), tint = farmHash(bi * 1009. + field + 59., bj * 1013. + strip + 887.);
  vec3 col = crop < .16 ? meadow * vec3(1.1, 1.16, 1.04)                // pasture
    : crop < .32 ? vec3(.40, .33, .15)                                  // ripe wheat
    : crop < .46 ? vec3(.18, .27, .075)                                 // young green crop
    : crop < .58 ? vec3(.10, .175, .055)                                // maize
    : crop < .70 ? vec3(.215, .15, .085)                                // ploughed earth
    : crop < .82 ? vec3(.34, .32, .19)                                  // hay and stubble
    : crop < .88 ? vec3(.56, .48, .07)                                  // rapeseed
    : vec3(.27, .28, .13);                                              // fallow
  col *= .9 + tint * .18;
  // Hedgerows along the strips and some field ends; a pale lane round the block.
  float fv = v / width - strip, fa = along - field, laneDistance = BLOCK * .5 - max(abs(lx), abs(lz));
  float hedge = max(farmLine(min(fv, 1. - fv) * width, 2.6) * step(.35, farmHash(sx, sz + 7.)), farmLine(min(fa, 1. - fa) * len, 2.4) * step(.45, tint));
  hedge = max(hedge, farmLine(laneDistance - 3.2, 2.2));
  farmCrop = crop >= .16 && crop < .88 ? lie : 0.;
#ifdef FARMLAND_DETAIL
  col = cropTexture(col, meadow, p, u, v, fa * len, len - fa * len, min(fv, 1. - fv) * width, crop, tint, grain);
  hedge *= smoothstep(.1, .2, fract(dot(p, vec2(.0193, .0151)) + tint));
#endif
  col = mix(col, vec3(.055, .1, .038), hedge * .85);
  col = mix(col, vec3(.33, .31, .25), farmLine(laneDistance, 2.2) * .9);
  return mix(meadow, col, lie);
}
`;
