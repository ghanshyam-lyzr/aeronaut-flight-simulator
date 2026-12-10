import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Someone is flying it: a pilot (and a co-pilot where the seats are side by side) under the canopy of every bubble-canopy
 * and open-cockpit aircraft, seen from outside. Each sits with their eyes at the type's cockpit eye point
 * (FLEET cockpitOffset), hands on the controls, on a seat in front of an instrument panel, in a dark cockpit well, and
 * the canopy turns see-through so they show. One vertex-coloured mesh per aircraft; the cockpit view hides it (the
 * cockpits lane draws the inside).
 */
export const CREWED = Object.freeze(['fighter', 'interceptor', 'aerobatic', 'warbird', 'jettrainer', 'glider', 'motorglider', 'racer', 'gyro',
  'ultralight', 'pushpull']);
/** Eye points (model frame, m) where the cockpit camera's offset is not under the canopy. */
export const CREW_EYE = Object.freeze({ fighter: [0, 0.84, -3.9], aerobatic: [0, 0.7, -0.45] });
/** How see-through a crewed canopy is (opacity of its glass; sky reflections stay on top). */
export const CANOPY_OPACITY = 0.38;
/** How far (m) the seated figure's eyes sit below the cockpit camera's eye point. */
export const CREW_SINK = 0.1;

const MILITARY = new Set(['fighter', 'interceptor', 'jettrainer', 'warbird']);
// Flight suit, skin, helmet or headset, visor, seat, cockpit and panel colours.
const KITS = {
  military: { suit: '#55603f', skin: '#c99a7a', helmet: '#e8e6df', visor: '#14181d', band: '#2c3138' },
  civil: { suit: '#2f5d8c', skin: '#d8a888', helmet: '#3b3f45', visor: null, band: '#23272c' },
};
const SEAT = '#2a2d31', WELL = '#1b1e22', PANEL = '#202327', SCREEN = '#4f8fb8';

function coloured(geometry, color, matrix) {
  const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const c = new THREE.Color(color), data = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < data.length; i += 3) data.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
/** A capsule from a to b. */
function limb(a, b, radius, color) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), length = from.distanceTo(to);
  const m = new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()), new THREE.Vector3(1, 1, 1));
  return coloured(new THREE.CapsuleGeometry(radius, Math.max(0.01, length - 2 * radius), 3, 8), color, m);
}

/** One seated pilot with eyes at (x, y, z), nose along -z, as coloured geometries. */
export function pilotParts(x, y, z, kit, { stick = false, seat = 0.5, floor = -Infinity } = {}) {
  const parts = [], head = [x, y + 0.01, z + 0.075];
  parts.push(coloured(new THREE.SphereGeometry(0.105, 14, 10), kit.skin, at(...head)));
  if (kit.visor) {
    parts.push(coloured(new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), kit.helmet, at(head[0], head[1] + 0.02, head[2] + 0.01)));
    parts.push(coloured(new THREE.SphereGeometry(0.128, 12, 8, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.38, Math.PI * 0.3), kit.visor, at(head[0], head[1] + 0.01, head[2] - 0.005, 0, Math.PI, 0)));
  } else {
    parts.push(coloured(new THREE.TorusGeometry(0.118, 0.016, 6, 16, Math.PI), kit.band, at(head[0], head[1] + 0.005, head[2])));
    for (const side of [-1, 1]) parts.push(coloured(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 12), kit.helmet, at(head[0] + side * 0.115, head[1] - 0.01, head[2], 0, 0, Math.PI / 2)));
  }
  parts.push(limb([x, y - 0.1, z + 0.1], [x, y - 0.2, z + 0.12], 0.045, kit.skin));
  // Torso leaning back into the seat, shoulders, arms forward to the stick or yoke.
  parts.push(coloured(new THREE.CapsuleGeometry(0.15, 0.3, 4, 10), kit.suit, at(x, y - 0.4, z + 0.17, -0.18, 0, 0, 1.3, 1, 0.85)));
  const hands = stick ? [[x + 0.04, y - 0.62, z - 0.22], [x - 0.2, y - 0.5, z - 0.02]] : [[x - 0.16, y - 0.42, z - 0.4], [x + 0.16, y - 0.42, z - 0.4]];
  for (const [side, hand] of [[-1, hands[1]], [1, hands[0]]]) {
    const shoulder = [x + side * 0.2, y - 0.24, z + 0.16], elbow = [x + side * 0.24, y - 0.5, z - 0.02];
    parts.push(limb(shoulder, elbow, 0.05, kit.suit), limb(elbow, hand, 0.045, kit.suit));
  }
  // Seat: back (below the shoulders, so it never shows above a low canopy) and cushion.
  const back = Math.max(0.2, Math.min(0.56, y - 0.2 - (floor + 0.08)));
  parts.push(coloured(new THREE.BoxGeometry(seat, back, 0.09), SEAT, at(x, y - 0.2 - back / 2, z + 0.36, -0.18)));
  parts.push(coloured(new THREE.BoxGeometry(seat, 0.1, 0.48), SEAT, at(x, Math.max(y - 0.8, floor + 0.06), z + 0.08)));
  return parts;
}

