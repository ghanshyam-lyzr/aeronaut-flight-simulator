import { Box3 } from 'three';

/** Bounds of an aircraft's solid meshes only: light halo sprites glow beyond the airframe and are not structure. */
export function airframeBounds(root) {
  root.updateWorldMatrix(true, true);
  const box = new Box3(), part = new Box3();
  root.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
  return box;
}
