// Ground cover: near the camera the ground is no longer bare paint. Grass tufts
// and wildflowers on the meadows and pastures, golden stalks on the wheat, low
// bushes along the edges and boulders on the steep and high ground, scattered
// cell by cell (COVER.cell metres) around the camera from fixed hashes, so the
// same tuft is in the same place on every visit. What lies where comes from
// the world (a `classify` function); this module scatters, paints and draws.
import * as THREE from 'three';
import { hash, noise } from './terrain.js';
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
// The tuft atlas: four 256 square cells side by side.
export const TUFTS = Object.freeze(['grass', 'flowers', 'wheat', 'dry']);
const SIZE = { grass: [.9, .7], flowers: [.9, .65], wheat: [.8, 1.05], dry: [.9, .6] };

/**
 * One cell's cover: { tufts: [[x, y, z, kind, scale, turn, shade]], rocks: [[x, y, z, size, turn, shade]],
 * bushes: [[x, y, z, size, turn]] }. `classify(x, z)` gives { y, cover } with cover one of
 * 'meadow', 'wheat', 'dry', 'rock' or null for none; `rocky(x, z, y)` whether boulders lie there.
 */
export function coverCell(i, j, classify) {
  const x0 = i * COVER.cell, z0 = j * COVER.cell, tufts = [], rocks = [], bushes = [], n1 = COVER.grid + 1, step = COVER.cell / COVER.grid;
  // The ground on a grid over the cell: what covers it at each node, and its height, which tufts interpolate.
  const grid = [];
  for (let b = 0; b <= COVER.grid; b++) for (let a = 0; a <= COVER.grid; a++) grid.push(classify(x0 + a * step, z0 + b * step));
  const sample = (x, z) => {
    const u = (x - x0) / step, v = (z - z0) / step, a = Math.min(COVER.grid - 1, Math.floor(u)), b = Math.min(COVER.grid - 1, Math.floor(v)), fu = u - a, fv = v - b;
    const near = grid[Math.round(v) * n1 + Math.round(u)];
    if (!near?.cover) return null;
    const ys = [grid[b * n1 + a], grid[b * n1 + a + 1], grid[(b + 1) * n1 + a], grid[(b + 1) * n1 + a + 1]].map(g => g?.y ?? near.y);
    return { cover: near.cover, y: ys[0] * (1 - fu) * (1 - fv) + ys[1] * fu * (1 - fv) + ys[2] * (1 - fu) * fv + ys[3] * fu * fv };
  };
  for (let n = 0; n < COVER.tufts; n++) {
    const r = q => hash(i * 7919 + n * 13 + q, j * 6271 + n * 7 + q * 3);
    const x = x0 + r(1) * COVER.cell, z = z0 + r(2) * COVER.cell;
    const at = sample(x, z);
    // Among the boulders, a thin alpine turf.
    if (!at || !at.cover || (at.cover === 'rock' && r(8) > .22)) continue;
    let kind = at.cover === 'wheat' ? 2 : at.cover === 'dry' ? 3 : at.cover === 'rock' ? (r(3) < .6 ? 3 : r(3) < .7 ? 1 : 0) : r(3) < .16 ? 1 : 0;
    if (kind === 0 && r(4) < .12) kind = 3;
    tufts.push([x, at.y, z, kind, .7 + r(5) * .7, r(6) * Math.PI * 2, .8 + r(7) * .35]);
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
    if (!at || at.cover !== 'meadow' || r(3) > .35) continue;
    bushes.push([x, at.y, z, .11 + r(4) * .1, r(5) * Math.PI * 2]);
  }
  return { tufts, rocks, bushes };
}

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

function painter(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }; }
const rgb = (r, g, b, k = 1) => `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;

/** The tuft atlas: blades of grass, grass with flowers, wheat stalks and dry grass, each fanning up from a root. */
export function paintTuftAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const c = canvas.getContext('2d'); c.lineCap = 'round';
  TUFTS.forEach((kind, k) => {
    const rand = painter(4421 + k * 53), x0 = k * 256, base = 250;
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
  const tuftMaterial = new THREE.MeshStandardMaterial({ map: texture, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1 });
  tuftMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float tuftCell;\n' + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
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
  function build(i, j) {
    const { tufts: t, rocks: r, bushes: b } = coverCell(i, j, classify);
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
    return out;
  }
  let lastKey = null, range = COVER.range.high, waiting = false;
  function fill(position) {
    const ci = Math.floor(position.x / COVER.cell), cj = Math.floor(position.z / COVER.cell), reach = Math.ceil(range.rocks / COVER.cell);
    let made = 0, nt = 0, nr = 0, nf = 0, nb = 0;
    waiting = false;
    const wanted = [];
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const d = Math.hypot((i + .5) * COVER.cell - position.x, (j + .5) * COVER.cell - position.z);
      if (d < range.rocks + COVER.cell) wanted.push([d, i, j]);
    }
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [d, i, j] of wanted) {
      const key = i * 100003 + j;
      let cell = cells.get(key);
      if (!cell) { if (made >= COVER.perFrame) { waiting = true; continue; } cell = build(i, j); cells.set(key, cell); made++; }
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
      const key = Math.floor(position.x / COVER.cell) * 100003 + Math.floor(position.z / COVER.cell);
      if (key !== lastKey || waiting) { lastKey = key; fill(position); }
    },
    setQuality(quality) { range = COVER.range[quality] ?? COVER.range.high; lastKey = null; },
    meshes: { tufts, rocks, farRocks, bushes },
  };
}
