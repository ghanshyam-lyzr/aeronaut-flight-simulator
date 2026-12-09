import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { TRANSLATIONAL_LIFT, translationalLift, translationalShare } from '../src/handling.js';

const ROTORCRAFT = Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft);
const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const dt = 1 / 120;

// From the standard hover, `seconds` of `controls`; returns the height change.
function fly(id, controls, seconds, setup = () => {}) {
  const flight = new FlightController(() => 78, id), s = flight.state, y = s.position.y;
  setup(flight);
  for (let i = 0; i < seconds * 120; i++) flight.update(dt, typeof controls === 'function' ? controls(s) : controls);
  return { climb: s.position.y - y, s, flight };
}

test('translational lift builds smoothly from 4 to 12 m/s and only rotorcraft have it', () => {
  assert.equal(translationalShare(0), 0);
  assert.equal(translationalShare(4), 0);
  assert.equal(translationalShare(8), 0.5);
  assert.equal(translationalShare(12), 1);
  assert.equal(translationalShare(60), 1);
  let previous = 0;
  for (let v = 0; v <= 14; v += 0.25) { const x = translationalShare(v); assert.ok(x >= previous && x - previous < 0.05); previous = x; }
  for (const id of ROTORCRAFT) assert.equal(translationalLift(FLEET[id]), TRANSLATIONAL_LIFT[id], `${id} is tuned explicitly`);
  for (const id of FIXED_WING) assert.equal(translationalLift(FLEET[id]), 0);
  assert.ok(translationalLift(FLEET.tiltrotor) > 2 * translationalLift(FLEET.helicopter), 'the tiltrotor wing adds most');
});

test('the hover is untouched; flying off at hover collective climbs, the tiltrotor most', () => {
  const climbs = {};
  for (const id of ROTORCRAFT) {
    assert.ok(Math.abs(fly(id, {}, 20).climb) < 1e-6, `${id} still hovers exactly`);
    climbs[id] = fly(id, { pitch: -1 }, 8).climb;
    assert.ok(climbs[id] > 1, `${id} climbs ${climbs[id].toFixed(1)} m accelerating away`);
  }
  for (const id of ROTORCRAFT.filter(id => id !== 'tiltrotor')) assert.ok(climbs.tiltrotor > climbs[id], id);
});

test('at speed, less collective holds height: hover collective ÷ (1 + translational lift)', () => {
  for (const id of ROTORCRAFT) {
    const f = FLEET[id].flight, held = f.hoverCollective / (1 + translationalLift(FLEET[id]));
    // Reach speed with forward cyclic, then hold the reduced collective and a constant attitude for 6 s.
    const { s, flight } = fly(id, { pitch: -1 }, 6);
    Object.assign(s, { throttle: held, spool: held });
    const y = s.position.y, pitch = s.pitch;
    for (let i = 0; i < 120 * 6; i++) { s.pitch = pitch; flight.update(dt, {}); }
    assert.ok(Math.hypot(s.velocity.x, s.velocity.z) > 12, `${id} is in translational flight`);
    assert.ok(Math.abs(s.position.y - y) < 6, `${id} at ${(held * 100).toFixed(0)}%: ${(s.position.y - y).toFixed(1)} m`);
  }
});
