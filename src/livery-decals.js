import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Livery markings for the high-detail airframes: the registration and an optional title (an operator or type name),
 * painted once into a small canvas atlas and wrapped onto the hull loft (and the fin) of both flanks, so they read
 * left to right from outside on either side. Everything lands in one mesh, 'livery decals', with its own material:
 * the fleet paint API never touches it, and an airframe gains a single draw. No DOM (tests, workers): no decals.
 *
 * spec: { registration, title?, emblem?: { color, ring, letter }, color, titleColor?, marks: [{ text: 'registration' |
 *   'title' | 'emblem', z, height, angle, lift? }
 *   | { text, fin: { x, y, z, height } }] } — hull marks are centred at station z and hull angle `angle` (0 the right
 *   side, π/2 the roof; mirrored to the left), `height` metres tall; fin marks stand on both faces of a fin at ±x.
 */
const ROW = 256, WIDTH = 2048, PAD = 28;

export function addLiveryDecals(kit, parent, spec) {
  if (typeof document === 'undefined' || !spec?.marks?.length) return null;
  const canvas = document.createElement('canvas'); canvas.width = WIDTH; canvas.height = ROW * 3;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rows = {};
  [['registration', spec.registration, spec.color], ['title', spec.title, spec.titleColor ?? spec.color]].forEach(([key, text, color], row) => {
    if (!text) return;
    ctx.font = `700 ${Math.round(ROW * 0.66)}px "Barlow Condensed", "DM Sans", Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
    ctx.fillText(text, WIDTH / 2, row * ROW + ROW * 0.54);
    const width = Math.min(WIDTH - 2 * PAD, Number(ctx.measureText?.(text)?.width) || text.length * ROW * 0.42);
    // Canvas rows run top-down; with flipY the top row samples the upper half of the texture.
    rows[key] = { u0: (WIDTH / 2 - width / 2 - PAD) / WIDTH, u1: (WIDTH / 2 + width / 2 + PAD) / WIDTH, v0: 1 - (row + 1) / 3, v1: 1 - row / 3, aspect: (width + 2 * PAD) / ROW };
  });
  // The tail emblem: a roundel in the operator's colour, a ring and its initial, in the third row's first square.
  if (spec.emblem) {
    const { color, ring, letter } = spec.emblem, c = ROW / 2, y = 2 * ROW + c;
    ctx.beginPath?.(); ctx.arc?.(c, y, c * 0.92, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill?.();
    ctx.beginPath?.(); ctx.arc?.(c, y, c * 0.78, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill?.();
    ctx.font = `700 ${Math.round(ROW * 0.62)}px "Barlow Condensed", "DM Sans", Arial, sans-serif`; ctx.fillStyle = ring;
    ctx.fillText(letter, c, y + ROW * 0.03);
    rows.emblem = { u0: 0, u1: ROW / WIDTH, v0: 0, v1: 1 / 3, aspect: 1 };
  }
  // Panel seams sample a small translucent dark block in the atlas' last corner: one texel colour for every seam.
  ctx.fillStyle = 'rgba(8, 12, 16, 0.42)'; ctx.fillRect?.(WIDTH - 48, 2 * ROW, 48, 48);
  const seamU = (WIDTH - 24) / WIDTH, seamV = 1 - (2 * ROW + 24) / (3 * ROW);
  const pieces = [];
  for (const seam of kit.panels ?? []) {
    const g = seam.index ? seam : seam.clone();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => i % 2 ? seamV : seamU), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    pieces.push(g);
  }
  for (const mark of spec.marks) {
    const r = rows[mark.text]; if (!r) continue;
    const length = (mark.fin?.height ?? mark.height) * r.aspect;
    for (const side of [-1, 1]) pieces.push(mark.fin ? finQuad(mark.fin, side, length, r) : hullPatch(kit, mark, side, length, r));
  }
  if (!pieces.length) return null;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.4, metalness: 0.05,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material); mesh.name = 'livery decals'; mesh.receiveShadow = true; mesh.renderOrder = 1;
  pieces.forEach(g => g.dispose());
  parent.add(mesh);
  return mesh;
}

// A patch of hull skin carrying one mark: along the station axis it spans `length`, around the hull `height` metres.
function hullPatch(kit, mark, side, length, r) {
  const st = kit.station(mark.z), arc = mark.height / Math.max(0.05, (st.w + (mark.angle >= 0 ? st.top : st.bottom)) / 2);
  const rows = 16, cols = 6, lift = mark.lift ?? 0.02;
  const geometry = kit.grid(rows, cols, (u, v) => {
    // On the right flank text runs toward the nose (-z) for a reader outside; on the left, toward the tail.
    const z = mark.z + (side > 0 ? 0.5 - u : u - 0.5) * length, a = mark.angle + (v - 0.5) * arc;
    return kit.hull(z, side > 0 ? a : Math.PI - a, lift);
  });
  const uv = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) uv.push(THREE.MathUtils.lerp(r.u0, r.u1, i / rows), THREE.MathUtils.lerp(r.v0, r.v1, j / cols));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

// A flat quad on one face of a fin.
function finQuad(fin, side, length, r) {
  const x = side * fin.x, y0 = fin.y - fin.height / 2, y1 = fin.y + fin.height / 2, zFront = fin.z - length / 2, zBack = fin.z + length / 2;
  const [za, zb] = side > 0 ? [zBack, zFront] : [zFront, zBack];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x, y0, za, x, y0, zb, x, y1, za, x, y1, zb], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([r.u0, r.v0, r.u1, r.v0, r.u0, r.v1, r.u1, r.v1], 2));
  g.setIndex([0, 1, 2, 2, 1, 3]); g.computeVertexNormals();
  return g;
}
