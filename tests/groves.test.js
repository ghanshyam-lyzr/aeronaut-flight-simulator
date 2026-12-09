import test from 'node:test';
import assert from 'node:assert/strict';
import { groveTrees, nearRoad, nearFarmstead, GROVE_CELLS, groundHeight } from '../src/world.js';
import { canopyAt } from '../src/canopy.js';
import { inField } from '../src/farmland.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';

const cells = [[20, 32], [22, 30], [48, 36], [40, 52], [30, 28], [54, 32], [16, 24]];

test('groves fill the woodland floor near the camera, the same every time', () => {
  assert.deepEqual(groveTrees(22, 30), groveTrees(22, 30));
  let n = 0;
  for (const [i, j] of cells) {
    assert.ok(i < GROVE_CELLS && j < GROVE_CELLS);
    for (const [x, y, z] of groveTrees(i, j)) { n++; assert.ok(canopyAt(x, z, y + 2) >= .55, `tree off the woodland floor at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
  }
  assert.ok(n > 1000, `${n} grove trees`);
});

test('grove trees keep off roads, farmyards, fields and airfields', () => {
  for (const [i, j] of cells) for (const [x, y, z] of groveTrees(i, j)) {
    const where = `${x.toFixed(0)}, ${z.toFixed(0)}`;
    assert.ok(!nearRoad(x, z), `on a road at ${where}`);
    assert.ok(!nearFarmstead(x, z), `in a farmyard at ${where}`);
    const h = y + 2, slope = 1 - 1 / Math.hypot(1, (groundHeight(x + 16, z) - h) / 16, (groundHeight(x, z + 16) - h) / 16);
    assert.ok(!inField(x, z, slope, h), `in a field at ${where}`);
    assert.ok(AIRPORTS.every(a => !inProtectedArea(a, x, z)), `on an airfield at ${where}`);
  }
});
