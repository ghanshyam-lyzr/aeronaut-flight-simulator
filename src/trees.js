// Trees with real foliage: every tree is a few crossed, alpha-tested cards
// carrying a painted image of a tree, picked from an atlas of species. The
// atlas is painted once at load, leaf by leaf and needle by needle, from a
// fixed seed: eight conifers (fir, spruce, larch and pine, two of each) along
// its top half, four broadleaves (oak, beech, birch and lime) along its bottom.
// The vertex shader picks each tree's species from its position, so a stand is
// a mix and every tree keeps its species on every visit.
import * as THREE from 'three';
import { borealMaskShader } from './boreal.js';

export const ATLAS = Object.freeze({
  width: 2048, height: 1280,
  conifers: ['fir', 'spruce', 'larch', 'pine', 'fir', 'spruce', 'larch', 'pine'],   // 256 x 512 side cells, rows 0-512
  broadleaves: ['oak', 'beech', 'birch', 'lime'],                                       // 512 x 512 side cells, rows 512-1024
  tops: ['fir', 'spruce', 'larch', 'pine', 'oak', 'beech', 'birch', 'lime'],           // 256 x 256 cells from above, rows 1024-1280
});
// Where each part of the atlas lies in v (the canvas is flipped: its top row is v = 1).
const V = { conifer: [.6, 1], broadleaf: [.2, .6], tops: [0, .2] };
/** Card sizes in metres: a conifer card is twice as tall as wide, a broadleaf's square, both from the ground up. */
export const CARD = Object.freeze({ conifer: { width: 13, height: 26 }, broadleaf: { width: 19, height: 19 } });
/** The crown seen from above: a level card at `y` of the height, `reach` of the width across. */
export const CROWN = Object.freeze({ conifer: { y: .3, reach: .82 }, broadleaf: { y: .6, reach: 1.05 } });
/** What the `card` attribute tells the shader each vertex is. */
export const CARDS = Object.freeze({ coniferSide: 0, broadleafSide: 1, coniferTop: 2, broadleafTop: 3 });

/**
 * A tree of `cards` vertical cards crossed about its trunk, each `steps` quads
 * across and up, and a level card through the crown for the view from above.
 * Its uv's y spans the part of the atlas its kind is painted in; its x spans one
 * cell, which the shader shifts to the tree's species. Normals lean out from the
 * crown's middle, so the cards shade like a rounded crown rather than as boards.
 */
export function cardTree(kind, cards, steps = 2) {
  const { width, height } = CARD[kind], half = width / 2, [v0, v1] = V[kind], side = kind === 'conifer' ? CARDS.coniferSide : CARDS.broadleafSide;
  const positions = [], normals = [], uvs = [], colors = [], kinds = [], index = [];
  for (let c = 0; c < cards; c++) {
    const a = c * Math.PI / cards, dx = Math.cos(a), dz = Math.sin(a), base = positions.length / 3;
    // Columns of vertices across the card (edges and, near the camera, the trunk line) and rows up it.
    for (let row = 0; row <= steps; row++) for (let col = 0; col <= steps; col++) {
      const s = col / steps, t = row / steps, across = (s - .5) * width, y = t * height;
      positions.push(dx * across, y, dz * across);
      const out = new THREE.Vector3(dx * across / half, (t - .45) * 1.2, dz * across / half);
      // Where the card faces the viewer the leaves face up and out; the edges face sideways.
      if (out.lengthSq() < .05) out.set(0, 1, 0);
      // Biased well up, so a card seen edge-on still catches the sky's light rather than going black.
      out.normalize(); normals.push(out.x * .6, Math.max(out.y, -.3) + .9, out.z * .6);
      uvs.push(s, v0 + (v1 - v0) * t); colors.push(1, 1, 1); kinds.push(side);
    }
    for (let row = 0; row < steps; row++) for (let col = 0; col < steps; col++) {
      const i = base + row * (steps + 1) + col;
      index.push(i, i + 1, i + steps + 2, i, i + steps + 2, i + steps + 1);
    }
  }
  // The crown from above: a level card through it, so woods look full from the air.
  const { y, reach } = CROWN[kind], r = width * reach / 2, base = positions.length / 3;
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    positions.push((u - .5) * 2 * r, height * y, (v - .5) * 2 * r); normals.push(0, 1, 0);
    uvs.push(u, v); colors.push(1, 1, 1); kinds.push(kind === 'conifer' ? CARDS.coniferTop : CARDS.broadleafTop);
  }
  index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('card', new THREE.Float32BufferAttribute(kinds, 1));
  g.setIndex(index);
  g.normalizeNormals();
  return g;
}

