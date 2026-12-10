import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A crash breaks the airframe. The exterior is cut, triangle by triangle, into the pieces a real wreck leaves (nose
 * section, cabin, both wings, tail) using the fuselage profile the builders record for liveries (src/livery-schemes.js),
 * or the airframe's bounds without one. How far it comes apart follows the impact: a firm arrival keeps it whole, a
 * crash tears the wings and tail off, a high-speed impact splits the fuselage too. The pieces fly on with the
 * aircraft's momentum, tumble, bounce, slide and come to rest on the ground, or float and settle on a lake. Every piece
 * keeps the model's own materials (livery, wear, glass), merged into one mesh per material, and they are built only
 * when a crash happens. A new flight puts the aircraft back together.
 */
export const BREAKUP = Object.freeze({
  intact: 20,        // impact severity (m/s: speed + 2 × sink) below which the airframe stays in one piece
  severe: 62,        // and above which the fuselage splits as well
  gravity: 9.81, water: 10.2,
  bounce: 0.28,      // share of vertical speed kept in a bounce
  slide: 2.2,        // ground friction (1/s) on a sliding piece
});
export const PIECES = Object.freeze(['nose', 'cabin', 'left wing', 'right wing', 'tail']);

/** Severity of an impact from its speed and sink (m/s). */
export const impactSeverity = touchdown => (touchdown?.speed ?? 0) + 2 * (touchdown?.sink ?? 0);
/** How far the airframe comes apart: 0 whole, 1 wings and tail off, 2 the fuselage splits too. */
export const breakupLevel = severity => severity < BREAKUP.intact ? 0 : severity < BREAKUP.severe ? 1 : 2;

/**
 * The piece a point of the airframe (in its profile's frame) belongs to: 0 nose, 1 cabin, 2 left wing, 3 right wing,
 * 4 tail. `frame` is { z0, z1, width(z) } with the nose at z0.
 */
export function pieceOf(p, frame) {
  const u = (p.z - frame.z0) / (frame.z1 - frame.z0);
  if (u > 0.76) return 4;
  if (Math.abs(p.x) > frame.width(Math.min(frame.z1, Math.max(frame.z0, p.z))) * 1.25 + 0.15) return p.x < 0 ? 2 : 3;
  return u < 0.33 ? 0 : 1;
}

function profileFrame(root) {
  let owner = null;
  root.traverse(o => { if (!owner && o.userData?.fuselage) owner = o; });
  if (owner) {
    const { z0, z1, at } = owner.userData.fuselage;
    return { owner, frame: { z0, z1, width: z => at(z).w } };
  }
  // No profile: a fuselage a tenth of the span wide, running the airframe's length.
  const box = new THREE.Box3().setFromObject(root), inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  box.applyMatrix4(inverse);
  const half = Math.max(0.3, 0.1 * Math.max(-box.min.x, box.max.x));
  return { owner: root, frame: { z0: box.min.z, z1: box.max.z, width: () => half } };
}

const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

/**
 * Cuts `model`'s visible exterior into pieces for breakup `level` (1 or 2). Returns [{ name, group, rest }] in the
 * model group's frame: each group sits at its piece's centre, `rest` its half thickness (local y) up and down.
 */
export function cutAirframe(model, level) {
  const root = model.group;
  root.updateMatrixWorld(true);
  const { owner, frame } = profileFrame(root);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert(), rootToOwner = new THREE.Matrix4().copy(owner.matrixWorld).invert().multiply(root.matrixWorld);
  const slot = index => level >= 2 ? index : index === 0 ? 1 : index;
  const buckets = new Map(), m = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry?.attributes.position || !shown(o)) return;
    if (o.material.transparent && o.material.opacity < 0.05) return;    // idle prop discs, hidden glow
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(m.multiplyMatrices(toRoot, o.matrixWorld));
    const pos = g.attributes.position, names = Object.keys(g.attributes).sort(), tris = pos.count / 3, owned = new Map();
    for (let t = 0; t < tris; t++) {
      a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
      const piece = slot(pieceOf(a.add(b).add(c).divideScalar(3).applyMatrix4(rootToOwner), frame));
      if (!owned.has(piece)) owned.set(piece, []);
      owned.get(piece).push(t);
    }
    for (const [piece, list] of owned) {
      const part = new THREE.BufferGeometry();
      for (const name of names) {
        const src = g.attributes[name], size = src.itemSize, out = new src.array.constructor(list.length * 3 * size);
        list.forEach((t, k) => out.set(src.array.subarray(t * 3 * size, (t + 1) * 3 * size), k * 3 * size));
        part.setAttribute(name, new THREE.BufferAttribute(out, size, src.normalized));
      }
      const key = `${piece}|${o.material.uuid}|${names.join(',')}`;
      if (!buckets.has(key)) buckets.set(key, { piece, material: o.material, list: [] });
      buckets.get(key).list.push(part);
    }
    g.dispose();
  });
  const pieces = new Map();
  for (const { piece, material, list } of buckets.values()) {
    const geometry = list.length > 1 ? mergeGeometries(list) : list[0];
    if (list.length > 1) list.forEach(p => p.dispose());
    if (!geometry) continue;
    if (!pieces.has(piece)) pieces.set(piece, { name: level >= 2 || piece !== 1 ? PIECES[piece] : 'fuselage', parts: [] });
    pieces.get(piece).parts.push({ geometry, material });
  }
  return [...pieces.values()].map(({ name, parts }) => {
    const box = new THREE.Box3();
    for (const { geometry } of parts) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
    const centre = box.getCenter(new THREE.Vector3()), group = new THREE.Group();
    group.name = `wreck: ${name}`;
    for (const { geometry, material } of parts) {
      geometry.translate(-centre.x, -centre.y, -centre.z);
      const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    }
    group.position.copy(centre);
    return { name, group, rest: { up: centre.y - box.min.y, down: box.max.y - centre.y }, size: box.getSize(new THREE.Vector3()) };
  });
}

