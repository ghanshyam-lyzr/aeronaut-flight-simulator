// Ground cover: near the camera the ground is no longer bare paint. Grass tufts
// and wildflowers on the meadows and pastures, golden stalks on the wheat, low
// bushes along the edges and boulders on the steep and high ground, scattered
// cell by cell (COVER.cell metres) around the camera from fixed hashes, so the
// same tuft is in the same place on every visit. What lies where comes from
// the world (a `classify` function); this module scatters, paints and draws.
import * as THREE from 'three';
import { hash, noise, groundHeight } from './terrain.js';
import { CARDS, bledTexture } from './trees.js';

export const COVER = Object.freeze({
  cell: 32,
  tufts: 900,            // tries per cell (the nearest cells draw all of them, further ones a share)
  grid: 8,               // a cell is classified on a grid this many steps across, the tufts reading the nearest node
  rocks: 22,             // boulder tries per cell, gathered into fields of scree by a noise
  bushes: 3,             // bush tries per cell
  range: { high: { tufts: 210, rocks: 420 }, medium: { tufts: 130, rocks: 300 }, low: { tufts: 0, rocks: 160 } },
  bigRock: 1.3,          // beyond 150 m only boulders this big (metres) are drawn
  perFrame: 2,           // new cells worked out a frame at most (each about 3 ms of ground heights)
});
// Round bales on the hay and stubble fields, seen from much further off than the tufts.
export const BALES = Object.freeze({
  cell: 160,
  tries: 36,             // candidate spots per cell
  baled: .55,            // the share of hay and stubble fields that are baled
  range: { high: 1300, medium: 800, low: 0 },
  perFrame: 1,
});
// The tuft atlas: a 256 square cell for each kind, side by side.
export const TUFTS = Object.freeze(['grass', 'flowers', 'wheat', 'dry', 'maize', 'rape', 'young', 'fern', 'reeds']);
const SIZE = { grass: [.9, .7], flowers: [.9, .65], wheat: [.8, 1.05], dry: [.9, .6], maize: [1.1, 2.3], rape: [1, 1.3], young: [.8, .32], fern: [1.5, .9], reeds: [1.1, 2] };
// What each crop's ground grows (classifyGround's cover names).
const CROP_TUFT = { wheat: 2, dry: 3, maize: 4, rape: 5, young: 6, reeds: 8 };

/**
 * One cell's cover: { tufts: [[x, y, z, kind, scale, turn, shade]], rocks: [[x, y, z, size, turn, shade]],
 * bushes: [[x, y, z, size, turn]] }. `classify(x, z)` gives { y, cover } with cover one of
 * 'meadow', 'wheat', 'dry', 'rock' or null for none; `rocky(x, z, y)` whether boulders lie there.
 */
