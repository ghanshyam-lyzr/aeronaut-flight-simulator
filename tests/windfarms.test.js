import test from 'node:test';
import assert from 'node:assert/strict';
import { WIND, windFarms, rotorAngle } from '../src/windfarms.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';
import { groundHeight } from '../src/terrain.js';
import { VILLAGES, WATER_LEVEL } from '../src/regions.js';

const farms = windFarms(), turbines = farms.flatMap(f => f.turbines);

test('wind farms stand in several regions, the same every time', () => {
  assert.equal(farms.length, WIND.farms);
  assert.deepEqual(windFarms(), farms);
  assert.ok(new Set(farms.map(f => f.region)).size >= 4, 'spread over the regions');
  for (const f of farms) assert.ok(f.turbines.length >= WIND.turbines[0]);
});

test('every turbine is well clear of the airfields, their approaches and the villages', () => {
  for (const t of turbines) {
    const where = `${t.x.toFixed(0)}, ${t.z.toFixed(0)}`;
    // The whole rotor disc, not just the tower.
    for (const [dx, dz] of [[0, 0], [WIND.blade, 0], [-WIND.blade, 0], [0, WIND.blade], [0, -WIND.blade]]) {
      assert.ok(AIRPORTS.every(a => !inProtectedArea(a, t.x + dx, t.z + dz)), `turbine in an airfield's protected area at ${where}`);
    }
    assert.ok(AIRPORTS.every(a => Math.hypot(t.x - a.x, t.z - a.z) > 5000), `turbine near an airfield at ${where}`);
    assert.ok(VILLAGES.every(([x, z]) => Math.hypot(t.x - x, t.z - z) > 1000), `turbine in a village at ${where}`);
    assert.ok(t.ground > WATER_LEVEL + 20 && Math.abs(t.ground - groundHeight(t.x, t.z)) < 1e-9);
  }
});

test('rotors turn at a steady rate of about a quarter turn a second', () => {
  for (const t of turbines) {
    const rate = (rotorAngle(t, 10) - rotorAngle(t, 0)) / 10;
    assert.ok(rate > 1 && rate < 2, `${rate.toFixed(2)} rad/s`);
  }
});
