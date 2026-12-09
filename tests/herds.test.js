import test from 'node:test';
import assert from 'node:assert/strict';
import { herds, nearFarmstead, HERD } from '../src/world.js';
import { fieldAt } from '../src/farmland.js';

const all = herds(), animals = all.flatMap(h => h.animals);

test('cows and sheep graze by the farms, the same every time', () => {
  assert.ok(all.length > 150, `${all.length} herds`);
  assert.ok(animals.length > 2000, `${animals.length} animals`);
  assert.deepEqual(herds(), all);
  const cows = all.filter(h => h.cows).length / all.length;
  assert.ok(cows > .4 && cows < .8, `${cows.toFixed(2)} of herds are cattle`);
  for (const h of all) assert.ok(h.animals.length >= 4 && h.animals.length <= HERD.size[0] + HERD.size[1]);
});

test('every animal stands on pasture, clear of the hedges, lanes and farmyards', () => {
  for (const o of animals) {
    const f = fieldAt(o.x, o.z), where = `${o.x.toFixed(0)}, ${o.z.toFixed(0)}`;
    assert.ok(f.farmed && f.crop < .16, `not on pasture at ${where}`);
    assert.ok(f.side >= 3 && f.end >= 3, `in a hedge at ${where}`);
  }
  for (const h of all) assert.ok(!nearFarmstead(h.x, h.z), 'a herd in a farmyard');
});
