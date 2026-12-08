import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { FLEET } from '../src/fleet.js';
import { GROUND_TURN_RATE, GROUND_GRIP, TAXI_STEER_SPEED, groundTurnRate, groundSteerRate } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const ROTORCRAFT = Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

// A grounded aircraft rolling steadily at `speed`: the spool's ground-thrust target equals that speed.
function rolling(id, speed) {
  const f = FLEET[id].flight, flight = new FlightController(() => 78, id);
  // Prop torque is measured on its own (tests/prop-torque.test.js).
  flight.type = { ...flight.type, flight: { ...flight.type.flight, propTorque: 0 } };
  const s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
  const spool = speed ? 0.2 + speed / f.groundThrust : 0;
  Object.assign(s, { speed, throttle: spool, spool });
  return flight;
}
function steer(flight, controls, seconds, rate = 120) {
  for (let i = 0; i < seconds * rate; i++) flight.update(1 / rate, controls);
  return flight.state;
}

test('every fixed-wing type has a tuned taxi turn rate; light types turn tighter than heavy jets', () => {
  for (const id of FIXED_WING) {
    assert.equal(groundTurnRate(FLEET[id]), GROUND_TURN_RATE[id], `${id} is tuned explicitly`);
    assert.ok(groundTurnRate(FLEET[id]) >= 0.2 && groundTurnRate(FLEET[id]) <= 0.6, id);
  }
  for (const id of ROTORCRAFT) assert.equal(groundTurnRate(FLEET[id]), 0);
  assert.ok(groundTurnRate(FLEET.trainer) > groundTurnRate(FLEET.airliner));
  assert.ok(groundTurnRate(FLEET.airliner) > groundTurnRate(FLEET.widebody));
});

test('the steering law builds from a standstill, peaks at taxi speed and stays within tyre grip at speed', () => {
  assert.equal(groundSteerRate(1, 0, 0.5), 0);
  assert.equal(groundSteerRate(1, -2, 0.5), 0);
  assert.ok(Math.abs(groundSteerRate(1, TAXI_STEER_SPEED / 2, 0.5) - 0.25) < 1e-12);
  assert.ok(Math.abs(groundSteerRate(-1, TAXI_STEER_SPEED, 0.5) + 0.5) < 1e-12);
  for (const id of FIXED_WING) {
    const max = groundTurnRate(FLEET[id]);
    let previous = 0;
    for (let v = 0.25; v <= 90; v += 0.25) {
      const rate = groundSteerRate(1, v, max);
      assert.ok(rate * v <= GROUND_GRIP + 1e-9, `${id} at ${v} m/s pulls ${rate * v} m/s²`);
      assert.ok(rate <= max + 1e-12, id);
      // Continuous: no jump in authority as the aircraft speeds up.
      assert.ok(Math.abs(rate - previous) <= max / TAXI_STEER_SPEED * 0.25 + 1e-9, `${id} at ${v} m/s: ${previous} → ${rate}`);
      previous = rate;
    }
  }
});

test('a parked aircraft cannot pivot on the spot with rudder or yoke', () => {
  for (const id of FIXED_WING) {
    const flight = rolling(id, 0), s = steer(flight, { yaw: 1, roll: 1, brake: 1 }, 3);
    assert.equal(s.heading, 0, id);
    assert.ok(s.grounded, id);
  }
});

test('at taxi speed full rudder turns at the type rate; yoke adds to it without exceeding full steering', () => {
  for (const id of FIXED_WING) {
    const flight = rolling(id, 6), start = flight.state.heading;
    const s = steer(flight, { yaw: 1 }, 1);
    const turned = angle(s.heading - start);
    const expected = groundSteerRate(1, 6, groundTurnRate(FLEET[id]));
    assert.ok(Math.abs(turned - expected) < 0.02, `${id}: ${turned} rad vs ${expected}`);
    const both = steer(rolling(id, 6), { yaw: 1, roll: 1 }, 1);
    assert.ok(Math.abs(angle(both.heading) - turned) < 0.02, `${id}: yoke and rudder together stay at full steering`);
    const left = steer(rolling(id, 6), { yaw: -1 }, 1);
    assert.ok(Math.abs(angle(left.heading) + turned) < 1e-9, `${id} steers symmetrically`);
  }
  // A light single turns around in a much tighter circle than a widebody at the same taxi speed.
  const radius = id => 6 / groundSteerRate(1, 6, groundTurnRate(FLEET[id]));
  assert.ok(radius('widebody') > radius('trainer') * 2);
});

test('on the takeoff roll full rudder is a gentle correction, not a swerve', () => {
  for (const id of FIXED_WING) {
    const speed = Math.min(30, FLEET[id].flight.rotateSpeed * 0.8);
    const flight = rolling(id, speed);
    const s = steer(flight, { yaw: 1 }, 0.5);
    assert.ok(s.grounded, id);
    const turned = Math.abs(angle(s.heading));
    // The old model swung every type 0.175 rad (10°) in half a second at any speed.
    assert.ok(turned <= GROUND_GRIP / speed * 0.5 * 1.05, `${id}: ${turned} rad at ${speed} m/s`);
    assert.ok(turned > 0.02, `${id} still answers the rudder at speed`);
  }
});

test('ground steering does not depend on frame rate', () => {
  for (const id of ['trainer', 'widebody', 'jet']) {
    const result = [30, 60, 120, 240].map(hz => {
      const flight = rolling(id, 2), inputs = new FlightInputs(0);
      inputs.set({ yaw: 1, throttle: 0.4 }, 0);
      for (let i = 1; i <= 4 * hz; i++) inputs.advance(i / hz, (dt, c) => flight.update(dt, c));
      return flight.state;
    });
    for (const s of result.slice(1)) {
      assert.ok(Math.abs(angle(s.heading - result[0].heading)) < 0.003, `${id} heading ${s.heading} vs ${result[0].heading}`);
      assert.ok(s.position.distanceTo(result[0].position) < 0.15, `${id} position ${s.position.distanceTo(result[0].position)}`);
    }
  }
});