// A small seeded generator for the painting, so the atlas is the same every load.
function painter(seed) {
  let s = seed | 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}
const rgb = (r, g, b, k = 1) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;

/** A conifer in the cell at (x0, y0), 256 wide and 512 tall. */
function paintConifer(c, x0, y0, species, seed) {
  const rand = painter(seed), W = 256, H = 512, cx = x0 + W / 2, ground = y0 + H - 6;
  const look = {
    fir: { top: y0 + 18, crownBase: .9, reach: 116, color: [34, 70, 38], tiers: 46, droop: .25, density: 1 },
    spruce: { top: y0 + 10, crownBase: .94, reach: 104, color: [26, 58, 40], tiers: 52, droop: .55, density: 1.1 },
    larch: { top: y0 + 22, crownBase: .82, reach: 98, color: [92, 128, 52], tiers: 34, droop: .35, density: .6 },
    pine: { top: y0 + 40, crownBase: .42, reach: 112, color: [44, 78, 40], tiers: 0, droop: 0, density: 1 },
  }[species];
  // The trunk, darker on its shaded side.
  const trunkTop = species === 'pine' ? look.top + 60 : look.top + 30;
  c.fillStyle = species === 'pine' ? rgb(120, 72, 48) : rgb(78, 58, 44);
  c.beginPath(); c.moveTo(cx - 7, ground); c.lineTo(cx - 1.5, trunkTop); c.lineTo(cx + 1.5, trunkTop); c.lineTo(cx + 7, ground); c.fill();
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(cx + 1, trunkTop, 5, ground - trunkTop);
  const needles = (x, y, length, angle, k, count) => {
    for (let n = 0; n < count; n++) {
      const t = rand(), px = x + Math.cos(angle) * length * t, py = y + Math.sin(angle) * length * t;
      const l = 5 + rand() * 7, a = angle + (rand() - .5) * 1.6 + .5;
      const lit = k * (.75 + rand() * .45);
      c.strokeStyle = rgb(...look.color, lit); c.lineWidth = 1.6 + rand() * 1.4;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); c.stroke();
    }
  };
  if (species === 'pine') {
    // An umbrella crown of clumps high on a bare trunk.
    for (let k = 0; k < 26; k++) {
      const t = rand(), y = look.top + 20 + t * (H * look.crownBase - 40), spread = look.reach * (.3 + .55 * Math.sin(Math.PI * Math.min(1, t * 1.2)));
      const x = cx + (rand() - .5) * 2 * spread, r = 34 + rand() * 26, light = 1.1 - t * .45;
      for (let n = 0; n < 280; n++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .7;
        const shade = light * (1.15 - (py - (y - r)) / (2 * r) * .5);
        c.strokeStyle = rgb(...look.color, shade * (.8 + rand() * .4)); c.lineWidth = 2;
        const na = rand() * Math.PI * 2; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * 6, py + Math.sin(na) * 6); c.stroke();
      }
    }
    return;
  }
  // Tiers of branches from the base of the crown to the leader, each drooping and shorter towards the top.
  const crownBottom = y0 + H * look.crownBase;
  for (let i = 0; i < look.tiers; i++) {
    const t = i / (look.tiers - 1), y = crownBottom - t * (crownBottom - look.top), reach = look.reach * Math.pow(1 - t, .85) + 6;
    const light = .6 + t * .55;
    for (const side of [-1, 1]) {
      const angle = side < 0 ? Math.PI - look.droop : look.droop, length = reach * (.8 + rand() * .3);
      needles(cx, y, length, angle, light * (side < 0 ? 1.05 : .9), Math.round(reach * .9 * look.density));
    }
  }
  // The leader.
  needles(cx, look.top + 4, 26, -Math.PI / 2, 1.2, 30);
}

