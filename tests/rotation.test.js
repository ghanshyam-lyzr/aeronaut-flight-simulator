import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { rotationAuthority, ROTATION_PITCH, LIFTOFF_PITCH } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const GROUND = 78;
const parked = id => {
  const flight = new FlightController(() => GROUND, id);
  flight.runwayStart(0, GROUND + (flight.type.groundClearance ?? 2.8), 0);
  return flight;
};
const straight = s => -Math.atan2(Math.sin(s.heading), Math.cos(s.heading)) * 40;

test('elevator authority on the wheels grows with the square of airspeed up to the rotate speed', () => {
  assert.equal(rotationAuthority(0, 40), 0);
  assert.equal(rotationAuthority(-5, 40), 0);
  assert.equal(rotationAuthority(20, 40), 0.25);
  assert.equal(rotationAuthority(40, 40), 1);
  assert.equal(rotationAuthority(60, 40), 1);
  assert.ok(LIFTOFF_PITCH < ROTATION_PITCH);
});

test('back stick does not lift the nose of a parked or taxiing aircraft', () => {
  for (const id of FIXED_WING) {
    const flight = parked(id), s = flight.state;
    for (let i = 0; i < 120 * 3; i++) flight.update(1 / 120, { pitch: 1, brake: 1 });
    assert.equal(s.pitch, 0, `${id} parked`);
    const taxi = parked(id), t = taxi.state, spool = 0.2 + 5 / taxi.type.flight.groundThrust;
    Object.assign(t, { speed: 5, throttle: spool, spool });
    for (let i = 0; i < 120 * 3; i++) taxi.update(1 / 120, { pitch: 1, yaw: straight(t) });
    // Only the small authority 5 m/s of airflow gives: under 0.5° for every type but the 15 m/s-rotate autogyro.
    const limit = ROTATION_PITCH * rotationAuthority(5, taxi.type.flight.rotateSpeed);
    assert.ok(t.grounded && t.pitch <= limit + 1e-6, `${id} taxiing nose ${(t.pitch * 180 / Math.PI).toFixed(2)}°`);
    if (taxi.type.flight.rotateSpeed >= 20) assert.ok(t.pitch * 180 / Math.PI < 0.5, id);
  }
});

test('a held full-stick takeoff roll rotates progressively and leaves the runway without a pitch jump', () => {
  for (const id of FIXED_WING) {
    const flight = parked(id), s = flight.state, rotate = flight.type.flight.rotateSpeed;
    s.throttle = 1;
    let half = null, lastGround = 0, firstAir = null, highest = 0;
    for (let i = 0; i < 120 * 90 && firstAir === null; i++) {
      const before = s.pitch;
      flight.update(1 / 120, { pitch: 1, yaw: straight(s) });
      if (s.grounded) { lastGround = s.pitch; highest = Math.max(highest, s.pitch); }
      else firstAir = { before, after: s.pitch };
      if (half === null && s.speed >= rotate / 2) half = s.pitch;
    }
    assert.ok(firstAir, `${id} lifts off`);
    assert.ok(half < ROTATION_PITCH * 0.35, `${id}: nose ${(half * 180 / Math.PI).toFixed(1)}° at half the rotate speed`);
    assert.ok(highest <= ROTATION_PITCH + 1e-9, `${id} never exceeds the rotation attitude on the wheels`);
    assert.ok(firstAir.after >= LIFTOFF_PITCH - 1e-9, `${id} leaves at ${(firstAir.after * 180 / Math.PI).toFixed(1)}°`);
    // Raised to the liftoff attitude at most; a full rotation already beyond it carries on unchanged.
    assert.ok(firstAir.after - lastGround <= LIFTOFF_PITCH - Math.min(lastGround, LIFTOFF_PITCH) + 0.02,
      `${id}: ${(lastGround * 180 / Math.PI).toFixed(1)}° → ${(firstAir.after * 180 / Math.PI).toFixed(1)}°`);
    assert.ok(firstAir.after >= lastGround - 1e-9, `${id}: the nose never snaps down at liftoff`);
  }
});
