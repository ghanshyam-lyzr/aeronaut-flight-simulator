import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { turnSink, TURN_SINK_PER_G } from '../src/handling.js';

// Conventional types fly the bank-and-pitch model; aerobatic types fly a free attitude with their own turn.
const CONVENTIONAL = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft && !FLEET[id].flight.aerobatic);
const rad = d => d * Math.PI / 180;

// Holds a bank (clamped to the type's limit) for `seconds` at cruise; pitch is left alone or held at `pitch(s)`.
function turn(id, degrees, seconds = 10, pitch) {
  const flight = new FlightController(() => 78, id), s = flight.state, y0 = s.position.y;
  const bank = Math.min(rad(degrees), flight.type.flight.bankLimit);
  for (let i = 0; i < seconds * 120; i++) {
    s.bank = bank;
    if (pitch) s.pitch = pitch(s, bank);
    flight.update(1 / 120, { roll: 0.2 });
  }
  return { height: s.position.y - y0, bank, state: s };
}

test('a turn needs 1 / cos(bank) of lift: sink grows steeply with bank and stays finite at knife-edge', () => {
  assert.equal(turnSink(0), 0);
  assert.ok(Math.abs(turnSink(rad(30)) - (0.45 + TURN_SINK_PER_G * (2 / Math.sqrt(3) - 1))) < 1e-12);
  assert.ok(Math.abs(turnSink(rad(60)) - (0.9 * Math.sin(rad(60)) + TURN_SINK_PER_G)) < 1e-12);
  assert.equal(turnSink(rad(-45)), turnSink(rad(45)));
  assert.ok(Number.isFinite(turnSink(Math.PI / 2)) && turnSink(Math.PI / 2) < 15);
  let previous = 0;
  for (let d = 1; d <= 80; d++) { assert.ok(turnSink(rad(d)) > previous); previous = turnSink(rad(d)); }
  // Gentle banks (the ones assist and crosswind corrections use) change by at most a tenth of a metre per second.
  for (let d = 0; d <= 15; d++) assert.ok(turnSink(rad(d)) - Math.abs(Math.sin(rad(d))) * 0.9 < 0.11, `${d}°`);
});

test('hands-off, a steeper bank loses height faster in every conventional type', () => {
  for (const id of CONVENTIONAL) {
    const losses = [30, 45, 60].map(d => -turn(id, d).height);
    assert.ok(losses[0] > 0 && losses[1] > losses[0], `${id}: ${losses.map(x => x.toFixed(1)).join(' / ')} m`);
    assert.ok(losses[2] >= losses[1], id);
  }
  // A 60° turn in the Mira T2 now costs about 700 ft/min unless the pilot pulls; it used to cost under 50 m/min.
  assert.ok(turn('trainer', 60).height < -25);
});

test('back pressure for the turn holds height through a steep bank', () => {
  for (const id of CONVENTIONAL) {
    // The nose-up attitude whose climb matches the turn's sink, against the same type wings-level at a level nose
    // (the motorglider, for one, glides at its cruise setting either way).
    // 45° is the classic steep-turn exercise; a glider held at its 54° limit slows into the banked stall (below).
    const { height, state, bank } = turn(id, 45, 10, (s, b) => Math.asin(Math.min(0.5, turnSink(b) / s.speed)));
    const level = turn(id, 0, 10, () => 0).height;
    assert.ok(Math.abs(height - level) < 4, `${id} at ${(bank * 180 / Math.PI).toFixed(0)}°: ${height.toFixed(1)} m vs ${level.toFixed(1)} m level`);
    assert.ok(!state.crashed && !state.stalled, id);
  }
});

test('a low-powered glider cannot sustain a level turn at its bank limit: it slows into the banked stall', () => {
  const { state } = turn('motorglider', 90, 10, (s, b) => Math.asin(Math.min(0.5, turnSink(b) / s.speed)));
  assert.ok(state.stalled, 'pulling to hold height at 54° bleeds the motorglider below its raised stall speed');
});
