import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { createAircraft } from '../src/aircraft.js';
import { SPEEDBRAKE_SHARE } from '../src/fleet-models.js';

const run = (flight, seconds) => { for (let i = 0; i < seconds * 60; i++) flight.update(1 / 60, {}); };
const BRAKED = ['regional', 'widebody', 'airliner'];

for (const id of BRAKED) test(`${FLEET[id].name}: speedbrakes cost airspeed in flight and give it back when stowed`, () => {
  const flight = new FlightController(() => 0, id), s = flight.state;
  s.position.y = 3000; run(flight, 30);
  const cruise = s.speed;
  assert.equal(flight.toggleSpeedbrake(), 1); assert.equal(s.speedbrake, 1);
  run(flight, 40);
  assert.ok(cruise - s.speed > FLEET[id].flight.speedbrakeDrag * 0.8, `${cruise} → ${s.speed}`);
  assert.equal(s.crashed, false);
  assert.equal(flight.toggleSpeedbrake(), 0); run(flight, 40);
  assert.ok(Math.abs(s.speed - cruise) < 1, `recovers ${s.speed}`);
  flight.toggleSpeedbrake(); flight.reset(); assert.equal(s.speedbrake, 0, 'a new flight starts stowed');
});

test('aircraft without speedbrakes ignore the lever', () => {
  for (const [id, type] of Object.entries(FLEET)) if (!BRAKED.includes(id)) {
    const flight = new FlightController(() => 0, id);
    assert.equal(type.flight.speedbrakeDrag, undefined, id);
    assert.equal(flight.toggleSpeedbrake(), null, id); assert.equal(flight.state.speedbrake, 0, id);
  }
});

for (const id of BRAKED) test(`${FLEET[id].name}: the spoiler panels stand half up as speedbrakes in flight and fold when stowed`, () => {
  const a = createAircraft(id), s = { flightTime: 10, grounded: false, spool: 0.6, speed: 120, gearDown: false, flaps: 0, bank: 0, pitch: 0, heading: 0, speedbrake: 1 };
  for (let i = 0; i < 24; i++) a.update(1 / 60, 0.6, s);
  assert.ok(a.spoilers > 0.2 && a.spoilers < SPEEDBRAKE_SHARE, 'on their way out');
  for (let i = 0; i < 60; i++) a.update(1 / 60, 0.6, s);
  assert.equal(a.spoilers, SPEEDBRAKE_SHARE);
  s.speedbrake = 0;
  for (let i = 0; i < 120; i++) a.update(1 / 60, 0.6, s);
  assert.equal(a.spoilers, 0);
  a.dispose();
});
