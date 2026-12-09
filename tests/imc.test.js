import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { Autopilot, approachGeometry, FEET } from '../src/autopilot.js';
import { IMC_BASE, IMC_TOPS, cloudDepth } from '../src/imc-layer.js';
import { airportById } from '../src/airports.js';
import { runwayPoint } from '../src/airfield.js';
import { groundHeight } from '../src/world.js';

test('the overcast: base 400 ft and tops 3,300 ft above the field; the veil eases in at both boundaries', () => {
  assert.ok(Math.abs(IMC_BASE - 400 * FEET) < 1e-9 && Math.abs(IMC_TOPS - 3300 * FEET) < 1e-9);
  assert.equal(cloudDepth(100, 200, 1000), 0);
  assert.equal(cloudDepth(1100, 200, 1000), 0);
  assert.equal(cloudDepth(600, 200, 1000), 1);
  assert.ok(cloudDepth(205, 200, 1000) > 0 && cloudDepth(205, 200, 1000) < 1, 'just inside the base');
  assert.ok(cloudDepth(995, 200, 1000) > 0 && cloudDepth(995, 200, 1000) < 1, 'just under the tops');
});

test('an IMC approach: from above the deck the autopilot flies the ILS through the cloud and breaks out above minimums', () => {
  const field = airportById('alpine-field'), t = runwayPoint(0, 0, field);
  const runway = { x: t.x, z: t.z, heading: field.heading, elevation: field.elevation, name: 'QAAF 36' };
  const base = field.elevation + IMC_BASE, tops = field.elevation + IMC_TOPS;
  for (const id of ['airliner', 'trainer', 'jet']) {
    const flight = new FlightController(groundHeight, id), s = flight.state, type = flight.type, ap = new Autopilot();
    const fx = Math.sin(field.heading), fz = -Math.cos(field.heading), dist = 20000, wheel = type.groundClearance ?? 2.8;
    // As imcApproach in src/main.js places it.
    s.position.set(t.x - fx * dist, field.elevation + wheel + Math.tan(3 * Math.PI / 180) * (dist + 300), t.z - fz * dist);
    Object.assign(s, { heading: field.heading, pitch: 0, bank: 0, gearDown: true, speed: (type.landing?.speed || 40) * 1.25, throttle: 0.6, spool: 0.6 });
    if (!type.noFlaps) s.flaps = 1;
    flight.setQuaternion();
    ap.setRunway({ ...runway, approachSpeed: (type.landing?.speed || 40) * 1.1 });
    ap.engage(flight); ap.toggleAutothrottle(flight); ap.setApproach(flight);
    assert.ok(s.position.y > tops, `${id} starts above the deck`);
    let inCloud = 0, brokeOut = null, time = 0;
    while (time < 900 && ap.engaged && !s.crashed) {
      flight.update(1 / 120, ap.command(flight, 1 / 120, {})); time += 1 / 120;
      if (cloudDepth(s.position.y, base, tops) > 0) inCloud += 1 / 120;
      if (brokeOut === null && inCloud > 0 && s.position.y < base) brokeOut = approachGeometry(s.position, runway, wheel);
    }
    assert.equal(ap.lastEvent, 'minimums', `${id}: ${ap.lastEvent}`);
    assert.ok(inCloud > 60, `${id} spent ${inCloud.toFixed(0)} s in cloud`);
    assert.ok(brokeOut && Math.abs(brokeOut.cross) < 10 && brokeOut.distance > 1500, `${id} broke out on the centreline ${(brokeOut?.distance / 1000).toFixed(1)} km out`);
    assert.ok(!s.stalled, id);
  }
});
