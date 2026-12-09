import test from 'node:test';
import assert from 'node:assert/strict';
import { villageStreets, onRoad, groundHeight, STREETS } from '../src/world.js';
import { nearChurch } from '../src/landmarks.js';
import { AIRPORTS, footprint, localCoordinates } from '../src/airports.js';
import { VILLAGES } from '../src/regions.js';
import { inCity } from '../src/city.js';

// The city's streets replace Calmeterre's village streets.
const villages = VILLAGES.filter(([x, z]) => !inCity(x, z));

const streets = villageStreets(), houses = streets.flatMap(s => s.houses);

test('every village grows streets lined with houses, the same every time', () => {
  assert.ok(streets.length >= villages.length * STREETS.streets[0], `${streets.length} streets`);
  assert.ok(houses.length > villages.length * 20, `${houses.length} street houses`);
  assert.deepEqual(villageStreets().map(s => s.houses.length), streets.map(s => s.houses.length));
});

test('street houses keep off each other, the roads, the churches and the airfields', () => {
  houses.forEach((o, i) => {
    const where = `${o.x.toFixed(0)}, ${o.z.toFixed(0)}`, g = groundHeight(o.x, o.z);
    assert.ok(!onRoad(o.x, o.z), `house on a road at ${where}`);
    assert.ok(!nearChurch(o.x, o.z), `house on a church's ground at ${where}`);
    for (const a of AIRPORTS) {
      const { along, cross } = localCoordinates(a, o.x, o.z), f = footprint(a);
      assert.ok(!(along > f.along[0] - 40 && along < f.along[1] + 40 && cross > f.cross[0] - 40 && cross < f.cross[1] + 40), `house on ${a.id} at ${where}`);
    }
    assert.ok(o.base < g - .5 && o.top - g > 5 && o.top - g < 12, `house set into the ground at ${where}`);
    for (const p of houses.slice(Math.max(0, i - 40), i)) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= p.r + o.r - 1e-9, `houses overlap at ${where}`);
  });
});

test('the streets stay on dry land', () => {
  for (const { points } of streets) for (const [x, z] of points) assert.ok(groundHeight(x, z) >= 16, `street in the water at ${x.toFixed(0)}, ${z.toFixed(0)}`);
});

test('existing houses keep their ground', () => {
  const existing = [{ x: VILLAGES[4][0], z: VILLAGES[4][1], w: 30, d: 30 }];
  for (const o of villageStreets(existing).flatMap(s => s.houses)) assert.ok(Math.hypot(o.x - existing[0].x, o.z - existing[0].z) >= 16.5 + o.r - 1e-9);
});
