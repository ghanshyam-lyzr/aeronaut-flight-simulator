// Parked aircraft for airports: one of the game's own aircraft models built once,
// its meshes baked into one geometry per material (in the model's own frame, nose
// along -z, standing on its wheels at y = 0), ready to instance at every stand.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAircraft } from './aircraft.js';

const baked = new Map();

/** The model's parts as [{ material, geometry }], built and cached the first time each type is asked for. */
export function bakedAircraft(type, create = () => createAircraft(type)) {
  if (baked.has(type)) return baked.get(type);
  const plane = create(), byMaterial = new Map(), box = new THREE.Box3();
  plane.group.updateMatrixWorld(true);
  plane.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || Array.isArray(o.material) || !o.geometry?.attributes.position) return;
    // Skip anything hidden by a hidden parent (a cockpit, a stowed part).
    for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const textured = !!o.material.map;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(textured && name === 'uv')) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (textured && !g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (g.index) g = g.toNonIndexed();
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
  });
  const parts = [];
  for (const [material, list] of byMaterial) {
    const geometry = mergeGeometries(list);
    list.forEach(g => g.dispose());
    if (geometry) parts.push({ material, geometry });
  }
  // Stand it on its wheels: the lowest point at y = 0.
  for (const { geometry } of parts) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
  for (const { geometry } of parts) geometry.translate(0, -box.min.y, 0);
  const result = Object.freeze(parts.map(p => Object.freeze({ ...p, size: box.getSize(new THREE.Vector3()) })));
  baked.set(type, result);
  return result;
}

/**
 * Instanced meshes parking `type` at each of `spots` ([x, y, z, yaw] in the parent's
 * frame, yaw turning the nose from -z). Returns the meshes, one per material.
 */
export function parkAircraft(type, spots, create) {
  const dummy = new THREE.Object3D();
  return bakedAircraft(type, create).map(({ material, geometry }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach(([x, y, z, yaw], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `parked ${type}`;
    return mesh;
  });
}
