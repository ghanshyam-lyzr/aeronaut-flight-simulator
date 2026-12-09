import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge a parent's own fixed meshes into one mesh per material, in the
 * parent's frame, so a model built from many small parts draws (and casts its
 * shadow) once per material instead of once per part. Only plain parts are
 * merged: a mesh is left alone when it is in `keep` (anything the model moves,
 * flashes or hides later), has a name, children, a texture, transparency, its
 * own render order or culling. Each merged mesh takes the shadow flags its
 * parts shared. A mirrored part (negative scale) keeps its faces the right
 * way out. Returns the number of meshes removed.
 */
export function batchStaticMeshes(parent, keep = []) {
  const kept = new Set(keep), batches = new Map();
  for (const mesh of [...parent.children]) {
    if (!mesh.isMesh || mesh.isInstancedMesh || kept.has(mesh) || mesh.name || mesh.children.length) continue;
    const material = mesh.material;
    if (!material || Array.isArray(material) || material.map || material.transparent || mesh.renderOrder || !mesh.frustumCulled || !mesh.visible) continue;
    mesh.updateMatrix();
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrix), flat = g.index ? g.toNonIndexed() : g;
    if (g !== flat) g.dispose();
    flat.deleteAttribute('uv');
    if (mesh.matrix.determinant() < 0) flipWinding(flat);
    const key = `${material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}|${Object.keys(flat.attributes).sort().join()}`;
    if (!batches.has(key)) batches.set(key, { material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, geometries: [], meshes: [] });
    const batch = batches.get(key);
    batch.geometries.push(flat); batch.meshes.push(mesh);
  }
  let removed = 0;
  for (const { material, castShadow, receiveShadow, geometries, meshes } of batches.values()) {
    if (meshes.length < 2) { geometries.forEach(g => g.dispose()); continue; }
    const merged = new THREE.Mesh(mergeGeometries(geometries), material);
    Object.assign(merged, { castShadow, receiveShadow });
    geometries.forEach(g => g.dispose());
    for (const mesh of meshes) { parent.remove(mesh); mesh.geometry.dispose(); }
    parent.add(merged);
    removed += meshes.length - 1;
  }
  return removed;
}

/** Reverse every triangle of a non-indexed geometry (swap its second and third corners). */
function flipWinding(geometry) {
  for (const attribute of Object.values(geometry.attributes)) {
    const { array, itemSize } = attribute;
    for (let t = 0; t + 3 * itemSize <= array.length; t += 3 * itemSize) {
      for (let k = 0; k < itemSize; k++) {
        const b = t + itemSize + k, c = t + 2 * itemSize + k, swap = array[b];
        array[b] = array[c]; array[c] = swap;
      }
    }
  }
}

/**
 * batchStaticMeshes on a model's root and every group under it (each a frame
 * that moves as one: a control surface, gear leg, canopy or stance), except
 * rotors and propellers and everything they hold, whose blades stay their own
 * parts. Returns the number of meshes removed.
 */
export function batchModel(root, keep = []) {
  const frames = [];
  root.traverse(o => {
    if (o !== root && !(o.isGroup && !o.isMesh)) return;
    for (let p = o; p && p !== root.parent; p = p.parent) if (/rotor|propeller/i.test(p.name)) return;
    frames.push(o);
  });
  return frames.reduce((removed, frame) => removed + batchStaticMeshes(frame, keep), 0);
}
