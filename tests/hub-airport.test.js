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

test('airliners land, taxi, park and take off on loops, moving smoothly and staying on the ground until they fly', async () => {
  const { HUB_TRAFFIC, routeLegs, trafficPose } = await import('../src/hub-airport.js');
  assert.equal(HUB_TRAFFIC.length, 3);
  for (const route of HUB_TRAFFIC) {
    const timing = routeLegs(route);
    assert.ok(timing.moving > 120 && timing.period > timing.moving, `${route.name} runs a few minutes`);
    let last = null, airborne = 0, onRunway = 0;
    for (let t = -route.offset; t < timing.period - route.offset; t += .5) {
      const p = trafficPose(route, t, timing);
      if (!p.shown) { last = null; continue; }
      for (const v of [p.cross, p.along, p.y, p.yaw, p.pitch]) assert.ok(Number.isFinite(v));
      assert.ok(p.y >= -1e-9, 'never below the ground');
      if (p.y > 1) airborne++;
      if (p.y < 1 && Math.abs(p.cross) < 1 || Math.abs(p.cross + 1000) < 1) onRunway++;
      if (p.y === 0) assert.equal(p.pitch, 0, `${route.name} level on the ground`);
      if (p.y > 0 && p.y < 400 && route.name.startsWith('arrival')) assert.ok(p.pitch > 0 && p.pitch < .06, 'nose a little up on final');
      if (last) {
        const step = Math.hypot(p.cross - last.cross, p.along - last.along, p.y - last.y);
        assert.ok(step <= 65, `${route.name} no faster than 130 m/s at ${t}`);
      }
      last = p;
    }
    assert.ok(airborne > 20 && onRunway > 20, `${route.name} flies and uses a runway`);
    // It begins or ends at a stand on the apron, clear of the parked airliners.
    const stand = route.points.find(p => p.hold > 30);
    assert.ok(stand.cross > 300 && stand.cross < 400 && stand.along > 1100 && stand.along < 2300, `${route.name} stands on the apron`);
  }
  // Arrivals come down a 3° glide path to their runway; the departure rotates on 01R's centreline.
  for (const route of HUB_TRAFFIC.filter(r => r.name.startsWith('arrival'))) {
    const [final, touchdown] = route.points;
    assert.ok(Math.abs(Math.atan2(final.y, touchdown.along - final.along) * 180 / Math.PI - 3) < .2, `${route.name} on a 3° glide`);
    assert.equal(final.cross, touchdown.cross);
  }
  const departure = HUB_TRAFFIC.find(r => r.name.startsWith('departure'));
  const lift = departure.points.findIndex(p => p.y > 0);
  assert.equal(departure.points[lift - 1].cross, 0); assert.ok(departure.points[lift - 1].along > 1000 && departure.points[lift - 1].v > 70, 'rotates at speed on 01R');
});
