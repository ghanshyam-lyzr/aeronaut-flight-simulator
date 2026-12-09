import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { PROP_TORQUE, propTorque, propTorqueAirRate, climbPower } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const SINGLE_PROP = Object.keys(PROP_TORQUE);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const deg = a => a * 180 / Math.PI;

// A full-power climb starting just above 1.3 × the clean stall speed, nose 7° up, for `seconds`.
function climb(id, seconds = 10, rudder = false) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  Object.assign(s, { speed: flight.type.flight.stallSpeed * 1.3, throttle: 1, spool: 1, pitch: 0.12 });
  for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, { yaw: rudder ? Math.max(-1, Math.min(1, -angle(s.heading) * 20)) : 0 });
  return s;
}

test('in the air the prop yaws left only at climb power, strongest near the stall', () => {
  assert.equal(climbPower(0.72), 0, 'cruise power (every type cruises at 72%)');
  assert.equal(climbPower(0.5), 0);
  assert.equal(climbPower(0.875), 0.5);
  assert.equal(climbPower(1), 1);
  assert.equal(propTorqueAirRate(1, 30, 25, 0), 0);
  assert.equal(propTorqueAirRate(1, 0, 25, 0.05), 0);
  assert.equal(propTorqueAirRate(1, 30, 25, 0.05), -0.05, 'full strength up to 1.2 × stall');
  assert.ok(Math.abs(propTorqueAirRate(1, 60, 25, 0.05) + 0.05 / 16) < 1e-12, 'a sixteenth at twice that speed');
  assert.equal(propTorqueAirRate(0.72, 30, 25, 0.05), -0);
});

test('cruise is undisturbed, with or without assist', () => {
  for (const id of FIXED_WING) {
    const flight = new FlightController(() => 78, id), s = flight.state;
    for (let i = 0; i < 120 * 10; i++) flight.update(1 / 120, {});
    assert.equal(s.heading, 0, `${id} cruises straight`);
  }
});

test('a full-power climb drifts left in single props only; right rudder holds the heading', () => {
  for (const id of FIXED_WING) {
    const s = climb(id);
    assert.ok(!s.crashed, id);
    if (SINGLE_PROP.includes(id)) {
      assert.ok(deg(angle(s.heading)) < -0.5, `${id} drifts left: ${deg(angle(s.heading)).toFixed(2)}°`);
      assert.ok(deg(angle(s.heading)) > -15, `${id} drifts gently: ${deg(angle(s.heading)).toFixed(2)}°`);
      const held = climb(id, 10, true);
      assert.ok(Math.abs(deg(angle(held.heading))) < 0.5, `${id} held by rudder: ${deg(angle(held.heading)).toFixed(2)}°`);
    } else assert.equal(s.heading, 0, `${id} has no propeller torque`);
  }
  // The big radial swings hardest.
  assert.ok(angle(climb('warbird').heading) < angle(climb('trainer').heading));
  for (const id of SINGLE_PROP) assert.ok(propTorque(FLEET[id]) > 0);
});
