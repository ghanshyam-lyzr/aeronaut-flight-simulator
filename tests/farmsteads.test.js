import test from 'node:test';
import assert from 'node:assert/strict';
import { farmsteads, nearFarmstead, nearRoad, hedgerowTrees, outerTrees, groundHeight } from '../src/world.js';
import { farmsteadSites, fieldAt } from '../src/farmland.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';
import { VILLAGES, WATER_LEVEL } from '../src/regions.js';
import { onLandmark } from '../src/landmarks.js';

test('farmsteads dot the farmland, the same every time', () => {
  const farms = farmsteads();
  assert.ok(farms.length > 400 && farms.length < 1500, `${farms.length} farmsteads`);
  assert.deepEqual(farmsteadSites(-30000, -10000, -10000, 10000), farmsteadSites(-30000, -10000, -10000, 10000));
  for (const farm of farms) {
    assert.ok(fieldAt(farm.x, farm.z).farmed);
    assert.deepEqual(farm.parts.slice(0, 2).map(p => p.kind), ['house', 'barn']);
  }
});

test('each farm stands on dry, flat ground clear of roads, airfields, villages and landmarks', () => {
  for (const farm of farmsteads()) {
    const where = `${farm.x.toFixed(0)}, ${farm.z.toFixed(0)}`;
    assert.ok(AIRPORTS.every(a => !inProtectedArea(a, farm.x, farm.z)), `farm on an airfield at ${where}`);
    assert.ok(VILLAGES.every(([cx, cz, spread]) => Math.hypot(farm.x - cx, farm.z - cz) >= spread * .7 + 80), `farm in a village at ${where}`);
    assert.ok(!onLandmark(farm.x, farm.z), `farm on a landmark at ${where}`);
    for (const p of farm.parts) {
      assert.ok(!nearRoad(p.x, p.z), `${p.kind} on a road at ${where}`);
      // The walls reach into the ground everywhere under them and rise a storey or more above it.
      const g = groundHeight(p.x, p.z);
      assert.ok(p.base > WATER_LEVEL && p.base < g - .5 && p.base > g - 12, `${p.kind} base ${p.base.toFixed(1)} on ground ${g.toFixed(1)} at ${where}`);
      assert.ok(p.top - g > 4 && p.top - g < 25, `${p.kind} height at ${where}`);
    }
  }
});

test('no tree grows in a farmyard', () => {
  for (const [i, j] of [[8, 16], [11, 15], [24, 18], [20, 26], [27, 16]]) for (const [x, , z] of hedgerowTrees(i, j)) assert.ok(!nearFarmstead(x, z), `hedgerow tree at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  for (const [i, j] of [[13, 8], [14, 6], [2, 9]]) for (const [x, , z] of outerTrees(i, j)) assert.ok(!nearFarmstead(x, z), `tree at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  for (const farm of farmsteads().slice(0, 50)) for (const p of farm.parts) assert.ok(nearFarmstead(p.x, p.z));
});
