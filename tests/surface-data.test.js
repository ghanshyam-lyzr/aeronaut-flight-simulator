import test from 'node:test';
import assert from 'node:assert/strict';
import { synthesiseSurfaces, synthesiseSurfaceData, surfaceTextures } from '../src/terrain-surfaces.js';

test('ground textures made from a worker\'s plain pixels are the very textures made in one go', () => {
  const data = synthesiseSurfaceData(32), direct = synthesiseSurfaces(32), made = surfaceTextures(data);
  // Plain typed arrays and numbers only, which a worker can post back.
  assert.ok(data.albedo instanceof Uint8Array && data.normal instanceof Uint8Array && data.size === 32);
  assert.deepEqual(made.albedo.image.data, direct.albedo.image.data);
  assert.deepEqual(made.normal.image.data, direct.normal.image.data);
  assert.deepEqual(made.mean, direct.mean);
  assert.equal(made.albedo.colorSpace, direct.albedo.colorSpace);
});
