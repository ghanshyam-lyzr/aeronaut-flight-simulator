import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { stepAdverseYaw, ADVERSE_YAW, ADVERSE_YAW_TIME } from '../src/handling.js';

const CONVENTIONAL = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft && !FLEET[id].flight.aerobatic);
const FREE = Object.keys(FLEET).filter(id => FLEET[id].flight.aerobatic);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

// Full right aileron for `hold` s, then released, for `seconds`, at a held airspeed (× stall) or at cruise.
function rollEntry(id, { speed, hold = 1, seconds = 4, yaw = 0 } = {}) {
  const flight = new FlightController(() => 78, id), s = flight.state, stall = flight.type.flight.stallSpeed;
  s.position.y = 2000;
  let wrongWay = 0, offset = 0;
  for (let i = 0; i < seconds * 120; i++) {
    if (speed) s.speed = stall * speed;
    flight.update(1 / 120, i < hold * 120 ? { roll: 1, yaw } : {});
    wrongWay = Math.min(wrongWay, angle(s.heading));
    offset = Math.max(offset, Math.abs(s.adverseYaw));
  }
  return { wrongWay, offset, s };
}

test('the kick is against the roll, strongest in slow flight, and fades with the fin', () => {
  const right = stepAdverseYaw(0, 0.1, 0, 30, 25), left = stepAdverseYaw(0, -0.1, 0, 30, 25);
  assert.ok(Math.abs(right.heading + ADVERSE_YAW * 0.1) < 1e-12, 'full strength up to 1.3 × stall');
  assert.equal(left.heading, -right.heading);
  assert.ok(Math.abs(stepAdverseYaw(0, 0.1, 0, 65, 25).heading) <= Math.abs(right.heading) / 4 + 1e-15, 'a quarter at 2 × 1.3 × stall');
  let offset = -0.05, returned = 0;
  for (let i = 0; i < ADVERSE_YAW_TIME * 120; i++) { const step = stepAdverseYaw(offset, 0, 1 / 120, 30, 25); offset = step.offset; returned += step.heading; }
  assert.ok(Math.abs(offset + 0.05 * Math.exp(-1)) < 1e-12, 'fades by e^-1 in its time constant');
  assert.ok(Math.abs(returned - 0.05 * (1 - Math.exp(-1))) < 1e-12, 'and gives that heading back');
});

test('an aileron-only roll entry at approach speed first swings the nose the wrong way', () => {
  for (const id of CONVENTIONAL) {
    const { wrongWay } = rollEntry(id, { speed: 1.3 });
    assert.ok(wrongWay < -0.002, `${id}: ${(wrongWay * 57.3).toFixed(2)}°`);
    assert.ok(wrongWay > -0.06, `${id} stays a brief swing`);
  }
  const approach = rollEntry('trainer', { speed: 1.3 }).wrongWay, cruise = rollEntry('trainer').wrongWay;
  assert.ok(cruise > approach / 2, `smaller at cruise: ${(cruise * 57.3).toFixed(2)}° vs ${(approach * 57.3).toFixed(2)}°`);
});

test('the offset is given back after release, and coordinated rudder reduces the wrong-way swing', () => {
  for (const id of CONVENTIONAL) {
    const { s, offset } = rollEntry(id, { speed: 1.3, seconds: 12 });
    assert.ok(offset > 0 && Math.abs(s.adverseYaw) < offset * 0.01, `${id} offset fades: ${s.adverseYaw}`);
    const alone = rollEntry(id, { speed: 1.3 }).wrongWay, coordinated = rollEntry(id, { speed: 1.3, yaw: 0.5 }).wrongWay;
    assert.ok(coordinated > alone / 2, `${id}: rudder into the roll at least halves it (${(coordinated * 57.3).toFixed(2)}° vs ${(alone * 57.3).toFixed(2)}°)`);
  }
  for (const id of FREE) assert.equal(rollEntry(id).offset, 0, `${id} flies its free attitude`);
});