/**
 * Adds the crew to `model` for fleet `type` ({ id, cockpitOffset, flight }) when it is a crewed type: returns the crew
 * mesh (also model.crew) or null. Makes the canopy glass see-through.
 */
export function addCrew(model, type) {
  if (!CREWED.includes(type?.id) || !model?.group) return null;
  const heli = !!type.flight?.rotorcraft, eye = new THREE.Vector3(...(CREW_EYE[type.id] ?? type.cockpitOffset ?? [0, heli ? 0.65 : 1.05, heli ? -1.25 : -1.8]));
  // Build in the frame of the fuselage profile (src/livery-schemes.js) when there is one, so the cockpit fits the hull and
  // follows a tail-sitter's stance; the eye point is in the model's frame.
  let owner = null;
  model.group.traverse(o => { if (!owner && o.userData?.fuselage) owner = o; });
  owner ??= model.group;
  model.group.updateMatrixWorld(true);
  eye.applyMatrix4(new THREE.Matrix4().copy(owner.matrixWorld).invert().multiply(model.group.matrixWorld));
  const [ex, ey, ez] = eye.toArray(), profile = owner.userData.fuselage;
  const kit = KITS[MILITARY.has(type.id) ? 'military' : 'civil'], seats = Math.abs(ex) > 0.05 ? [ex, -ex] : [0], stick = !heli && seats.length === 1;
  // The cockpit's inside: as wide as the narrowest hull section beside the seats, floor above the keel, walls below the rail.
  let half = Math.abs(ex) + 0.34, floor = ey - 1.07, rail = ey - 0.12;
  if (profile) for (let z = ez - 0.85; z <= ez + 1.15; z += 0.25) {
    const st = profile.at(Math.min(profile.z1, Math.max(profile.z0, z)));
    half = Math.min(half, st.w * 0.9); floor = Math.max(floor, st.y - st.bottom * 0.7); rail = Math.min(rail, st.y + st.top * 0.55);
  }
  rail = Math.max(rail, floor + 0.2);
  const seat = Math.min(0.5, (seats.length === 1 ? half * 2 : half) * 0.9);
  // The camera's eye point sits high for the view; the figure sits a little lower, so heads stay under low canopies.
  const parts = seats.flatMap(x => pilotParts(x, ey - CREW_SINK, ez, kit, { stick, seat, floor }));
  // Instrument panel with screens and the glareshield over it, narrower than the cockpit: canopies taper forward.
  const py = ey - CREW_SINK - 0.08, pw = half * 1.6;
  parts.push(coloured(new THREE.BoxGeometry(pw - 0.04, 0.3, 0.1), PANEL, at(0, py - 0.42, ez - 0.68)));
  parts.push(coloured(new THREE.BoxGeometry(pw, 0.05, 0.22), PANEL, at(0, py - 0.25, ez - 0.66)));
  for (const x of seats) parts.push(coloured(new THREE.BoxGeometry(Math.min(0.22, seat * 0.5), 0.15, 0.01), SCREEN, at(x * 0.8, py - 0.42, ez - 0.627)));
  // The cockpit well: floor and walls (open at the top) facing inward, so the canopy shows a cockpit, not the hull's inside.
  const depth = rail - floor, well = new THREE.BoxGeometry(half * 2, depth, 2.0).toNonIndexed(), pos = well.attributes.position, keep = [];
  for (let t = 0; t < pos.count / 3; t++) { let top = true; for (let k = 0; k < 3; k++) if (pos.getY(t * 3 + k) < depth / 2 - 1e-6) top = false; if (!top) keep.push(t); }
  const inward = new THREE.BufferGeometry(), src = pos.array, out = new Float32Array(keep.length * 9);
  keep.forEach((t, i) => { out.set(src.subarray(t * 9, t * 9 + 3), i * 9); out.set(src.subarray(t * 9 + 6, t * 9 + 9), i * 9 + 3); out.set(src.subarray(t * 9 + 3, t * 9 + 6), i * 9 + 6); });
  inward.setAttribute('position', new THREE.BufferAttribute(out, 3)); inward.computeVertexNormals();
  parts.push(coloured(inward, WELL, at(0, floor + depth / 2, ez + 0.15)));
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }));
  parts.forEach(p => p.dispose()); well.dispose();
  mesh.name = 'crew'; mesh.userData.noWreck = true; mesh.castShadow = false; mesh.receiveShadow = true;
  owner.add(mesh);
  const glass = model.materials?.glass;
  if (glass) { glass.transparent = true; glass.opacity = CANOPY_OPACITY; glass.depthWrite = false; glass.needsUpdate = true; }
  model.crew = mesh;
  return mesh;
}