/** A broadleaf in the cell at (x0, y0), 512 square: a trunk and boughs under a crown of leaf clumps. */
function paintBroadleaf(c, x0, y0, species, seed) {
  const rand = painter(seed), S = 512, cx = x0 + S / 2, ground = y0 + S - 6;
  const look = {
    oak: { crown: [216, 178], centre: .4, color: [58, 86, 32], clumps: 34, trunk: [86, 70, 54], leaf: 7 },
    beech: { crown: [200, 190], centre: .4, color: [66, 104, 38], clumps: 36, trunk: [120, 112, 100], leaf: 6.5 },
    birch: { crown: [130, 200], centre: .4, color: [104, 140, 52], clumps: 30, trunk: [228, 224, 214], leaf: 5 },
    lime: { crown: [180, 205], centre: .42, color: [72, 112, 40], clumps: 34, trunk: [92, 80, 66], leaf: 6.5 },
  }[species];
  const [rx, ry] = look.crown, cy = y0 + S * look.centre;
  // Trunk and boughs reaching up into the crown.
  c.strokeStyle = rgb(...look.trunk); c.lineCap = 'round';
  c.lineWidth = species === 'birch' ? 10 : 18;
  c.beginPath(); c.moveTo(cx, ground); c.lineTo(cx, cy + ry * .2); c.stroke();
  for (let b = 0; b < 5; b++) {
    const a = -Math.PI / 2 + (b - 2) * .45 + (rand() - .5) * .2, length = ry * (.55 + rand() * .35);
    c.lineWidth = species === 'birch' ? 5 : 9;
    c.beginPath(); c.moveTo(cx, cy + ry * .35); c.lineTo(cx + Math.cos(a) * length, cy + ry * .35 + Math.sin(a) * length); c.stroke();
  }
  if (species === 'birch') {
    // Black marks on the white bark.
    c.fillStyle = 'rgba(30,28,26,.85)';
    for (let k = 0; k < 14; k++) c.fillRect(cx - 5 + rand() * 4, cy + ry * .3 + rand() * (ground - cy - ry * .3), 4 + rand() * 6, 2);
  }
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(cx + 2, cy + ry * .2, 7, ground - cy - ry * .2);
  // The crown: clumps of leaves inside its outline, lit from the upper left, the underside in shade.
  const clumps = [];
  for (let k = 0; k < look.clumps; k++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * .82;
    clumps.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, (.24 + rand() * .2) * Math.min(rx, ry)]);
  }
  clumps.sort((p, q) => q[1] - p[1]);   // lower clumps first, so the sunlit top sits over them
  for (const [x, y, r] of clumps) {
    const height = 1 - (y - (cy - ry)) / (2 * ry);
    for (let n = 0; n < 150; n++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const toward = (-Math.cos(a) * .6 - Math.sin(a) * .8) * d / r;   // the clump's sunward side
      const shade = (.62 + height * .45 + toward * .25) * (.85 + rand() * .3);
      c.fillStyle = rgb(...look.color, shade);
      const l = look.leaf * (.7 + rand() * .6);
      c.beginPath(); c.ellipse(px, py, l, l * .62, rand() * Math.PI, 0, Math.PI * 2); c.fill();
    }
  }
}

/** A conifer from above in the 256 square cell at (x0, y0): branches radiating from the leader. */
function paintConiferTop(c, x0, y0, species, seed) {
  const rand = painter(seed), cx = x0 + 128, cy = y0 + 128;
  const color = { fir: [34, 70, 38], spruce: [26, 58, 40], larch: [92, 128, 52], pine: [44, 78, 40] }[species];
  const reach = species === 'pine' ? 108 : species === 'larch' ? 96 : 112, branches = species === 'larch' ? 26 : 40;
  if (species === 'pine') {
    // An umbrella of needle clumps.
    for (let k = 0; k < 22; k++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * reach * .7, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, r = 22 + rand() * 18;
      for (let n = 0; n < 160; n++) {
        const b = rand() * Math.PI * 2, e = Math.sqrt(rand()) * r, px = x + Math.cos(b) * e, py = y + Math.sin(b) * e;
        const lit = .8 + (-Math.cos(b) * .5 - Math.sin(b) * .5) * e / r * .35 + rand() * .2;
        c.strokeStyle = rgb(...color, lit); c.lineWidth = 2;
        const na = rand() * Math.PI * 2; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * 6, py + Math.sin(na) * 6); c.stroke();
      }
    }
    return;
  }
  for (let k = 0; k < branches; k++) {
    const a = k / branches * Math.PI * 2 + rand() * .2, length = reach * (.55 + rand() * .45);
    for (let n = 0; n < 70; n++) {
      const t = rand(), px = cx + Math.cos(a) * length * t, py = cy + Math.sin(a) * length * t;
      // Lit towards the sun (upper left), darker down into the crown's middle.
      const lit = (.7 + t * .35) * (.85 + (-Math.cos(a) - Math.sin(a)) * .12) * (.85 + rand() * .3);
      c.strokeStyle = rgb(...color, lit); c.lineWidth = 1.5 + rand() * 1.2;
      const na = a + (rand() - .5) * 1.8, l = 5 + rand() * 6;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * l, py + Math.sin(na) * l); c.stroke();
    }
  }
}