export function coverCell(i, j, classify, withTufts = true) {
  const x0 = i * COVER.cell, z0 = j * COVER.cell, tufts = [], rocks = [], bushes = [], n1 = COVER.grid + 1, step = COVER.cell / COVER.grid;
  // The ground on a grid over the cell: what covers it at each node, and its height, which tufts interpolate.
  const grid = [];
  for (let b = 0; b <= COVER.grid; b++) for (let a = 0; a <= COVER.grid; a++) grid.push(classify(x0 + a * step, z0 + b * step));
  const sample = (x, z) => {
    const u = (x - x0) / step, v = (z - z0) / step, a = Math.min(COVER.grid - 1, Math.floor(u)), b = Math.min(COVER.grid - 1, Math.floor(v)), fu = u - a, fv = v - b;
    const near = grid[Math.round(v) * n1 + Math.round(u)];
    if (!near?.cover) return null;
    const ys = [grid[b * n1 + a], grid[b * n1 + a + 1], grid[(b + 1) * n1 + a], grid[(b + 1) * n1 + a + 1]].map(g => g?.y ?? near.y);
    return { cover: near.cover, bloom: near.bloom ?? 0, y: ys[0] * (1 - fu) * (1 - fv) + ys[1] * fu * (1 - fv) + ys[2] * (1 - fu) * fv + ys[3] * fu * fv };
  };
  // Each tuft, boulder and bush draws from its own hashes, so a cell beyond the tufts' reach can skip them alone.
  for (let n = 0; n < (withTufts ? COVER.tufts : 0); n++) {
    const r = q => hash(i * 7919 + n * 13 + q, j * 6271 + n * 7 + q * 3);
    const x = x0 + r(1) * COVER.cell, z = z0 + r(2) * COVER.cell;
    const at = sample(x, z);
    // Among the boulders, a thin alpine turf.
    if (!at || !at.cover || (at.cover === 'rock' && r(8) > .22)) continue;
    // Meadows flower more where they are in bloom (meadows.js); the woods' edges grow ferns.
    let kind = CROP_TUFT[at.cover] ?? (at.cover === 'rock' ? (r(3) < .6 ? 3 : r(3) < .7 ? 1 : 0)
      : at.cover === 'edge' ? (r(3) < .62 ? 7 : r(3) < .7 ? 1 : 0) : r(3) < .16 + at.bloom * .45 ? 1 : 0);
    if (kind === 0 && r(4) < .12) kind = 3;
    tufts.push([x, at.y, z, kind, .7 + r(5) * .7, r(6) * Math.PI * 2, kind === 7 ? .7 + r(7) * .3 : .8 + r(7) * .35]);
  }
  for (let n = 0; n < COVER.rocks; n++) {
    const r = q => hash(i * 4049 + n * 31 + q, j * 5101 + n * 17 + q * 5);
    const x = x0 + r(1) * COVER.cell, z = z0 + r(2) * COVER.cell, at = sample(x, z);
    if (!at || at.cover !== 'rock' || r(3) > .25 + .75 * smooth(.35, .65, noise(x * .012 + 31, z * .012 + 17))) continue;
    rocks.push([x, at.y, z, .4 + r(4) ** 2.5 * 3.4, r(5) * Math.PI * 2, .75 + r(6) * .4]);
  }
  for (let n = 0; n < COVER.bushes; n++) {
    const r = q => hash(i * 3001 + n * 37 + q, j * 2903 + n * 19 + q * 11);
    const x = x0 + r(1) * COVER.cell, z = z0 + r(2) * COVER.cell, at = sample(x, z);
    if (!at || (at.cover !== 'meadow' && at.cover !== 'edge') || r(3) > (at.cover === 'edge' ? .8 : .35)) continue;
    bushes.push([x, at.y, z, .11 + r(4) * .1, r(5) * Math.PI * 2]);
  }
  return { tufts, rocks, bushes };
}

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// Rock outcrops: clusters of big weathered slabs breaking through the grass of the slopes, seen from far off.
export const OUTCROPS = Object.freeze({
  cell: 220,
  tries: 5,              // candidate outcrops per cell
  range: { high: 2600, medium: 1700, low: 900 },
  near: 600,             // within this the slabs are drawn with their full 80 faces
  perFrame: 1,
});

/**
 * One cell's rock outcrops, as their slabs: [[x, y, z, width, height, depth, turn, tiltX, tiltZ, shade]]
 * each. Outcrops gather where a slow noise says the bedrock lies near the surface, on sloping
 * meadow, scree and wood-edge ground above the valley floors; each is a big slab with smaller
 * ones round it, half sunk into the slope and tilted with it.
 */
export function outcropCell(i, j, classify) {
  const slabs = [], x0 = i * OUTCROPS.cell, z0 = j * OUTCROPS.cell;
  for (let n = 0; n < OUTCROPS.tries; n++) {
    const r = q => hash(i * 5333 + n * 53 + q, j * 4241 + n * 29 + q * 17);
    const x = x0 + r(1) * OUTCROPS.cell, z = z0 + r(2) * OUTCROPS.cell, at = classify(x, z);
    if (!at || !['meadow', 'rock', 'edge'].includes(at.cover) || at.y < 520 || (at.slope ?? 0) < .05) continue;
    const bedrock = smooth(.5, .75, noise(x * .0035 + 211, z * .0035 + 97)) * smooth(520, 800, at.y) * smooth(.05, .14, at.slope);
    if (r(3) > bedrock * .9) continue;
    const count = 4 + Math.floor(r(4) * 6), main = 7 + r(5) ** 1.5 * 13, turn = r(6) * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const q = c => hash(i * 977 + n * 131 + k * 7 + c, j * 613 + c * 11 + n);
      const size = k === 0 ? main : main * (.2 + q(1) * .5), d = k === 0 ? 0 : main * (.5 + q(2) * .9), a = turn + q(3) * Math.PI * 2;
      const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d, ground = groundHeight(sx, sz);
      // Half sunk, flatter than wide, and leaning with the slope's grain.
      slabs.push([sx, ground - size * .32, sz, size * (1 + q(4) * .4), size * (.5 + q(5) * .3), size * (.8 + q(6) * .3), turn + (q(7) - .5) * .8, (q(8) - .5) * .5, (q(9) - .5) * .5, .8 + q(10) * .35]);
    }
  }
  return slabs;
}

