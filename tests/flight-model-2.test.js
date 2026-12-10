import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController, forces, airDensity } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { setPerformance, FORCE_TYPES, bestForceClimb } from '../src/performance.js';

const dt = 1 / 120, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), KT = 0.514444;
const level = (flight, seconds, { throttle = null, bank = 0 } = {}) => {
  const s = flight.state, f = flight.type.flight;
  for (let i = 0; i < 120 * seconds; i++) {
    const p = clamp(clamp((-s.verticalSpeed * 0.02 - s.pitch) * 2, -1, 1) / f.pitchRate, -1, 1);
    const r = clamp(clamp((bank - s.bank) * 2, -1, 1) / f.rollRate, -1, 1);
    flight.update(dt, { pitch: p, roll: r, throttle: throttle === null ? 0 : clamp((throttle - s.throttle) * 5, -1, 1) });
  }
  return s;
};

test('realistic mode flies the trainer, business jet, 737 and fighter from forces; classic removes every trace', () => {
  setPerformance(FLEET, true);
  try {
    for (const id of Object.keys(FORCE_TYPES)) assert.equal(FLEET[id].flight.forceModel, 1, id);
    assert.equal(FLEET.bush.flight.forceModel, undefined, 'the others keep the calibrated speed law');
  } finally { setPerformance(FLEET, false); }
  for (const id of Object.keys(FORCE_TYPES)) assert.ok(!('forceModel' in FLEET[id].flight) && !('mass' in FLEET[id].flight), `${id} classic`);
});

test('energy: a steep turn bleeds speed, a dive gains it, and a zoom climb trades it for height', () => {
  setPerformance(FLEET, true);
  try {
    const straight = level(new FlightController(() => -5000, 'trainer'), 40).speed;
    const turning = level(new FlightController(() => -5000, 'trainer'), 40, { bank: 50 * Math.PI / 180 }).speed;
    assert.ok(turning < straight - 4 * KT, `a 50° turn costs ${((straight - turning) / KT).toFixed(0)} kt at the same power`);
    const dive = new FlightController(() => -5000, 'airliner'), d = dive.state, v0 = d.speed;
    for (let i = 0; i < 120 * 10; i++) dive.update(dt, { pitch: clamp((-0.15 - d.pitch) * 3, -1, 1), throttle: -1 });
    assert.ok(d.speed > v0 + 5, `idle dive accelerates: +${((d.speed - v0) / KT).toFixed(0)} kt`);
    const zoom = new FlightController(() => -5000, 'airliner'), z = zoom.state, s0 = z.speed;
    for (let i = 0; i < 120 * 10; i++) zoom.update(dt, { pitch: clamp((0.3 - z.pitch) * 3, -1, 1), throttle: -1 });
    assert.ok(z.speed < s0 - 15, `idle zoom climb loses ${((s0 - z.speed) / KT).toFixed(0)} kt`);
  } finally { setPerformance(FLEET, false); }
});

test('thin air: climb and thrust fall with altitude; the fighter meets the transonic wall', () => {
  setPerformance(FLEET, true);
  try {
    const f = FLEET.trainer.flight;
    assert.ok(airDensity(3000) < 0.75 * airDensity(0));
    assert.ok(bestForceClimb(f, 1, true, 3000).rate < 0.6 * bestForceClimb(f, 1, true, 0).rate, 'a trainer climbs far less at 10,000 ft');
    const fighter = level(new FlightController(() => -5000, 'fighter'), 90, { throttle: 1 });
    assert.ok(fighter.speed / KT > 600 && fighter.speed / KT < 760, `fighter top speed low down ${(fighter.speed / KT).toFixed(0)} kt`);
    const drag = forces(FLEET.fighter.flight, { bank: 0, flaps: 0, gearDown: false, spool: 1 }, 0, 380, 1).drag;
    assert.ok(drag > forces(FLEET.fighter.flight, { bank: 0, flaps: 0, gearDown: false, spool: 1 }, 0, 280, 1).drag * 2, 'wave drag past Mach 0.9');
  } finally { setPerformance(FLEET, false); }
});
