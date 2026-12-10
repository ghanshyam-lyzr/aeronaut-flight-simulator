// Street furniture drawn only near the eye. The towns' lamps, benches, bollards, kiosks and shelters are instanced
// meshes of thousands each, every one drawn wherever the town is in view; a lamp's head is under half a pixel
// beyond about 800 m, a bench well before that. Each mesh keeps its full list, and only the instances within its
// range of the eye are packed to the front and drawn, refreshed as the eye moves (like the boats and the traffic).
import * as THREE from 'three';

/** Range (m) for instanced meshes whose name matches; the first match wins. */
export const FURNITURE_RANGE = Object.freeze([
  [/lamps$/, 1500],
  [/benches$|bollards$|kiosks$|shelters?$/, 600],
]);
/** The eye must move this far before the instances are packed again. */
export const FURNITURE_STEP = 150;

/** The range for an instanced mesh's name, or 0 when it is not street furniture. */
export function furnitureRange(name, table = FURNITURE_RANGE) {
  for (const [test, range] of table) if (test.test(name ?? '')) return range;
  return 0;
}

/** Every instanced mesh under `root` that is street furniture by its name. */
export function streetFurniture(root) {
  const meshes = [];
  root.traverse(o => { if (o.isInstancedMesh && furnitureRange(o.name)) meshes.push(o); });
  return meshes;
}

/**
 * Takes over `meshes` (InstancedMesh, each with userData.range set or a name furnitureRange knows): keeps every
 * instance's matrix and colour, and `update(eye)` draws only those within range. Returns { update, meshes }.
 */
export function rangedInstances(meshes) {
  const entries = [];
  for (const mesh of meshes) {
    const range = mesh.userData.range ?? furnitureRange(mesh.name);
    if (!range || mesh.count < 1) continue;
    const n = mesh.count, matrices = mesh.instanceMatrix.array.slice(0, n * 16), colours = mesh.instanceColor?.array.slice(0, n * 3) ?? null;
    // World positions of the instances, for the distance test.
    mesh.updateWorldMatrix(true, false);
    const at = new Float32Array(n * 3), m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) { p.setFromMatrixPosition(m.fromArray(matrices, i * 16).premultiply(mesh.matrixWorld)); at[i * 3] = p.x; at[i * 3 + 1] = p.y; at[i * 3 + 2] = p.z; }
    entries.push({ mesh, range, n, matrices, colours, at });
  }
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity;
  return {
    meshes: entries.map(e => e.mesh),
    update(eye, force = false) {
      if (!force && Math.hypot(eye.x - lastX, eye.y - lastY, eye.z - lastZ) < FURNITURE_STEP) return false;
      lastX = eye.x; lastY = eye.y; lastZ = eye.z;
      for (const { mesh, range, n, matrices, colours, at } of entries) {
        // Inside the range plus a step, so nothing pops in at the edge before the next refresh.
        const reach = (range + FURNITURE_STEP) ** 2, target = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
        let k = 0;
        for (let i = 0; i < n; i++) {
          const dx = at[i * 3] - eye.x, dy = at[i * 3 + 1] - eye.y, dz = at[i * 3 + 2] - eye.z;
          if (dx * dx + dy * dy + dz * dz > reach) continue;
          target.set(matrices.subarray(i * 16, i * 16 + 16), k * 16); if (colours && tint) tint.set(colours.subarray(i * 3, i * 3 + 3), k * 3);
          k++;
        }
        mesh.count = k;
        mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, k * 16); mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) { mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, k * 3); mesh.instanceColor.needsUpdate = true; }
      }
      return true;
    },
  };
}
