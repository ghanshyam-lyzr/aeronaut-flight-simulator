import test from 'node:test';
import assert from 'node:assert/strict';
import { hamlets, farmsteads, nearFarmstead, groundHeight, outerTrees, hedgerowTrees, HAMLET } from '../src/world.js';
import { AIRPORTS, footprint, localCoordinates } from '../src/airports.js';
import { VILLAGES, WATER_LEVEL } from '../src/regions.js';

const all = hamlets(), houses = all.flatMap(h => h.houses);

test('hamlets line the roads, the same every time', () => {
  assert.ok(all.length > 40, `${all.length} hamlets`);
  assert.ok(houses.length > 300, `${houses.length} houses`);
  assert.deepEqual(hamlets(), all);
  for (const h of all) assert.ok(h.houses.length >= 1 && h.houses.length <= HAMLET.houses[0] + HAMLET.houses[1]);
});

test('houses stand on dry ground, apart, clear of airfields, villages and farms', () => {
  const farms = farmsteads().flatMap(f => f.parts);
  for (const h of all) {
    assert.ok(VILLAGES.every(([cx, cz, spread]) => Math.hypot(h.x - cx, h.z - cz) >= spread * .7 + 300), 'a hamlet inside a village');
    h.houses.forEach((o, i) => {
      const where = `${o.x.toFixed(0)}, ${o.z.toFixed(0)}`, g = groundHeight(o.x, o.z);
      assert.ok(o.base < g - .5 && o.base > WATER_LEVEL, `house base ${o.base.toFixed(1)} on ground ${g.toFixed(1)} at ${where}`);
      assert.ok(o.top - g > 5 && o.top - g < 11, `house height at ${where}`);
      for (const a of AIRPORTS) {
        const { along, cross } = localCoordinates(a, o.x, o.z), f = footprint(a);
        assert.ok(!(along > f.along[0] - 40 && along < f.along[1] + 40 && cross > f.cross[0] - 40 && cross < f.cross[1] + 40), `house on ${a.id} at ${where}`);
      }
      for (const p of h.houses.slice(0, i)) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) > 8, `houses overlap at ${where}`);
      assert.ok(farms.every(p => Math.hypot(p.x - o.x, p.z - o.z) > 45), `house in a farmyard at ${where}`);
    });
  }
});

test('no tree grows through a hamlet house', () => {
  for (const o of houses.slice(0, 80)) assert.ok(nearFarmstead(o.x, o.z));
  for (const [i, j] of [[13, 8], [14, 6], [2, 9]]) for (const [x, , z] of outerTrees(i, j)) {
    assert.ok(houses.every(o => Math.hypot(o.x - x, o.z - z) > Math.max(o.w, o.d) / 2), `tree in a house at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});
