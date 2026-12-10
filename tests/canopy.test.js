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

test('the woods have ragged outlines, stands of one kind of tree, and cast their shadow on the meadow', async () => {
  const { edgeDetail, standAt } = await import('../src/canopy.js');
  // Edge detail varies over tens of metres, so an outline turns every few dozen metres, not once a kilometre.
  let turns = 0, last = null;
  for (let x = -25000; x < -15000; x += 25) { const s = Math.sign(edgeDetail(x, 4000)); if (last !== null && s !== last) turns++; last = s; }
  assert.ok(turns > 40, `${turns} turns in 10 km`);
  // Stands some 130 m across: neighbours alike, distant points not.
  let same = 0, far = 0;
  for (let k = 0; k < 400; k++) { const x = -20000 + k * 97, z = 3000 + k * 61; if (Math.abs(standAt(x, z) - standAt(x + 8, z)) < .05) same++; if (Math.abs(standAt(x, z) - standAt(x + 900, z)) > .15) far++; }
  assert.ok(same > 360 && far > 100, `${same} ${far}`);
  for (const part of ['toSun', 'canopyCover(p + toSun * 14.', `${CANOPY.stand}`, `${CANOPY.edge[2]}`]) assert.ok(canopyShader.includes(part), part);
});
