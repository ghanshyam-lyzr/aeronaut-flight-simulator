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

/**
 * How far (m) a point of piece `piece` lies from the cut that tore it off (0 on the tear): torn edges char first.
 * Pieces 0–4 as pieceOf; at level 1 the nose and cabin are one fuselage (piece 1) torn only at the tail and wings.
 */
export function cutDistance(p, piece, frame, level = 2) {
  const length = frame.z1 - frame.z0, u = (p.z - frame.z0) / length;
  const wing = Math.abs(p.x) - (frame.width(Math.min(frame.z1, Math.max(frame.z0, p.z))) * 1.25 + 0.15);
  const d = piece === 4 ? (u - 0.76) * length : piece === 0 ? (0.33 - u) * length : piece >= 2 ? wing
    : Math.min((0.76 - u) * length, -wing, level >= 2 ? (u - 0.33) * length : Infinity);
  return Math.max(0, d);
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

/**
 * Scorch: the tear's charred band (m, at a 30 m airframe), its ragged extra, blotches spreading over `spread` s, burn (s);
 * crumple: how far from the tear (m) the skin is dented in and out by up to `dent` m and torn by up to `tear` m.
 */
export const SCORCH = Object.freeze({ edge: 0.8, ragged: 2.0, spread: 12, burn: 30, crumple: 1.6, dent: 0.7, tear: 0.5 });

const WRECK_FRAGMENT = /* glsl */`
uniform vec4 wreckState;   // seconds since the crash, fire heat 0–1, scorch strength 0–1, airframe scale
varying float vWreck;
varying vec3 vWreckPos;
float wreckHash(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wreckNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wreckHash(i), wreckHash(i + vec3(1, 0, 0)), f.x), mix(wreckHash(i + vec3(0, 1, 0)), wreckHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wreckHash(i + vec3(0, 0, 1)), wreckHash(i + vec3(1, 0, 1)), f.x), mix(wreckHash(i + vec3(0, 1, 1)), wreckHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Charred along the ragged tear, then in blotches that spread over the wreck while it burns.
float wreckChar() {
  float n = wreckNoise(vWreckPos * 0.45), fine = wreckNoise(vWreckPos * 1.7);
  float edge = 1.0 - smoothstep(0.0, (${SCORCH.edge.toFixed(2)} + ${SCORCH.ragged.toFixed(2)} * n) * wreckState.w, vWreck);
  float spread = smoothstep(0.0, ${SCORCH.spread.toFixed(1)}, wreckState.x);
  float blotch = smoothstep(0.68 - 0.12 * spread, 0.73 - 0.12 * spread, n * 0.75 + fine * 0.25) * spread;
  return clamp(max(edge, blotch), 0.0, 1.0) * wreckState.z;
}
float wreckEmber(float charred) {
  float e = smoothstep(0.8, 0.95, wreckNoise(vWreckPos * 2.5 + vec3(0.0, wreckState.x * 0.4, 0.0)));
  return e * charred * wreckState.y * (0.75 + 0.25 * sin(wreckState.x * 8.0 + vWreckPos.x * 3.0));
}
`;
const WRECK_VERTEX = /* glsl */`
attribute float wreck;
uniform vec4 wreckState;
varying float vWreck;
varying vec3 vWreckPos;
float wreckHashV(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wreckNoiseV(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wreckHashV(i), wreckHashV(i + vec3(1, 0, 0)), f.x), mix(wreckHashV(i + vec3(0, 1, 0)), wreckHashV(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wreckHashV(i + vec3(0, 0, 1)), wreckHashV(i + vec3(1, 0, 1)), f.x), mix(wreckHashV(i + vec3(0, 1, 1)), wreckHashV(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;
// Torn metal: near the tear the skin crumples in and out, jagged, as far as ${SCORCH.crumple} m (at a 30 m airframe).
const WRECK_CRUMPLE = /* glsl */`
  vWreck = wreck; vWreckPos = position;
  float crumple = 1.0 - smoothstep(0.0, ${SCORCH.crumple.toFixed(1)} * wreckState.w, wreck);
  transformed += normal * (wreckNoiseV(position * 1.4) - 0.5) * ${SCORCH.dent.toFixed(2)} * wreckState.w * crumple
    + vec3(wreckNoiseV(position * 2.3 + 7.0) - 0.5, wreckNoiseV(position * 2.3 + 13.0) - 0.5, wreckNoiseV(position * 2.3 + 29.0) - 0.5) * ${SCORCH.tear.toFixed(2)} * wreckState.w * crumple * crumple;`;
const wreckApply = embers => /* glsl */`
  float charred = wreckChar();
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.027), charred * 0.94);
  #ifdef STANDARD
    roughnessFactor = mix(roughnessFactor, 1.0, charred);
    metalnessFactor = mix(metalnessFactor, 0.0, charred);
  #endif
  ${embers ? 'totalEmissiveRadiance += vec3(1.0, 0.32, 0.06) * 3.5 * wreckEmber(charred);' : ''}`;
// Soot takes the gloss off: no clearcoat where the paint has burnt.
const WRECK_CLEARCOAT = '\n  #ifdef USE_CLEARCOAT\n    material.clearcoat *= 1.0 - charred;\n  #endif';

/**
 * A scorched copy of `original` for the wreck: same look (its own shader hooks, such as the livery, still run), charred
 * by the `wreckState` uniform in `uniforms` and the pieces' `wreck` attribute (cutAirframe).
 */
export function wreckMaterial(original, uniforms) {
  const saved = original.userData; original.userData = {};
  const material = original.clone(); original.userData = saved;
  const previous = Object.hasOwn(original, 'onBeforeCompile') ? original.onBeforeCompile : null, key = original.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(original, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = WRECK_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + WRECK_CRUMPLE);
    const emissive = shader.fragmentShader.includes('#include <emissivemap_fragment>'), hook = emissive ? '#include <emissivemap_fragment>' : '#include <color_fragment>';
    shader.fragmentShader = WRECK_FRAGMENT + shader.fragmentShader.replace(hook, hook + wreckApply(emissive))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (emissive ? WRECK_CLEARCOAT : ''));
  };
  material.customProgramCacheKey = () => `wreck|${key}`;
  material.userData = { wreckOf: original };
  return material;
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
    if (o.userData.noWreck) return;                                       // the crew (src/aircraft-crew.js)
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
      // Distance from the tear, for the scorch shader (wreckMaterial).
      const cut = new Float32Array(list.length * 3), at = part.attributes.position;
      for (let i = 0; i < cut.length; i++) cut[i] = cutDistance(a.fromBufferAttribute(at, i).applyMatrix4(rootToOwner), piece, frame, level);
      part.setAttribute('wreck', new THREE.BufferAttribute(cut, 1));
      const key = `${piece}|${o.material.uuid}|${names.join(',')},wreck`;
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
  let pieces = [], hidden = null, level = 0, armed = true, scorched = new Map(), onWater = false;
  const uniforms = { wreckState: { value: new THREE.Vector4() } };
  const lastPosition = new THREE.Vector3(), velocity = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion(), spin = new THREE.Quaternion(), axis = new THREE.Vector3(), tmp = new THREE.Vector3();
  let tracking = false;
  const ground = (x, z) => Math.max(BREAKUP.water, heightAt(x, z) ?? 0);

  function clear() {
    for (const p of pieces) { scene.remove(p.group); for (const mesh of p.group.children) mesh.geometry.dispose(); }
    for (const material of scorched.values()) material.dispose();
    scorched = new Map();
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
    // The wreck burns: every piece wears a scorched copy of its materials (one per original), charring as it burns.
    for (const p of pieces) for (const mesh of p.group.children) {
      if (!scorched.has(mesh.material)) scorched.set(mesh.material, wreckMaterial(mesh.material, uniforms));
      mesh.material = scorched.get(mesh.material);
    }
    const at = model.group.position;
    onWater = (heightAt(at.x, at.z) ?? 0) <= BREAKUP.water;
    const box = new THREE.Box3().setFromObject(model.group);
    uniforms.wreckState.value.set(0, onWater ? 0 : 1, onWater ? 0.45 : 1, THREE.MathUtils.clamp(box.getSize(tmp).length() / 40, 0.35, 1.6));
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
    /** The scorch uniform: x seconds since the crash, y fire heat, z scorch strength, w airframe scale. */
    get scorch() { return uniforms.wreckState.value; },
    /** Where the main wreckage (the cabin, or the fuselage) is, for the fire to follow; null while whole. */
    /** The wreck field: the middle of the pieces and how far it spreads (m), for the crash camera; null while whole. */
    get field() {
      if (!pieces.length) return null;
      const centre = new THREE.Vector3();
      for (const p of pieces) centre.add(p.group.position);
      centre.divideScalar(pieces.length);
      const radius = Math.max(...pieces.map(p => p.group.position.distanceTo(centre) + Math.max(p.size.x, p.size.z) / 2));
      return { centre, radius };
    },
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
      if (dt > 0 && pieces.length) {
        const w = uniforms.wreckState.value;
        w.x += dt; w.y = onWater ? 0 : 1 - THREE.MathUtils.smoothstep(w.x, SCORCH.burn * 0.66, SCORCH.burn);
      }
      if (dt > 0) for (const p of pieces) fly(p, dt);
    },
    clear,
    dispose() { clear(); },
  };
}
