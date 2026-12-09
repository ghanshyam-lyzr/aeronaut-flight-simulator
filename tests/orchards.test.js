import test from 'node:test';
import assert from 'node:assert/strict';
import { orchardSpots, fieldAt, ORCHARD } from '../src/farmland.js';
import { orchardTrees, nearHomestead, nearRoad, nearFarmstead, ORCHARD_NEAR } from '../src/world.js';

const spots = (x0, z0, size) => [...orchardSpots(x0, z0, size)].flat();
const key = ([x, z]) => `${x.toFixed(3)},${z.toFixed(3)}`;

test('orchards fill the farmed fallow fields in rows, kept in from the hedges', () => {
  const all = spots(-24000, 0, 2200);
  assert.ok(all.length > 500, `${all.length} spots`);
  for (const [x, z] of all) {
    const f = fieldAt(x, z);
    assert.ok(f.farmed && f.crop >= ORCHARD.crop, `not in a fallow field at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(f.side > ORCHARD.margin - 1 && f.end > ORCHARD.margin - 1, `in a hedge at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('orchard spots are fixed and split cleanly into smaller squares', () => {
  const x0 = -24000, z0 = 0, size = 2200, whole = spots(x0, z0, size);
  assert.deepEqual(whole, spots(x0, z0, size));
  const parts = [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([i, j]) => spots(x0 + i * size / 2, z0 + j * size / 2, size / 2));
  assert.deepEqual(new Set(parts.map(key)), new Set(whole.map(key)));
});

test('planted orchards stand near a home, off roads and farmyards, as small trees', () => {
  let n = 0;
  for (const [i, j] of [[21, 32], [20, 32], [22, 30], [48, 36]]) for (const [x, , z, , , broadleaf, scale] of orchardTrees(i, j)) {
    n++;
    assert.ok(broadleaf && scale < .5, 'a full-size tree');
    assert.ok(!nearRoad(x, z) && !nearFarmstead(x, z), `on a road or in a farmyard at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(nearHomestead(x, z) || nearHomestead(x + ORCHARD_NEAR, z) || nearHomestead(x - ORCHARD_NEAR, z) || nearHomestead(x, z + ORCHARD_NEAR) || nearHomestead(x, z - ORCHARD_NEAR), `far from any home at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  assert.ok(n > 300, `${n} orchard trees`);
});
