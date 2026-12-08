import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { hedgerowSpots, fieldAt, farmable } from '../src/farmland.js';
import { buildVillages, hedgerowTrees, nearRoad, HEDGE_CELL } from '../src/world.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';
import { WORLD } from '../src/regions.js';

const spots = (x0, z0, size) => [...hedgerowSpots(x0, z0, size)].flat();
const key = ([x, z]) => `${x.toFixed(3)},${z.toFixed(3)}`;

test('treeline spots are fixed, stay in their square and split cleanly into smaller squares', () => {
  const x0 = -24000, z0 = -2000, size = 4000, whole = spots(x0, z0, size);
  assert.deepEqual(whole, spots(x0, z0, size));
  assert.ok(whole.length > 200, `${whole.length} spots`);
  for (const [x, z] of whole) assert.ok(x >= x0 && x < x0 + size && z >= z0 && z < z0 + size);
  const parts = [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([i, j]) => spots(x0 + i * size / 2, z0 + j * size / 2, size / 2));
  assert.deepEqual(new Set(parts.map(key)), new Set(whole.map(key)));
  assert.equal(parts.length, whole.length);
});

test('every treeline tree stands beside a farmed field', () => {
  for (const [x, z] of spots(52000, 12000, 3000)) {
    const beside = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].some(([dx, dz]) => fieldAt(x + dx, z + dz).farmed);
    assert.ok(beside, `${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('hedgerow trees keep off the water, the airfields and the roads', () => {
  buildVillages(new THREE.Scene());
  const cells = WORLD.size / HEDGE_CELL;
  let n = 0;
  for (const [i, j] of [[8, 16], [11, 15], [24, 18], [20, 26], [15, 14], [27, 16]]) {
    assert.ok(i < cells && j < cells);
    for (const [x, y, z] of hedgerowTrees(i, j)) {
      n++;
      assert.ok(y + 2 >= 24, `tree in water at ${x}, ${z}`);
      assert.ok(!nearRoad(x, z), `tree on a road at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      assert.ok(AIRPORTS.every(a => !inProtectedArea(a, x, z)), `tree on an airfield at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
  assert.ok(n > 500, `${n} trees`);
});

test('slope only ever makes ground less farmable, so planting may judge flat ground first', () => {
  // plantHedgerows skips the slope (two more ground heights) where farmable(0, h) already rules a spot out.
  for (let h = -40; h < 1400; h += .73) {
    const flat = farmable(0, h);
    for (let slope = 0; slope <= 1; slope += .0125) assert.ok(farmable(slope, h) <= flat, `${slope} at ${h}`);
  }
});