/** A broadleaf from above in the 256 square cell at (x0, y0): a round crown of leaf clumps. */
function paintBroadleafTop(c, x0, y0, species, seed) {
  const rand = painter(seed), cx = x0 + 128, cy = y0 + 128;
  const color = { oak: [58, 86, 32], beech: [66, 104, 38], birch: [104, 140, 52], lime: [72, 112, 40] }[species];
  const reach = species === 'birch' ? 92 : 114, leaf = species === 'birch' ? 3 : 4;
  const clumps = [];
  for (let k = 0; k < 30; k++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * reach * .78; clumps.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, (.22 + rand() * .16) * reach]); }
  // Clumps on the shaded side first, so the sunlit ones lie over them.
  clumps.sort((p, q) => (q[0] + q[1]) - (p[0] + p[1]));
  for (const [x, y, r] of clumps) {
    for (let n = 0; n < 130; n++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const toward = (-Math.cos(a) - Math.sin(a)) * .7 * d / r, rim = Math.hypot(px - cx, py - cy) / reach;
      c.fillStyle = rgb(...color, (.78 + toward * .3 - rim * .15) * (.85 + rand() * .3));
      const l = leaf * (.7 + rand() * .6);
      c.beginPath(); c.ellipse(px, py, l, l * .62, rand() * Math.PI, 0, Math.PI * 2); c.fill();
    }
  }
}

/** The atlas painted on `canvas` (a new page canvas, or an OffscreenCanvas in a worker), returned. */
export function paintTreeAtlas(canvas = document.createElement('canvas')) {
  canvas.width = ATLAS.width; canvas.height = ATLAS.height;
  const c = canvas.getContext('2d');
  ATLAS.conifers.forEach((species, k) => paintConifer(c, k * 256, 0, species, 1031 + k * 97));
  ATLAS.broadleaves.forEach((species, k) => paintBroadleaf(c, k * 512, 512, species, 2087 + k * 89));
  ATLAS.tops.forEach((species, k) => (k < 4 ? paintConiferTop : paintBroadleafTop)(c, k * 256, 1024, species, 3109 + k * 71));
  return canvas;
}

/** The atlas's cells, [x, y, width, height] each. */
export const atlasCells = () => [
  ...ATLAS.conifers.map((_, k) => [k * 256, 0, 256, 512]),
  ...ATLAS.broadleaves.map((_, k) => [k * 512, 512, 512, 512]),
  ...ATLAS.tops.map((_, k) => [k * 256, 1024, 256, 256]),
];

/**
 * Gives the clear pixels of each cell of RGBA pixels the cell's average leaf
 * colour, leaving them clear. Filtering and mipmaps then blend a leaf's edge
 * with foliage rather than with black, which outlined cut-out leaves in dark
 * and turned a whole tree seen edge-on or far off into a dark smudge.
 */
export function bleed(data, width, cells) {
  for (const [x0, y0, w, h] of cells) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const k = (y * width + x) * 4, a = data[k + 3] / 255;
      r += data[k] * a; g += data[k + 1] * a; b += data[k + 2] * a; n += a;
    }
    if (!n) continue;
    r /= n; g /= n; b /= n;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const k = (y * width + x) * 4;
      if (data[k + 3] === 0) { data[k] = r; data[k + 1] = g; data[k + 2] = b; }
    }
  }
  return data;
}

/**
 * A painted canvas as a mipmapped colour texture, its clear pixels bled (a
 * canvas cannot keep colour in a clear pixel, so the pixels go up as data).
 */
export function bledTexture(canvas, cells, renderer) {
  return pixelTexture(bledPixels(canvas, cells), canvas.width, canvas.height, renderer);
}

/** A painted canvas's RGBA pixels, its clear pixels bled (see bleed). */
export const bledPixels = (canvas, cells) => bleed(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, cells);

/** RGBA `pixels` (bled) as a mipmapped colour texture. */
function pixelTexture(pixels, width, height, renderer) {
  const texture = new THREE.DataTexture(pixels, width, height);
  Object.assign(texture, { flipY: true, generateMipmaps: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace });
  texture.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
  texture.needsUpdate = true;
  return texture;
}

/** The atlas's bled RGBA pixels, painted on `canvas` (an OffscreenCanvas in tree-atlas-worker.js). */
export const treeAtlasPixels = canvas => bledPixels(paintTreeAtlas(canvas), atlasCells());

