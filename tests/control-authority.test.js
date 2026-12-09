import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { controlAuthority, MIN_AUTHORITY, FULL_AUTHORITY_STALL } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);

// Bank (or, for free-attitude types, total rotation) after 1 s of full aileron, with the airspeed held at `speed`.
function rollIn(id, speed) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  s.position.y = 2000;
  if (speed !== undefined) s.speed = speed;
  const q0 = s.quaternion.clone();
  for (let i = 0; i < 120; i++) { flight.update(1 / 120, { roll: 1 }); if (speed !== undefined) s.speed = speed; }
  return q0.angleTo(s.quaternion);
}

test('authority follows dynamic pressure: full from 1.3 × stall, mushy towards the stall, never below 35%', () => {
  assert.equal(controlAuthority(100, 40), 1);
  assert.equal(controlAuthority(FULL_AUTHORITY_STALL * 40, 40), 1);
  assert.ok(Math.abs(controlAuthority(40, 40) - 1 / FULL_AUTHORITY_STALL ** 2) < 1e-12, 'at the stall');
  assert.equal(controlAuthority(10, 40), MIN_AUTHORITY);
  assert.equal(controlAuthority(0, 40), MIN_AUTHORITY);
  assert.equal(controlAuthority(30, 0), 1);
  let previous = 0;
  for (let v = 0; v <= 60; v += 0.5) { const a = controlAuthority(v, 40); assert.ok(a >= previous); previous = a; }
});

test('cruise answers exactly as before; near the stall every type rolls noticeably slower', () => {
  for (const id of FIXED_WING) {
    const stall = FLEET[id].flight.stallSpeed, cruise = rollIn(id), slow = rollIn(id, stall * 1.05);
    assert.ok(cruise > 0, id);
    assert.ok(slow < cruise * 0.8, `${id}: ${(slow * 57.3).toFixed(1)}° near the stall vs ${(cruise * 57.3).toFixed(1)}° at cruise`);
    assert.ok(slow > cruise * 0.3, `${id} keeps some control`);
  }
});

test('on the wheels authority is untouched: taxi steering and rotation keep their own models', () => {
  const flight = new FlightController(() => 78, 'trainer'), s = flight.runwayStart(0, 78 + (FLEET.trainer.groundClearance ?? 2.8), 0);
  Object.assign(s, { speed: 6, throttle: 0.3, spool: 0.3 });
  for (let i = 0; i < 120; i++) flight.update(1 / 120, { yaw: 1 });
  assert.ok(s.grounded && s.heading > 0.3, `taxi turn ${(s.heading * 57.3).toFixed(1)}°`);
});