/**
 * One bale cell's bales: [[x, y, z, turn, wrap]] each, wrap 0 for straw or hay, 1 for white and 2 for
 * green-wrapped silage. A field is baled or not as a whole (from its `field` key) and its bales lie
 * in a few rows across it, as the baler dropped them.
 */
export function baleCell(i, j, classify) {
  const bales = [], x0 = i * BALES.cell, z0 = j * BALES.cell;
  for (let n = 0; n < BALES.tries; n++) {
    const r = q => hash(i * 6007 + n * 41 + q, j * 7013 + n * 23 + q * 13);
    const x = x0 + r(1) * BALES.cell, z = z0 + r(2) * BALES.cell, at = classify(x, z);
    if (!at || at.cover !== 'dry' || at.field === undefined) continue;
    const f = hash(Math.floor(at.field * 1e6), 4421);
    if (f >= BALES.baled) continue;
    // One to three bales together, side by side along the field's rows (a bale's axis lies across them).
    const turn = at.angle ?? 0, count = 1 + Math.floor(r(3) * 3), wrap = f < BALES.baled * .55 ? 0 : f < BALES.baled * .85 ? 1 : 2;
    for (let k = 0; k < count; k++) {
      const bx = x + Math.cos(turn) * k * 1.6, bz = z + Math.sin(turn) * k * 1.6, b = classify(bx, bz);
      if (b?.cover === 'dry') bales.push([bx, b.y, bz, turn + (r(4 + k) - .5) * .25, wrap]);
    }
  }
  return bales;
}

