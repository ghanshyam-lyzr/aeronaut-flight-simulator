import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { REFLECTION, mirrorPoint, mirrorTextureMatrix } from '../src/water-reflection.js';

test('Performance draws no reflection; High draws it sharper than Balanced', () => {
  assert.equal(REFLECTION.low, 0);
  assert.ok(REFLECTION.high > REFLECTION.medium && REFLECTION.medium > 0 && REFLECTION.high <= 1);
});

test('the mirror flips heights about the water level', () => {
  const p = mirrorPoint(new THREE.Vector3(3, 610, -7), 10);
  assert.deepEqual(p.toArray(), [3, -590, -7]);
  assert.deepEqual(mirrorPoint(new THREE.Vector3(1, 10, 2), 10).toArray(), [1, 10, 2], 'points on the surface stay put');
});

test('a point on the water in view maps into the reflection texture where the mirrored camera sees it', () => {
  const level = 10, camera = new THREE.PerspectiveCamera(54, 16 / 9, 1, 65000);
  camera.position.set(0, 620, 1900); camera.lookAt(0, 0, -4000); camera.updateMatrixWorld();
  // The mirrored camera, as src/water-reflection.js builds it.
  const virtual = new THREE.PerspectiveCamera(54, 16 / 9, 1, 65000);
  const eye = camera.position, forward = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
  mirrorPoint(eye, level, virtual.position);
  virtual.up.set(up.x, -up.y, up.z); virtual.lookAt(mirrorPoint(eye.clone().add(forward), level)); virtual.updateMatrixWorld();
  virtual.projectionMatrix.copy(camera.projectionMatrix);
  const m = mirrorTextureMatrix(virtual.projectionMatrix, virtual.matrixWorldInverse);
  for (const [x, z] of [[0, -800], [300, -2500], [-500, 500]]) {
    const p = new THREE.Vector4(x, level, z, 1).applyMatrix4(m), u = p.x / p.w, v = p.y / p.w;
    const ndc = new THREE.Vector3(x, level, z).project(camera);
    assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1, 'the point is in view');
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1, `(${x}, ${z}) lands inside the reflection texture`);
  }
});
