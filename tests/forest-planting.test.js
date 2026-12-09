import test from 'node:test';
import assert from 'node:assert/strict';
import { plantForest, FOREST_SEEDS } from '../src/world.js';

test('the forest plants the same plain trees every time, so a worker plants what the main thread would', () => {
  const first = plantForest(), again = plantForest();
  assert.deepEqual(again, first, 'its own seeded sequences: nothing else drawn before it moves a tree');
  assert.ok(first.length > 50, `${first.length} stands`);
  const trees = first.flat();
  assert.ok(trees.length > 50000, `${trees.length} trees`);
  // Plain numbers only, which a worker can post back: x, y, z, size and tone.
  for (const tree of trees) assert.ok(tree.length === 5 && tree.every(Number.isFinite));
  assert.deepEqual(FOREST_SEEDS, { valley: 784391, regions: 1928371 });
});