/** A round bale lying on its side, 1.5 m across and 1.2 m long, its flat ends darker. */
export function baleGeometry() {
  const g = new THREE.CylinderGeometry(.75, .75, 1.2, 12, 1).toNonIndexed();
  g.rotateZ(Math.PI / 2); g.translate(0, .72, 0);
  const n = g.attributes.normal, colors = [];
  for (let i = 0; i < n.count; i++) { const end = Math.abs(n.getX(i)) > .9; colors.push(...(end ? [.72, .68, .6] : [1, 1, 1])); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

function painter(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }; }
const rgb = (r, g, b, k = 1) => `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;

/** The tuft atlas: blades of grass, grass with flowers, wheat stalks and dry grass, each fanning up from a root. */
export function paintTuftAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = TUFTS.length * 256; canvas.height = 256;
  const c = canvas.getContext('2d'); c.lineCap = 'round';
  TUFTS.forEach((kind, k) => {
    const rand = painter(4421 + k * 53), x0 = k * 256, base = 250;
    if (kind === 'maize' || kind === 'rape' || kind === 'young') { paintCrop(c, kind, x0, base, rand); return; }
    if (kind === 'fern') { paintFern(c, x0, base, rand); return; }
    if (kind === 'reeds') { paintReeds(c, x0, base, rand); return; }
    const color = { grass: [88, 130, 52], flowers: [90, 134, 54], wheat: [206, 172, 90], dry: [168, 158, 96] }[kind];
    const blades = kind === 'wheat' ? 70 : 150;
    for (let b = 0; b < blades; b++) {
      // A blade curving up and out from the root, darker at its foot.
      const root = x0 + 128 + (rand() - .5) * 120, lean = (rand() - .5) * .9, height = (kind === 'wheat' ? 170 : 120) + rand() * 90;
      const tipX = root + Math.sin(lean) * height, tipY = base - Math.cos(lean) * height;
      const grad = c.createLinearGradient(root, base, tipX, tipY);
      grad.addColorStop(0, rgb(...color, .78)); grad.addColorStop(1, rgb(...color, 1.05 + rand() * .3));
      c.strokeStyle = grad; c.lineWidth = kind === 'wheat' ? 3.2 : 2.4 + rand() * 1.6;
      c.beginPath(); c.moveTo(root, base); c.quadraticCurveTo(root + Math.sin(lean) * height * .3, base - height * .6, tipX, tipY); c.stroke();
      if (kind === 'wheat') {
        // An ear of grain at the tip.
        c.fillStyle = rgb(214, 176, 92, .95 + rand() * .2);
        c.beginPath(); c.ellipse(tipX, tipY + 10, 5, 16, lean, 0, Math.PI * 2); c.fill();
      }
    }
    if (kind === 'flowers') {
      // Flower heads among the blades: yellow, white, blue-violet and a few red poppies.
      for (let f = 0; f < 46; f++) {
        const x = x0 + 128 + (rand() - .5) * 200, y = base - 60 - rand() * 150, pick = rand();
        c.fillStyle = pick < .38 ? 'rgb(240,206,60)' : pick < .68 ? 'rgb(246,244,232)' : pick < .9 ? 'rgb(150,120,210)' : 'rgb(214,48,40)';
        c.beginPath(); c.arc(x, y, 5 + rand() * 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(120,90,20,.9)'; c.beginPath(); c.arc(x, y, 1.8, 0, Math.PI * 2); c.fill();
      }
    }
  });
  return canvas;
}

/** Reeds and bulrushes: tall straight stems and long leaves, a few brown seed heads among them. */
function paintReeds(c, x0, base, rand) {
  for (let b = 0; b < 46; b++) {
    const root = x0 + 128 + (rand() - .5) * 150, lean = (rand() - .5) * .35, height = 170 + rand() * 75, tipX = root + Math.sin(lean) * height, tipY = base - Math.cos(lean) * height;
    c.strokeStyle = rgb(96 + rand() * 40, 118 + rand() * 30, 58 + rand() * 16); c.lineWidth = 2.2 + rand() * 1.8;
    c.beginPath(); c.moveTo(root, base); c.quadraticCurveTo(root + Math.sin(lean) * height * .4, base - height * .55, tipX, tipY); c.stroke();
    if (b % 7 === 0) {
      c.fillStyle = rgb(96, 64, 36); c.beginPath(); c.ellipse(tipX, tipY + 22, 4.5, 17, lean, 0, Math.PI * 2); c.fill();
    }
  }
}

/** A fern: fronds arching up and out from one root, each a stalk with leaflets down both sides, shorter towards its tip. */
function paintFern(c, x0, base, rand) {
  for (let f = 0; f < 9; f++) {
    const lean = (f / 8 - .5) * 2.2 + (rand() - .5) * .3, length = 150 + rand() * 80, curl = lean * .55;
    const green = [62 + rand() * 30, 110 + rand() * 30, 38 + rand() * 12];
    let x = x0 + 128 + (rand() - .5) * 10, y = base, angle = -Math.PI / 2 + lean * .5;
    const steps = 16, step = length / steps;
    for (let k = 0; k < steps; k++) {
      const nx = x + Math.cos(angle) * step, ny = y + Math.sin(angle) * step;
      c.strokeStyle = rgb(...green, .8); c.lineWidth = 2.4 - k * .1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
      // A pair of leaflets, longest a third of the way up.
      const leaf = (k < 2 ? 0 : 1 - Math.abs(k / steps - .35) * 1.3) * 34;
      if (leaf > 2) for (const side of [-1, 1]) {
        const la = angle + side * 1.15;
        c.strokeStyle = rgb(...green, 1 + (rand() - .5) * .2); c.lineWidth = 5.5 - k * .2;
        c.beginPath(); c.moveTo(nx, ny); c.quadraticCurveTo(nx + Math.cos(la) * leaf * .6, ny + Math.sin(la) * leaf * .6 - 3, nx + Math.cos(la + side * .25) * leaf, ny + Math.sin(la + side * .25) * leaf + 4); c.stroke();
      }
      x = nx; y = ny; angle += curl / steps * 1.4;
    }
  }
}

/** A crop plant or two in its cell: maize stalks with arching leaves and tassels, rape in flower, young cereal. */
function paintCrop(c, kind, x0, base, rand) {
  if (kind === 'young') {
    for (let b = 0; b < 120; b++) {
      const root = x0 + 128 + (rand() - .5) * 200, lean = (rand() - .5) * .5, height = 150 + rand() * 90;
      c.strokeStyle = rgb(92, 150, 50, .8 + rand() * .4); c.lineWidth = 3 + rand() * 2;
      c.beginPath(); c.moveTo(root, base); c.quadraticCurveTo(root, base - height * .6, root + Math.sin(lean) * height, base - Math.cos(lean) * height); c.stroke();
    }
    return;
  }
  const plants = kind === 'maize' ? 3 : 9;
  for (let n = 0; n < plants; n++) {
    const root = x0 + 128 + (n - (plants - 1) / 2) * (kind === 'maize' ? 62 : 24) + (rand() - .5) * 16, top = kind === 'maize' ? 22 + rand() * 20 : 40 + rand() * 60;
    // The stalk.
    c.strokeStyle = kind === 'maize' ? rgb(88, 120, 44) : rgb(90, 130, 50); c.lineWidth = kind === 'maize' ? 5 : 2.5;
    c.beginPath(); c.moveTo(root, base); c.lineTo(root + (rand() - .5) * 10, top); c.stroke();
    if (kind === 'maize') {
      // Long leaves arching out and down from the joints, a tassel on top and a cob or two.
      for (let l = 0; l < 9; l++) {
        const y = base - 30 - l * 21 - rand() * 8, side = l % 2 ? 1 : -1, reach = 40 + rand() * 45, droop = 18 + rand() * 30;
        c.strokeStyle = rgb(64 + rand() * 30, 112 + rand() * 30, 36, 1); c.lineWidth = 6 + rand() * 3;
        c.beginPath(); c.moveTo(root, y); c.quadraticCurveTo(root + side * reach * .55, y - 26, root + side * reach, y + droop); c.stroke();
      }
      c.strokeStyle = rgb(196, 176, 110); c.lineWidth = 2;
      for (let t = 0; t < 6; t++) { c.beginPath(); c.moveTo(root, top); c.lineTo(root + (rand() - .5) * 24, top - 10 - rand() * 14); c.stroke(); }
      c.fillStyle = rgb(170, 160, 90); c.beginPath(); c.ellipse(root + 6, base - 110 - rand() * 30, 5, 16, .3, 0, Math.PI * 2); c.fill();
    } else {
      // Rape: a few side stems and their crowns of yellow flowers over blue-green leaves.
      c.fillStyle = rgb(70, 110, 60);
      for (let l = 0; l < 3; l++) { c.beginPath(); c.ellipse(root + (rand() - .5) * 30, base - 30 - rand() * 50, 14, 6, rand() * 3, 0, Math.PI * 2); c.fill(); }
      for (let f = 0; f < 26; f++) {
        c.fillStyle = rgb(236, 206 + rand() * 30, 40 + rand() * 30);
        c.beginPath(); c.arc(root + (rand() - .5) * 36, top + rand() * 50, 4 + rand() * 4, 0, Math.PI * 2); c.fill();
      }
    }
  }
}

/** Two crossed cards for a tuft, standing on the ground; normals point up, so tufts shade like the ground they grow from. */
export function tuftGeometry() {
  const positions = [], uvs = [], normals = [], index = [];
  for (let c = 0; c < 2; c++) {
    const a = c * Math.PI / 2, dx = Math.cos(a), dz = Math.sin(a), base = positions.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { positions.push(dx * (u - .5), v, dz * (u - .5)); uvs.push(u, v); normals.push(0, 1, 0); }
    index.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  return g;
}

/** A boulder: a lumpy, flat-shaded rock, its corners pushed in or out by fixed amounts (detail 0 for far ones: 20 faces, not 80). */
export function rockGeometry(detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // The same corner, wherever it repeats, moves the same way; a flatter top and a broad foot, as weathered stone lies.
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + hash(Math.round(x * 100) + 7, Math.round(y * 100) * 3 + Math.round(z * 100)) * .36;
    p.setXYZ(i, x * k * 1.25, (y > .4 ? .4 + (y - .4) * .45 : y) * k * .8, z * k);
  }
  g.computeVertexNormals();
  return g.deleteAttribute('uv');
}

/** A tree's cards without its level crown card, which a bush's crown, at eye height, would show edge-on. */
export function sidesOnly(geometry) {
  const g = geometry.clone(), card = g.attributes.card, index = Array.from(g.index.array), kept = [];
  for (let t = 0; t < index.length; t += 3) {
    if (card && (card.getX(index[t]) === CARDS.coniferTop || card.getX(index[t]) === CARDS.broadleafTop)) continue;
    kept.push(index[t], index[t + 1], index[t + 2]);
  }
  g.setIndex(kept);
  return g;
}

/**
 * The cover around the camera. `classify` says what grows where; `bush` is the
 * world's tree geometry and material, so bushes are little broadleaves.
 */
export function createGroundCover(scene, classify, { bushGeometry, bushMaterial } = {}) {
  const texture = bledTexture(paintTuftAtlas(), TUFTS.map((_, k) => [k * 256, 0, 256, 256]));
  const tuftShape = tuftGeometry(), capacity = 60000, cellAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  tuftShape.setAttribute('tuftCell', cellAttr);
  const tuftRange = { value: COVER.range.high.tufts };
  const tuftMaterial = new THREE.MeshStandardMaterial({ map: texture, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1 });
  tuftMaterial.onBeforeCompile = shader => {
    // Tufts shrink into the ground towards the edge of their range, rather than stopping at a line.
    shader.uniforms.tuftRange = tuftRange;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed *= 1. - smoothstep(tuftRange * .3, tuftRange, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz));`);
    shader.vertexShader = 'attribute float tuftCell;\nuniform float tuftRange;\n' + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv.x = (uv.x + tuftCell) / ${TUFTS.length}.;`);
    // Both faces of a card are lit as its front, as the trees' are: tufts light like the ground they stand on.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  const tufts = new THREE.InstancedMesh(tuftShape, tuftMaterial, capacity);
  const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeometry(), stone, 4000), farRocks = new THREE.InstancedMesh(rockGeometry(0), stone, 8000);
  // Bushes are seen from a few metres off, where a card turned edge-on stretches its twigs into dark streaks: such cards fade,
  // and so does a bush the camera is all but inside.
  let bushes = null;
  if (bushGeometry) {
    const material = bushMaterial.clone();
    material.onBeforeCompile = (shader, renderer) => {
      bushMaterial.onBeforeCompile?.(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
        vec3 cardFacing = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        diffuseColor.a *= smoothstep(.15, .4, abs(dot(cardFacing, normalize(vViewPosition)))) * smoothstep(5., 9., length(vViewPosition));
        #include <alphatest_fragment>`);
    };
    bushes = new THREE.InstancedMesh(sidesOnly(bushGeometry), material, 3000);
  }
  for (const m of [tufts, rocks, farRocks, bushes]) if (m) { m.count = 0; m.frustumCulled = false; m.name = 'ground cover'; scene.add(m); }
  // Each cell's instances are worked out once, into arrays ready to copy.
  const cells = new Map(), dummy = new THREE.Object3D(), color = new THREE.Color();
  function build(i, j, withTufts = true) {
    const { tufts: t, rocks: r, bushes: b } = coverCell(i, j, classify, withTufts);
    r.sort((p, q) => q[3] - p[3]);
    const out = { tufts: new Float32Array(t.length * 16), cells: new Float32Array(t.length), tuftColors: new Float32Array(t.length * 3),
      rocks: new Float32Array(r.length * 16), rockColors: new Float32Array(r.length * 3), bigRocks: r.filter(k => k[3] >= COVER.bigRock).length, bushes: new Float32Array(b.length * 16), bushColors: new Float32Array(b.length * 3), i, j };
    t.forEach(([x, y, z, kind, scale, turn, shade], k) => {
      const [w, h] = SIZE[TUFTS[kind]];
      dummy.position.set(x, y - .05, z); dummy.rotation.set(0, turn, 0); dummy.scale.set(w * scale, h * scale, w * scale); dummy.updateMatrix();
      dummy.matrix.toArray(out.tufts, k * 16); out.cells[k] = kind; color.setScalar(shade).toArray(out.tuftColors, k * 3);
    });
    r.forEach(([x, y, z, size, turn, shade], k) => {
      dummy.position.set(x, y - size * .25, z); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(size); dummy.updateMatrix();
      dummy.matrix.toArray(out.rocks, k * 16); color.setRGB(.3 * shade, .29 * shade, .27 * shade).toArray(out.rockColors, k * 3);
    });
    b.forEach(([x, y, z, size, turn], k) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, turn, 0); dummy.scale.set(size * 1.3, size, size * 1.3); dummy.updateMatrix();
      dummy.matrix.toArray(out.bushes, k * 16); color.setHSL(.22, .3, .7).toArray(out.bushColors, k * 3);
    });
    out.tufted = withTufts;
    return out;
  }
  // The outcrops: their own coarse cells out to OUTCROPS.range, full slabs near and plain ones far.
  const slabs = new THREE.InstancedMesh(rockGeometry(), stone, 5000), farSlabs = new THREE.InstancedMesh(rockGeometry(0), stone, 12000);
  for (const m of [slabs, farSlabs]) { Object.assign(m, { count: 0, frustumCulled: false, name: 'ground cover' }); scene.add(m); }
  const outcropCells = new Map();
  let outcropKey = null, outcropRange = OUTCROPS.range.high, outcropsWaiting = false;
  function fillOutcrops(position) {
    const ci = Math.floor(position.x / OUTCROPS.cell), cj = Math.floor(position.z / OUTCROPS.cell), reach = Math.ceil(outcropRange / OUTCROPS.cell), wanted = [];
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const d = Math.hypot((i + .5) * OUTCROPS.cell - position.x, (j + .5) * OUTCROPS.cell - position.z, above);
      if (d < outcropRange + OUTCROPS.cell) wanted.push([d, i, j]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    let made = 0, nn = 0, nf = 0;
    outcropsWaiting = false;
    for (const [d, i, j] of wanted) {
      const key = i * 100003 + j;
      let list = outcropCells.get(key);
      if (!list) {
        if (made >= OUTCROPS.perFrame) { outcropsWaiting = true; continue; }
        list = outcropCell(i, j, classify); list.i = i; list.j = j; outcropCells.set(key, list); made++;
      }
      const near = d < OUTCROPS.near, mesh = near ? slabs : farSlabs;
      for (const [x, y, z, w, h, dd, turn, tx, tz, shade] of list) {
        const n = near ? nn : nf;
        if (n >= mesh.instanceMatrix.count) break;
        dummy.position.set(x, y, z); dummy.rotation.set(tx, turn, tz); dummy.scale.set(w, h, dd); dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix); mesh.setColorAt(n, color.setRGB(.33 * shade, .325 * shade, .3 * shade));
        if (near) nn++; else nf++;
      }
    }
    if (outcropCells.size > wanted.length * 2) for (const [key, list] of outcropCells) {
      if (Math.hypot((list.i + .5) * OUTCROPS.cell - position.x, (list.j + .5) * OUTCROPS.cell - position.z) > outcropRange * 1.5 + OUTCROPS.cell) outcropCells.delete(key);
    }
    for (const [m, n] of [[slabs, nn], [farSlabs, nf]]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  // The bales: their own coarser cells, out to BALES.range.
  const bales = new THREE.InstancedMesh(baleGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, vertexColors: true }), 6000);
  Object.assign(bales, { count: 0, frustumCulled: false, name: 'ground cover' }); scene.add(bales);
  const baleCells = new Map(), WRAP = [[.78, .66, .38], [.92, .92, .9], [.16, .24, .14]];
  let baleKey = null, baleRange = BALES.range.high, balesWaiting = false;
  function fillBales(position) {
    const ci = Math.floor(position.x / BALES.cell), cj = Math.floor(position.z / BALES.cell), reach = Math.ceil(baleRange / BALES.cell), wanted = [];
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const d = Math.hypot((i + .5) * BALES.cell - position.x, (j + .5) * BALES.cell - position.z, above);
      if (d < baleRange + BALES.cell) wanted.push([d, i, j]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    let made = 0, n = 0;
    balesWaiting = false;
    for (const [, i, j] of wanted) {
      const key = i * 100003 + j;
      let list = baleCells.get(key);
      if (!list) {
        if (made >= BALES.perFrame) { balesWaiting = true; continue; }
        list = baleCell(i, j, classify); list.i = i; list.j = j; baleCells.set(key, list); made++;
      }
      for (const [x, y, z, turn, wrap] of list) {
        if (n >= bales.instanceMatrix.count) break;
        dummy.position.set(x, y - .08, z); dummy.rotation.set(0, Math.PI / 2 - turn, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        bales.setMatrixAt(n, dummy.matrix); bales.setColorAt(n, color.setRGB(...WRAP[wrap]).multiplyScalar(.9 + hash(Math.floor(x * 10), Math.floor(z * 10)) * .2)); n++;
      }
    }
    if (baleCells.size > wanted.length * 2) for (const [key, list] of baleCells) {
      if (Math.hypot((list.i + .5) * BALES.cell - position.x, (list.j + .5) * BALES.cell - position.z) > baleRange * 1.5 + BALES.cell) baleCells.delete(key);
    }
    bales.count = n; bales.instanceMatrix.needsUpdate = true; if (bales.instanceColor) bales.instanceColor.needsUpdate = true;
  }
  let lastKey = null, range = COVER.range.high, waiting = false, above = 0;
  function fill(position) {
    const ci = Math.floor(position.x / COVER.cell), cj = Math.floor(position.z / COVER.cell), reach = Math.ceil(range.rocks / COVER.cell);
    let made = 0, nt = 0, nr = 0, nf = 0, nb = 0;
    waiting = false;
    const wanted = [];
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const d = Math.hypot((i + .5) * COVER.cell - position.x, (j + .5) * COVER.cell - position.z, above);
      if (d < range.rocks + COVER.cell) wanted.push([d, i, j]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [d, i, j] of wanted) {
      const key = i * 100003 + j;
      let cell = cells.get(key);
      // Cells beyond the tufts' reach are worked out without them (most of a cell's work), and again with them when the eye comes near.
      const tufted = d < range.tufts + COVER.cell;
      if (!cell || (tufted && !cell.tufted)) { if (made >= COVER.perFrame) { waiting = true; continue; } cell = build(i, j, tufted); cells.set(key, cell); made++; }
      // The nearest cells draw all their tufts, further ones a share (their tufts lie in random order).
      const share = d < 60 ? 1 : d < 120 ? .35 : .15, count = Math.floor(cell.cells.length * share);
      if (d < range.tufts + COVER.cell && nt + count <= capacity) {
        tufts.instanceMatrix.array.set(cell.tufts.subarray(0, count * 16), nt * 16); cellAttr.array.set(cell.cells.subarray(0, count), nt);
        if (!tufts.instanceColor) tufts.setColorAt(0, color.setScalar(1));
        tufts.instanceColor.array.set(cell.tuftColors.subarray(0, count * 3), nt * 3); nt += count;
      }
      // Boulders lie biggest first, so a far cell draws only its big ones, and those plainer.
      const near = d < 150, stones = near ? cell.rocks.length / 16 : cell.bigRocks, mesh = near ? rocks : farRocks, n = near ? nr : nf;
      if (n + stones <= mesh.instanceMatrix.count) {
        mesh.instanceMatrix.array.set(cell.rocks.subarray(0, stones * 16), n * 16);
        if (!mesh.instanceColor) mesh.setColorAt(0, color.setScalar(1));
        mesh.instanceColor.array.set(cell.rockColors.subarray(0, stones * 3), n * 3);
        if (near) nr += stones; else nf += stones;
      }
      if (bushes && nb + cell.bushes.length / 16 <= bushes.instanceMatrix.count) {
        bushes.instanceMatrix.array.set(cell.bushes, nb * 16);
        if (!bushes.instanceColor) bushes.setColorAt(0, color.setScalar(1));
        bushes.instanceColor.array.set(cell.bushColors, nb * 3); nb += cell.bushes.length / 16;
      }
    }
    // Cells left far behind are dropped; they are worked out again, the same, if the camera returns.
    if (cells.size > wanted.length * 2) for (const [key, cell] of cells) {
      if (Math.hypot((cell.i + .5) * COVER.cell - position.x, (cell.j + .5) * COVER.cell - position.z) > range.rocks * 1.5) cells.delete(key);
    }
    for (const [m, n] of [[tufts, nt], [rocks, nr], [farRocks, nf], [bushes, nb]]) if (m) {
      m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    cellAttr.needsUpdate = true;
  }
  return {
    update(position) {
      // Ranges are from the eye, its height above the ground included: flying high, the tufts and stones below are
      // out of reach and nothing is worked out for them. The height, in 30 m bands, is part of each key.
      above = Math.max(0, position.y - groundHeight(position.x, position.z));
      const band = Math.min(1000, Math.floor(above / 30)) * 7919;
      const key = Math.floor(position.x / COVER.cell) * 100003 + Math.floor(position.z / COVER.cell) + band;
      if (key !== lastKey || waiting) { lastKey = key; fill(position); }
      const bk = Math.floor(position.x / BALES.cell) * 100003 + Math.floor(position.z / BALES.cell) + band;
      if (baleRange > 0 && (bk !== baleKey || balesWaiting)) { baleKey = bk; fillBales(position); }
      const ok = Math.floor(position.x / OUTCROPS.cell) * 100003 + Math.floor(position.z / OUTCROPS.cell) + band;
      if (ok !== outcropKey || outcropsWaiting) { outcropKey = ok; fillOutcrops(position); }
    },
    setQuality(quality) {
      range = COVER.range[quality] ?? COVER.range.high; lastKey = null;
      baleRange = BALES.range[quality] ?? BALES.range.high; baleKey = null;
      if (!baleRange) bales.count = 0;
      outcropRange = OUTCROPS.range[quality] ?? OUTCROPS.range.high; outcropKey = null;
      tuftRange.value = Math.max(1, range.tufts);
    },
    meshes: { tufts, rocks, farRocks, bushes, bales, slabs, farSlabs },
  };
}
