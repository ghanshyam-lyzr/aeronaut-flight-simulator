import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { stepSpin, SPIN_RATE } from '../src/handling.js';

const FREE = Object.keys(FLEET).filter(id => FLEET[id].flight.aerobatic);
const CONVENTIONAL = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft && !FLEET[id].flight.aerobatic);
const dt = 1 / 120;

// High above flat ground at idle: pull to the stall, then hold `controls` for `seconds`.
function stallThen(id, controls, seconds) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  s.position.y = 3000; Object.assign(s, { throttle: 0, spool: 0 });
  for (let i = 0; i < 120 * 30 && !s.stalled; i++) flight.update(dt, { pitch: 1 });
  assert.ok(s.stalled, `${id} reached the stall`);
  let turned = 0, heading = s.heading;
  for (let i = 0; i < seconds * 120; i++) {
    flight.update(dt, controls);
    turned += Math.atan2(Math.sin(s.heading - heading), Math.cos(s.heading - heading)); heading = s.heading;
  }
  return { flight, s, turned };
}

test('a spin starts only from a stall with rudder held, and opposite rudder recovers it', () => {
  assert.equal(stepSpin(0, false, 1, false, 1), 0, 'no stall, no spin');
  assert.equal(stepSpin(0, true, 0.5, false, 1), 0, 'too little rudder');
  assert.ok(stepSpin(0, true, 1, false, 0.5) > 0 && stepSpin(0, true, -1, false, 0.5) < 0, 'the rudder sets the direction');
  let spin = SPIN_RATE, t = 0;
  while (spin && t < 10) { spin = stepSpin(spin, true, -1, false, dt); t += dt; }
  assert.ok(t < 3, `opposite rudder stops it in ${t.toFixed(2)} s`);
  let neutral = SPIN_RATE; for (let i = 0; i < 120 * 3; i++) neutral = stepSpin(neutral, true, 0, false, dt);
  assert.ok(neutral > 0.5, 'released rudder winds a spin down only slowly');
  let held = 0.5; for (let i = 0; i < 120 * 5; i++) held = stepSpin(held, true, 1, false, dt);
  assert.ok(held > 0.98 * SPIN_RATE, 'pro-spin rudder develops it fully');
});

test('free-attitude types spin when rudder is held through the stall, descending stalled and turning', () => {
  for (const id of FREE) {
    for (const yaw of [1, -1]) {
      const { s, turned } = stallThen(id, { pitch: 1, yaw }, 6);
      assert.ok(Math.sign(s.spin) === yaw && Math.abs(s.spin) > 2, `${id} spins ${yaw > 0 ? 'right' : 'left'}: ${s.spin}`);
      assert.ok(s.stalled && s.speed < FLEET[id].flight.stallSpeed, `${id} stays stalled at ${s.speed.toFixed(1)} m/s`);
      assert.ok(s.verticalSpeed < -8, `${id} descends at ${s.verticalSpeed.toFixed(1)} m/s`);
      assert.ok(Math.sign(turned) === yaw && Math.abs(turned) > Math.PI * 2, `${id} turned ${(turned / Math.PI / 2).toFixed(2)} turns`);
      assert.ok(!s.crashed, id);
    }
  }
});

test('opposite rudder and a released stick end the spin, and the dive recovers flying speed', () => {
  for (const id of FREE) {
    const { flight, s } = stallThen(id, { pitch: 1, yaw: 1 }, 6);
    let t = 0;
    while (s.spin && t < 10) { flight.update(dt, { yaw: -1 }); t += dt; }
    assert.equal(s.spin, 0, `${id} recovered`);
    assert.ok(t < 4, `${id} stopped rotating ${t.toFixed(1)} s after opposite rudder`);
    for (let i = 0; i < 120 * 6 && s.stalled; i++) flight.update(dt, {});
    assert.ok(!s.stalled && !s.crashed, `${id} flies again at ${s.speed.toFixed(1)} m/s`);
  }
});

test('a stall without rudder does not spin, and conventional types never spin', () => {
  for (const id of FREE) assert.equal(stallThen(id, { pitch: 1 }, 4).s.spin, 0, `${id} without rudder`);
  for (const id of CONVENTIONAL) {
    const flight = new FlightController(() => 78, id), s = flight.state;
    s.position.y = 3000; Object.assign(s, { throttle: 0, spool: 0, speed: FLEET[id].flight.stallSpeed * 0.8 });
    for (let i = 0; i < 120 * 4; i++) flight.update(dt, { pitch: 1, yaw: 1 });
    assert.equal(s.spin, 0, `${id} stalls in the ordinary way`);
  }
});