/**
 * The breakup for one scene. `update(dt, state, model)` every frame: it watches the flight, cuts the airframe the
 * frame it crashes, flies the pieces and puts the aircraft back together when a new flight starts.
 */
export function createAirframeBreakup(scene, heightAt = () => 0, random = Math.random) {
  let pieces = [], hidden = null, level = 0, armed = true;
  const lastPosition = new THREE.Vector3(), velocity = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion(), spin = new THREE.Quaternion(), axis = new THREE.Vector3(), tmp = new THREE.Vector3();
  let tracking = false;
  const ground = (x, z) => Math.max(BREAKUP.water, heightAt(x, z) ?? 0);

  function clear() {
    for (const p of pieces) { scene.remove(p.group); for (const mesh of p.group.children) mesh.geometry.dispose(); }
    pieces = []; level = 0;
    if (hidden) { hidden.visible = true; hidden = null; }
  }

  function trigger(state, model) {
    level = breakupLevel(impactSeverity(state.touchdown ?? { speed: velocity.length() }));
    if (!level || !model?.group) return;
    model.group.updateMatrixWorld(true);
    const world = model.group.matrixWorld, rotation = new THREE.Quaternion().setFromRotationMatrix(world);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
    pieces = cutAirframe(model, level).map(piece => {
      piece.group.position.applyMatrix4(world);
      piece.group.quaternion.copy(rotation);
      const v = velocity.clone().multiplyScalar(0.22 + random() * 0.28);
      // Wings fly outboard, the tail kicks up and back, the fuselage ploughs on.
      const sign = piece.name === 'left wing' ? -1 : piece.name === 'right wing' ? 1 : 0;
      v.addScaledVector(side, sign * (3 + random() * 5)).add(tmp.set((random() - 0.5) * 3, 2 + random() * (sign || piece.name === 'tail' ? 7 : 3), (random() - 0.5) * 3));
      const w = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar((sign ? 3 : 1) + random() * 2.5);
      scene.add(piece.group);
      return { ...piece, velocity: v, spin: w, resting: false, time: 0 };
    });
    hidden = model.group; hidden.visible = false;
  }

  function fly(p, dt) {
    const g = p.group, floor = ground(g.position.x, g.position.z), water = (heightAt(g.position.x, g.position.z) ?? 0) <= BREAKUP.water;
    p.time += dt;
    if (p.resting) {
      // At rest: lie flat on whichever side is nearer; on a lake, bob and slowly settle into it.
      const flipped = tmp.set(0, 1, 0).applyQuaternion(g.quaternion).y < 0;
      q.setFromUnitVectors(tmp.set(0, flipped ? -1 : 1, 0).applyQuaternion(g.quaternion), up).multiply(g.quaternion);
      g.quaternion.slerp(q, 1 - Math.exp(-3 * dt));
      const lie = flipped ? p.rest.down : p.rest.up;
      g.position.y = water ? floor + lie * 0.35 - Math.min(lie, p.time * 0.02) + Math.sin(p.time * 1.3 + p.rest.up) * 0.05 : floor + lie;
      return;
    }
    p.velocity.y -= BREAKUP.gravity * dt;
    g.position.addScaledVector(p.velocity, dt);
    const angle = p.spin.length() * dt;
    if (angle > 0) g.quaternion.premultiply(spin.setFromAxisAngle(axis.copy(p.spin).normalize(), angle));
    const lowest = Math.min(p.rest.up, p.rest.down);
    if (g.position.y - lowest <= floor) {
      g.position.y = floor + lowest;
      if (water) { p.resting = true; p.time = 0; return; }
      if (p.velocity.y < -2.5) { p.velocity.y *= -BREAKUP.bounce; p.spin.multiplyScalar(0.55); p.velocity.x *= 0.7; p.velocity.z *= 0.7; }
      else {
        p.velocity.y = 0;
        const keep = Math.exp(-BREAKUP.slide * dt); p.velocity.x *= keep; p.velocity.z *= keep; p.spin.multiplyScalar(keep * keep);
        if (Math.hypot(p.velocity.x, p.velocity.z) < 0.4) { p.resting = true; p.time = 0; }
      }
    }
  }

  return {
    get level() { return level; },
    get pieces() { return pieces; },
    get active() { return pieces.length > 0; },
    /** Where the main wreckage (the cabin, or the fuselage) is, for the fire to follow; null while whole. */
    get centre() { return (pieces.find(p => p.name === 'cabin' || p.name === 'fuselage') ?? pieces[0])?.group.position ?? null; },
    /** Watches the flight; `model` is the aircraft being flown (its group is hidden while the wreck is out). */
    update(dt, state = {}, model) {
      if (!state.crashed) {
        if (pieces.length || hidden) clear();
        armed = true;
        if (state.position) {
          if (tracking && dt > 0) velocity.subVectors(state.position, lastPosition).divideScalar(dt);
          lastPosition.copy(state.position); tracking = true;
        }
        return;
      }
      if (armed) { armed = false; trigger(state, model); }
      if (dt > 0) for (const p of pieces) fly(p, dt);
    },
    clear,
    dispose() { clear(); },
  };
}