/**
 * The atlas as a texture for the tree material, painted now; or, given `pixels`,
 * from those: all zeros leave every tree clear (cut out) until fillTreeAtlas.
 */
export function treeAtlasTexture(renderer, pixels = treeAtlasPixels()) {
  return pixelTexture(pixels, ATLAS.width, ATLAS.height, renderer);
}

/** Puts the painted atlas `pixels` (treeAtlasPixels) into a texture made by treeAtlasTexture. */
export function fillTreeAtlas(texture, pixels) {
  texture.image.data.set(pixels);
  texture.needsUpdate = true;
}

/** Clear pixels the size of the atlas, for treeAtlasTexture while the atlas is painted elsewhere. */
export const clearTreeAtlas = () => new Uint8ClampedArray(ATLAS.width * ATLAS.height * 4);

/**
 * Teaches a tree material the atlas: each instance picks its species from a
 * hash of its position, weighted by its height (pine and fir low, spruce and
 * larch high; oak and lime in the valleys, beech on the slopes, birch higher
 * up), and its cards read that species' cell: a side view, or the view from
 * above for the crown card.
 */
export function speciesShader(shader) {
  // Crossed cards are seen from both sides: keep their rounded normals rather than flipping them for the back face.
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  // The crown card fades out as it turns edge-on, so seen level it leaves no line across the tree.
  shader.fragmentShader = 'varying float vTreeTop;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `
    if (vTreeTop > .5) diffuseColor.a *= smoothstep(.22, .45, abs(dot(normalize(vNormal), normalize(vViewPosition))));
    #include <alphatest_fragment>`);
  shader.vertexShader = 'attribute float card;\nvarying float vTreeTop;\n' + borealMaskShader + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    vTreeTop = step(1.5, card);
    #if defined(USE_MAP) && defined(USE_INSTANCING)
      vec3 treeAt = instanceMatrix[3].xyz;
      float treeOwn = fract(sin(dot(floor(treeAt.xz * .5), vec2(12.9898, 78.233))) * 43758.5453);
      float treeVariant = step(.5, fract(treeOwn * 7.31));
      // Species grow in stands: the roll is mostly the stand's (a smooth noise some 110 m across), a little the tree's own.
      vec2 standCell = floor(treeAt.xz * .009), standAt = fract(treeAt.xz * .009), standS = standAt * standAt * (3. - 2. * standAt);
      #define STAND_HASH(c) fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453)
      float standRoll = mix(mix(STAND_HASH(standCell), STAND_HASH(standCell + vec2(1., 0.)), standS.x), mix(STAND_HASH(standCell + vec2(0., 1.)), STAND_HASH(standCell + vec2(1., 1.)), standS.x), standS.y);
      float treeRoll = fract(standRoll * 1.6 + (treeOwn - .5) * .3 + 1.);
      // Conifers: 0 fir, 1 spruce, 2 larch, 3 pine. Broadleaves: 0 oak, 1 beech, 2 birch, 3 lime.
      float conifer = treeAt.y < 700. ? (treeRoll < .45 ? 3. : treeRoll < .85 ? 0. : 1.)
        : treeAt.y < 1150. ? (treeRoll < .5 ? 1. : treeRoll < .8 ? 0. : 2.) : (treeRoll < .55 ? 2. : 1.);
      // The Mille Lacs (boreal.js): spruce first, then fir and a few pines; their broadleaves are birches.
      bool boreal = borealAt(treeAt.xz) > .5;
      if (boreal) conifer = treeRoll < .55 ? 1. : treeRoll < .82 ? 0. : 3.;
      float broad = treeAt.y < 350. ? (treeRoll < .4 ? 0. : treeRoll < .75 ? 3. : treeRoll < .9 ? 1. : 2.)
        : treeAt.y < 800. ? (treeRoll < .45 ? 1. : treeRoll < .65 ? 0. : treeRoll < .8 ? 3. : 2.) : (treeRoll < .6 ? 2. : 1.);
      if (boreal) broad = 2.;
      float treeCell = card < .5 ? conifer + 4. * treeVariant : card < 1.5 ? broad : card < 2.5 ? conifer : 4. + broad;
      vMapUv.x = (uv.x + treeCell) / (card > .5 && card < 1.5 ? 4. : 8.);
      if (card > 1.5) vMapUv.y = uv.y * ${V.tops[1]};
    #endif`);
}
