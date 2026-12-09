import test from 'node:test';
import assert from 'node:assert/strict';
import { HUB, hubStands } from '../src/hub-airport.js';
import { airportById, footprint, inProtectedArea, runwayDirection } from '../src/airports.js';
import { runwayPoint } from '../src/airfield.js';
import { groundHeight } from '../src/terrain.js';

const hub = airportById('calmeterre-international'), p = hub.parallel;

test('Calmeterre has a parallel runway, graded flat and protected like the main one', () => {
  assert.ok(p && p.cross === -1000 && p.width === 45 && p.along[1] - p.along[0] === 2800);
  const f = footprint(hub);
  assert.ok(f.cross[0] <= p.cross - p.width / 2 - 15 && f.along[0] <= p.along[0] - 60 && f.along[1] >= p.along[1] + 60);
  for (let along = p.along[0]; along <= p.along[1]; along += 100) for (const dx of [-p.width / 2, 0, p.width / 2]) {
    const q = runwayPoint(along, p.cross + dx, hub);
    assert.ok(Math.abs(groundHeight(q.x, q.z) - hub.elevation) < .05, `parallel flat at ${along}, ${dx}`);
    assert.ok(inProtectedArea(hub, q.x, q.z));
  }
  // Turned round, the parallel is on the other side and its distances count from the other end.
  const back = runwayDirection(hub, hub.reciprocal);
  assert.equal(back.parallel.cross, 1000);
  assert.deepEqual(back.parallel.along, [hub.runwayLength - p.along[1], hub.runwayLength - p.along[0]]);
});

test('every gate has an airliner on the apron, clear of the taxiways and runways', () => {
  const stands = hubStands();
  assert.equal(stands.length, HUB.piers.length * 2 * HUB.gates.length);
  for (const s of stands) {
    assert.ok(s.cross > HUB.taxiA + HUB.taxiWidth / 2 + 20, 'east of taxiway A');
    assert.ok(s.cross < HUB.terminal.cross[0] && s.along > HUB.apron.along[0] && s.along < HUB.apron.along[1], 'on the apron');
    assert.ok(Math.abs(Math.abs(s.along - HUB.piers.reduce((a, b) => Math.abs(b - s.along) < Math.abs(a - s.along) ? b : a)) - (HUB.pierWidth / 2 + 27.7)) < 1e-9, 'nose 8 m off its pier');
    const q = runwayPoint(s.along, s.cross, hub);
    assert.ok(Math.abs(groundHeight(q.x, q.z) - hub.elevation) < .05, 'on graded ground');
  }
  // No two airliners overlap (737: 39.5 m long, 35.8 m span).
  for (const a of stands) for (const b of stands) if (a !== b) assert.ok(Math.abs(a.cross - b.cross) >= 36 || Math.abs(a.along - b.along) >= 40);
});
