import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { PROP_TORQUE, propTorque, propTorqueRate, groundSteerRate, groundTurnRate, groundYawShape } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const SINGLE_PROP = Object.keys(PROP_TORQUE);
const NO_TORQUE = FIXED_WING.filter(id => !SINGLE_PROP.includes(id));
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const deg = a => a * 180 / Math.PI;

// A full-power takeoff roll from a runway start on flat ground, heading north, until just before the rotate speed.
function takeoffRoll(id, rudder) {
  const flight = new FlightController(() => 78, id), s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
  s.throttle = 1;
  const rotate = FLEET[id].flight.rotateSpeed * 0.9;
  for (let i = 0; i < 120 * 60 && s.grounded && s.speed < rotate; i++) {
    flight.update(1 / 120, { yaw: rudder ? Math.max(-1, Math.min(1, -angle(s.heading) * 40)) : 0 });
  }
  return s;
}

test('single propellers have tuned torque; twins, push-pull, jets and helicopters have none', () => {
  for (const id of SINGLE_PROP) {
    assert.ok(FIXED_WING.includes(id), `${id} is a fixed-wing type`);
    assert.ok(propTorque(FLEET[id]) > 0 && propTorque(FLEET[id]) <= 0.06, id);
  }
  for (const id of NO_TORQUE) assert.equal(propTorque(FLEET[id]), 0, id);
  for (const id of Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft)) assert.equal(propTorque(FLEET[id]), 0);
  assert.ok(propTorque(FLEET.warbird) > propTorque(FLEET.racer) && propTorque(FLEET.racer) > propTorque(FLEET.trainer));
});

test('the prop yaws the nose left in proportion to power, never when parked', () => {
  assert.equal(propTorqueRate(1, 0, 0.05), -0);
  assert.equal(propTorqueRate(0, 8, 0.05), -0);
  assert.ok(propTorqueRate(1, 8, 0.05) < 0, 'left');
  assert.equal(propTorqueRate(0.5, 8, 0.05) * 2, propTorqueRate(1, 8, 0.05));
  assert.equal(propTorqueRate(1, 24, 0.05), propTorqueRate(1, 8, 0.05) * groundYawShape(24));
});

test('power alone never turns an aircraft whose wheels are stopped', () => {
  for (const id of SINGLE_PROP) {
    const flight = new FlightController(() => 78, id), s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
    Object.assign(s, { throttle: 1, spool: 1 });
    // Brakes hold low power but not every engine at full power (src/flight.js); check only while the wheels stand.
    for (let i = 0; i < 120 * 3; i++) {
      flight.update(1 / 120, { brake: 1 });
      if (s.speed === 0) assert.equal(s.heading, 0, `${id} turned while stopped`);
    }
    const idle = new FlightController(() => 78, id), p = idle.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
    Object.assign(p, { throttle: 0.2, spool: 0.2 });
    for (let i = 0; i < 120 * 3; i++) idle.update(1 / 120, { brake: 1 });
    assert.equal(p.heading, 0, `${id} parked at low power`);
  }
});

test('hands-off, a single prop swings left on the takeoff roll; twins and jets track straight', () => {
  const swing = {};
  for (const id of FIXED_WING) {
    const s = takeoffRoll(id, false);
    swing[id] = deg(angle(s.heading));
    if (SINGLE_PROP.includes(id)) assert.ok(swing[id] < -1, `${id} swings left: ${swing[id].toFixed(1)}°`);
    else assert.equal(s.heading, 0, `${id} tracks straight`);
  }
  // Noticeable in the trainer, a real handful in the warbird, but never a spin on the runway.
  assert.ok(swing.trainer < -3 && swing.trainer > -15, `trainer ${swing.trainer.toFixed(1)}°`);
  assert.ok(swing.warbird < swing.trainer * 2, `warbird ${swing.warbird.toFixed(1)}°`);
  for (const id of SINGLE_PROP) assert.ok(swing[id] > -60, `${id} ${swing[id].toFixed(1)}°`);
});

test('right rudder always out-steers full-power torque and holds the centreline', () => {
  for (const id of SINGLE_PROP) {
    const max = groundTurnRate(FLEET[id]), gain = propTorque(FLEET[id]);
    for (let v = 1; v <= FLEET[id].flight.rotateSpeed; v += 1) {
      const rudder = groundSteerRate(1, v, max), torque = Math.abs(propTorqueRate(1, v, gain));
      assert.ok(rudder > 1.5 * torque, `${id} at ${v} m/s: rudder ${rudder.toFixed(3)} vs torque ${torque.toFixed(3)} rad/s`);
    }
    const s = takeoffRoll(id, true);
    assert.ok(Math.abs(deg(angle(s.heading))) < 1, `${id} held within 1°: ${deg(angle(s.heading)).toFixed(2)}°`);
  }
});
