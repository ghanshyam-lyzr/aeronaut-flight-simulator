import test from 'node:test';
import assert from 'node:assert/strict';
import { CANOPY, canopyAt, canopyShader } from '../src/canopy.js';
import { outerTrees, groundHeight } from '../src/world.js';
import { WORLD } from '../src/regions.js';

test('the woodland floor lies under the forest stands', () => {
  let trees = 0, under = 0;
  for (const [i, j] of [[13, 8], [2, 9], [6, 14], [11, 1], [14, 6]]) for (const [x, y, z] of outerTrees(i, j)) {
    trees++;
    if (canopyAt(x, z, y + 2) > 0) under++;
  }
  assert.ok(under / trees > .6, `${under} of ${trees} trees over woodland floor`);
});

test('it covers a share of the land, not all of it', () => {
  let land = 0, wooded = 0;
  for (let z = WORLD.minZ + 300; z < WORLD.maxZ; z += 1130) for (let x = WORLD.minX + 300; x < WORLD.maxX; x += 1130) {
    const h = groundHeight(x, z);
    if (h < 40 || h > 1100) continue;
    land++;
    if (canopyAt(x, z, h) > .5) wooded++;
  }
  assert.ok(wooded / land > .12 && wooded / land < .55, `${(wooded / land).toFixed(2)} of the lowland wooded`);
});

test('no woodland floor on the beaches, above the tree line or on cliffs', () => {
  for (const [x, z] of [[-21000, 6000], [30000, 0], [-40000, -30000], [52000, 12000]]) {
    assert.equal(canopyAt(x, z, 20), 0);
    assert.equal(canopyAt(x, z, CANOPY.altitude[2] + 1), 0);
    assert.equal(canopyAt(x, z, 600, .8), 0);
  }
});

test('the shader twin is generated from the same numbers', () => {
  assert.doesNotMatch(canopyShader, /undefined|NaN/);
  for (const n of [...CANOPY.core, ...CANOPY.regions, ...CANOPY.box]) assert.ok(canopyShader.includes(String(n)), `${n}`);
  assert.equal(canopyShader.split('{').length, canopyShader.split('}').length);
});
