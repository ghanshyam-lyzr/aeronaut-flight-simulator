import test from 'node:test';
import assert from 'node:assert/strict';
import { PARKED, parkingSpots, apronFrame } from '../src/airfield-dressing.js';
import { AIRPORTS, ALPINE_FIELD, inProtectedArea } from '../src/airports.js';
import { groveTrees, hedgerowTrees, GROVE_CELL, HEDGE_CELL } from '../src/world.js';
import { WORLD } from '../src/regions.js';

const span = { airliner: 36, regional: 27, commuter: 19 };

test('every field but the hub has aircraft parked on its apron, in a row clear of the runway and of each other', () => {
  for (const airport of AIRPORTS) {
    if (airport.parallel) continue;
    assert.ok(PARKED[airport.kind]?.length, `${airport.id}: a fleet for ${airport.kind}`);
    const spots = parkingSpots(airport), { side, near, far, along } = apronFrame(airport);
    assert.ok(spots.length >= 1, `${airport.id} has parked aircraft`);
    for (const s of spots) {
      assert.ok(PARKED[airport.kind].includes(s.type));
      assert.ok((s.cross - near) * side > 10 && (far - s.cross) * side > 25, `${airport.id} ${s.type} between taxi lane and buildings`);
      assert.ok(s.along > along[0] && s.along < along[1], `${airport.id} ${s.type} on the apron`);
      assert.ok(Math.abs(s.cross) > airport.runwayWidth / 2 + 30, 'clear of the runway');
      assert.ok(Math.abs(Math.abs(s.yaw) - Math.PI / 2) < 1e-9, 'nose toward the runway');
    }
    for (let i = 1; i < spots.length; i++) {
      const a = spots[i - 1], b = spots[i], room = ((span[a.type] ?? 15) + (span[b.type] ?? 15)) / 2;
      assert.ok(b.along - a.along >= room - 1e-9, `${airport.id}: ${a.type} and ${b.type} wingtips clear`);
    }
  }
  // Alpine Field's aircraft stand in front of its terminal (x 95–125 in its frame), not in it.
  for (const s of parkingSpots(ALPINE_FIELD)) assert.ok(s.cross < 95 - 8);
});

test('groves and hedgerows keep off Alpine Field and its approaches', () => {
  const cell = (v, size) => Math.floor((v - WORLD.minX) / size);
  let checked = 0;
  for (const [size, plant] of [[GROVE_CELL, groveTrees], [HEDGE_CELL, hedgerowTrees]]) {
    const i0 = cell(ALPINE_FIELD.x - 2500, size), i1 = cell(ALPINE_FIELD.x + 2500, size), j0 = cell(ALPINE_FIELD.z - 3500, size), j1 = cell(ALPINE_FIELD.z + 3500, size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [x, , z] of plant(i, j)) {
      assert.ok(!inProtectedArea(ALPINE_FIELD, x, z), `tree at ${x.toFixed(0)}, ${z.toFixed(0)}`); checked++;
    }
  }
  assert.ok(checked > 0, 'some trees near the field to check');
});
