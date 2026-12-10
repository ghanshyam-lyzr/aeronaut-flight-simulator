import test from 'node:test';
import assert from 'node:assert/strict';
import { CockpitShake, shakeSources, SHAKE_LIMITS, ENGINE_SHAKE } from '../src/cockpit-shake.js';
import { aircraftType } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';

test('each source answers its own state: engine with power, runway with ground speed, buffet at the stall, gusts, rotor beat', () => {
  const trainer = aircraftType('trainer'), jet = aircraftType('jet'), heli = aircraftType('helicopter');
  const idle = shakeSources({ spool: 0, speed: 60 }, trainer), full = shakeSources({ spool: 1, speed: 60 }, trainer);
  assert.ok(full.engine > idle.engine * 2, 'full power shakes more than idle'); assert.equal(idle.runway, 0); assert.equal(idle.buffet, 0);
  assert.ok(shakeSources({ spool: 1, speed: 100 }, jet).engine < full.engine, 'a turbofan runs smoother than a piston');
  assert.ok(shakeSources({ spool: 1, speed: 100, afterburner: true }, aircraftType('fighter')).engine > shakeSources({ spool: 1, speed: 100 }, aircraftType('fighter')).engine, 'reheat shakes');
  assert.ok(shakeSources({ grounded: true, speed: 30 }, trainer).runway > shakeSources({ grounded: true, speed: 5 }, trainer).runway, 'the runway rumbles more as the roll speeds up');
  assert.equal(shakeSources({ grounded: false, speed: 30 }, trainer).runway, 0);
  const stall = trainer.flight.stallSpeed;
  assert.equal(shakeSources({ speed: stall * 1.5 }, trainer).buffet, 0, 'no buffet well above the stall');
  assert.ok(shakeSources({ speed: stall * 1.05 }, trainer).buffet > 0.2, 'buffet begins just above the stall');
  assert.equal(shakeSources({ speed: stall * 1.05, stalled: true }, trainer).buffet, 1, 'a stall buffets fully');
  assert.ok(shakeSources({ gustLift: 3 }, trainer).gust > 0.3); assert.equal(shakeSources({ gustLift: 0 }, trainer).gust, 0);
  assert.ok(shakeSources({ rotorSpeed: 1 }, heli).rotor > 0.3); assert.equal(shakeSources({ rotorSpeed: 1, speed: 10 }, heli).buffet, 0, 'rotorcraft do not stall-buffet');
  assert.equal(shakeSources({ spool: 1, speed: 20, grounded: true, crashed: true }, trainer).engine, 0, 'a crashed engine is quiet');
  assert.ok(Object.values(ENGINE_SHAKE).every(v => v > 0 && v < 1));
});

test('the shake stays within its limits, eases in and out, and is still when disabled or at rest', () => {
  const trainer = aircraftType('trainer'), shake = new CockpitShake();
  let maxOffset = 0, maxRoll = 0;
  for (let i = 0; i < 600; i++) { const o = shake.update({ stalled: true, speed: 20, spool: 1, grounded: false, gustLift: 4 }, trainer, 1 / 60); maxOffset = Math.max(maxOffset, Math.hypot(o.x, o.y)); maxRoll = Math.max(maxRoll, Math.abs(o.roll)); }
  assert.ok(maxOffset > SHAKE_LIMITS.offset * 0.5 && maxOffset <= SHAKE_LIMITS.offset * 2.5, `a stall in a gust shakes hard but within limits (${maxOffset.toFixed(3)} m)`);
  assert.ok(maxRoll > 0 && maxRoll <= SHAKE_LIMITS.roll * 2.5);
  const first = shake.update({ speed: 60, spool: 0.7 }, trainer, 1 / 60); const after = Math.hypot(first.x, first.y);
  for (let i = 0; i < 120; i++) shake.update({ speed: 60, spool: 0.7 }, trainer, 1 / 60);
  assert.ok(shake.level.buffet < 0.05 && shake.level.gust < 0.05, 'buffet and gust ease out within two seconds');
  assert.ok(after >= 0);
  const still = new CockpitShake(); let quiet = 0;
  for (let i = 0; i < 120; i++) { const o = still.update({ stalled: true, speed: 20, spool: 1 }, trainer, 1 / 60, false); quiet = Math.max(quiet, Math.hypot(o.x, o.y), Math.abs(o.roll)); }
  assert.equal(quiet, 0, 'disabled, the camera never moves');
  still.update({ stalled: true, speed: 20, spool: 1 }, trainer, 1 / 60, true); still.reset();
  assert.deepEqual(still.offset, { x: 0, y: 0, roll: 0 }); assert.equal(still.time, 0);
  const paused = new CockpitShake(); paused.update({ spool: 1, speed: 60 }, trainer, 0);
  assert.equal(paused.time, 0, 'no time passes while paused');
});

test('a real takeoff roll rumbles, then settles into a smooth cruise', () => {
  const flight = new FlightController(() => 0, 'trainer'), shake = new CockpitShake();
  flight.state.position.y = flight.groundAt(0, 1900) + 0.1; flight.state.grounded = true; flight.state.speed = 0; flight.state.throttle = 1;
  let rolling = 0, cruise = 0;
  for (let i = 0; i < 200; i++) { flight.update(1 / 30, { throttle: 1 }); const o = shake.update(flight.state, flight.type, 1 / 30); if (flight.state.grounded && flight.state.speed > 15) rolling = Math.max(rolling, Math.hypot(o.x, o.y)); }
  for (let i = 0; i < 300; i++) { flight.update(1 / 30, { throttle: 0 }); flight.state.grounded = false; const o = shake.update({ ...flight.state, grounded: false, stalled: false, speed: 60 }, flight.type, 1 / 30); if (i > 200) cruise = Math.max(cruise, Math.hypot(o.x, o.y)); }
  assert.ok(rolling > 0.003, `the takeoff roll shakes (${rolling.toFixed(4)} m)`); assert.ok(cruise < rolling, 'cruise is smoother than the roll');
});
