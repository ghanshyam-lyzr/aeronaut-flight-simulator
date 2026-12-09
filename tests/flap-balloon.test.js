import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { flapLift, flapBalloon, FLAP_BALLOON_GAIN, FLAP_BALLOON_RATE } from '../src/handling.js';

const FLAPPED = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft && !FLEET[id].noFlaps);
const NO_FLAPS = Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft || FLEET[id].noFlaps);

// Settled at 1.15 × the landing speed with `from` flaps, then `cycles` presses of the flap key and 6 s hands-off.
function cycle(id, from, cycles) {
  const flight = new FlightController(() => 78, id), s = flight.state, t = flight.type;
  s.flaps = from; s.speed = (t.landing?.speed || 40) * 1.15;
  if (!t.fixedGear) s.gearDown = true;
  for (let i = 0; i < 120 * 2; i++) flight.update(1 / 120, {});
  const y0 = s.position.y;
  for (let c = 0; c < cycles; c++) flight.cycleFlaps();
  const kick = s.flapBalloon;
  for (let i = 0; i < 120 * 6; i++) flight.update(1 / 120, {});
  return { height: s.position.y - y0, kick, left: s.flapBalloon, state: s };
}

test('flaps add lift as their stall speed drops; extending balloons, retracting sinks', () => {
  for (const id of FLAPPED) {
    const type = FLEET[id];
    assert.equal(flapLift(type, 0), 1);
    assert.ok(flapLift(type, 1) > 1 && flapLift(type, 2) > flapLift(type, 1), id);
    const extend = flapBalloon(type, 0, 1), retract = flapBalloon(type, 2, 0);
    assert.ok(extend > 0.5 && extend < 3, `${id} balloons ${extend.toFixed(2)} m/s`);
    assert.ok(retract < -extend, `${id} retracting both notches sinks harder: ${retract.toFixed(2)} m/s`);
    assert.equal(flapBalloon(type, 1, 1), 0);
  }
  for (const id of NO_FLAPS) assert.equal(flapBalloon(FLEET[id], 0, 1), 0, id);
  assert.ok(Math.abs(flapBalloon(FLEET.trainer, 0, 1) - FLAP_BALLOON_GAIN * ((25 / 22) ** 2 - 1)) < 1e-12);
});

test('a flap change in flight balloons or sinks the aircraft, then fades', () => {
  for (const id of FLAPPED) {
    const still = cycle(id, 0, 0), extend = cycle(id, 0, 1), heldFull = cycle(id, 2, 0), retract = cycle(id, 2, 1);
    assert.ok(extend.kick > 0 && retract.kick < 0, id);
    assert.ok(extend.height - still.height > 1, `${id} balloons ${(extend.height - still.height).toFixed(1)} m`);
    assert.ok(retract.height - heldFull.height < -2, `${id} sinks ${(retract.height - heldFull.height).toFixed(1)} m`);
    // Six seconds on, the transient has faded to e^-3 of its kick.
    assert.ok(Math.abs(extend.left - extend.kick * Math.exp(-FLAP_BALLOON_RATE * 6)) < 1e-6, id);
    assert.ok(!extend.state.crashed && !retract.state.crashed, id);
  }
});

test('flaps set on the ground, or a reset, carry no balloon', () => {
  for (const id of FLAPPED) {
    const flight = new FlightController(() => 78, id), s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
    flight.cycleFlaps();
    assert.equal(s.flapBalloon, 0, `${id} on the runway`);
    flight.reset();
    flight.cycleFlaps();
    assert.ok(s.flapBalloon > 0, `${id} in the air`);
    assert.equal(flight.reset().flapBalloon, 0, `${id} reset`);
    s.flapBalloon = 3;
    flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
    flight.update(1 / 120, {});
    assert.equal(s.flapBalloon, 0, `${id}: the wheels end any balloon`);
  }
});
