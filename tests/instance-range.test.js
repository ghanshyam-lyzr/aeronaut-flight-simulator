import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { rangedInstances, furnitureRange, streetFurniture, FURNITURE_STEP } from '../src/instance-range.js';

const row = (name, n, spacing) => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), n), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, m.makeTranslation(i * spacing, 0, 0)); mesh.setColorAt(i, new THREE.Color(i / n, 0, 0)); }
  mesh.name = name; return mesh;
};

test('street furniture is drawn only within its range of the eye, every instance kept for later', () => {
  assert.equal(furnitureRange('city lamps'), 1500); assert.equal(furnitureRange('port serein benches'), 600);
  assert.equal(furnitureRange('city shelters'), 600); assert.equal(furnitureRange('city walls'), 0); assert.equal(furnitureRange('moored boats'), 0);
  const root = new THREE.Group(), lamps = row('city lamps', 100, 100), walls = row('city walls', 10, 10);
  root.add(lamps, walls);
  assert.deepEqual(streetFurniture(root), [lamps]);
  const ranged = rangedInstances([lamps]), eye = new THREE.Vector3(0, 0, 0);
  ranged.update(eye);
  // Lamps every 100 m: those within 1500 m (plus a step) of the eye at x = 0.
  const reach = 1500 + FURNITURE_STEP, expected = Array.from({ length: 100 }, (_, i) => i * 100).filter(x => x <= reach);
  assert.equal(lamps.count, expected.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let k = 0; k < lamps.count; k++) { lamps.getMatrixAt(k, m); p.setFromMatrixPosition(m); assert.equal(p.x, expected[k]); lamps.getColorAt(k, c); assert.ok(Math.abs(c.r - expected[k] / 100 / 100) < 1e-6); }
  // Moving a little does nothing; moving far brings the far lamps in and lets the near ones go.
  assert.equal(ranged.update(new THREE.Vector3(10, 0, 0)), false);
  ranged.update(new THREE.Vector3(9000, 0, 0));
  for (let k = 0; k < lamps.count; k++) { lamps.getMatrixAt(k, m); p.setFromMatrixPosition(m); assert.ok(Math.abs(p.x - 9000) <= reach); }
  assert.ok(lamps.count > 0 && lamps.count < 100);
  // Back at the start: the same lamps as the first time, in the same order.
  ranged.update(eye);
  assert.equal(lamps.count, expected.length);
  for (let k = 0; k < lamps.count; k++) { lamps.getMatrixAt(k, m); p.setFromMatrixPosition(m); assert.equal(p.x, expected[k]); }
  assert.equal(walls.count, 10, 'not furniture: untouched');
});
