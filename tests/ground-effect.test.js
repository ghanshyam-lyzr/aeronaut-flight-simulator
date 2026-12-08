import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { WINGSPAN, GROUND_EFFECT_CUSHION, wingspan, groundEffect, groundEffectFactor } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const GROUND = 78;

// A hands-off final at approach power and a fixed shallow attitude onto flat ground, with or without ground effect.
function settle(id, withGroundEffect = true) {
  const flight = new FlightController(() => GROUND, id), s = flight.state, t = flight.type;
  if (!withGroundEffect) flight.type = { ...t, flight: { ...t.flight, wingspan: 0 } };
  if (!t.fixedGear) s.gearDown = true;
  s.flaps = t.noFlaps ? 0 : 2;
  const speed = t.landing?.speed || t.flight.rotateSpeed * 1.15, wheels = GROUND + (t.groundClearance ?? 2.8);
  Object.assign(s, { speed, pitch: -0.0175, throttle: 0.25, spool: 0.25, verticalSpeed: -speed * 0.0175 });
  s.position.set(0, wheels + 40, 0);
  for (let i = 0; i < 120 * 90 && !s.grounded && !s.crashed; i++) flight.update(1 / 120, {});
  return { sink: s.touchdown.sink, along: -s.touchdown.position.z, landed: s.grounded };
}

test('every winged type has a tuned span; rotor-lifted types have no ground effect', () => {
  for (const id of FIXED_WING) assert.equal(wingspan(FLEET[id]), WINGSPAN[id], `${id} is tuned explicitly`);
  for (const id of Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft)) assert.equal(wingspan(FLEET[id]), 0);
  assert.equal(wingspan(FLEET.gyro), 0);
  assert.ok(wingspan(FLEET.widebody) > wingspan(FLEET.airliner) && wingspan(FLEET.airliner) > wingspan(FLEET.trainer));
});

test('the cushion grows smoothly from a quarter span down to the wheels and never touches a climb', () => {
  const span = 12;
  assert.equal(groundEffectFactor(span / 4, span), 1);
  assert.equal(groundEffectFactor(50, span), 1);
  assert.ok(Math.abs(groundEffectFactor(0, span) - (1 - GROUND_EFFECT_CUSHION)) < 1e-12);
  assert.equal(groundEffectFactor(0, 0), 1);
  let previous = groundEffectFactor(0, span);
  for (let h = 0.05; h <= span / 4 + 1; h += 0.05) {
    const factor = groundEffectFactor(h, span);
    assert.ok(factor >= previous - 1e-12 && factor - previous < 0.02, `continuous and easing off at ${h} m`);
    previous = factor;
  }
  assert.equal(groundEffect(3, 0, span), 3);
  assert.equal(groundEffect(0, 0, span), 0);
  assert.ok(Math.abs(groundEffect(-2, 0, span) + 2 * (1 - GROUND_EFFECT_CUSHION)) < 1e-12);
});

test('the same hands-off final touches down softer and floats further in ground effect', () => {
  for (const id of ['trainer', 'bush', 'racer', 'jet', 'fighter', 'warbird']) {
    const on = settle(id), off = settle(id, false);
    assert.ok(on.landed && off.landed, id);
    assert.ok(on.sink < off.sink * 0.85, `${id}: ${on.sink.toFixed(2)} vs ${off.sink.toFixed(2)} m/s`);
    assert.ok(on.along > off.along, `${id} floats: ${on.along.toFixed(0)} vs ${off.along.toFixed(0)} m`);
  }
});

test('ground effect leaves the takeoff and climb-out unchanged', () => {
  for (const id of ['trainer', 'airliner', 'widebody']) {
    const runs = [true, false].map(withGroundEffect => {
      const flight = new FlightController(() => GROUND, id);
      if (!withGroundEffect) flight.type = { ...flight.type, flight: { ...flight.type.flight, wingspan: 0 } };
      const s = flight.runwayStart(0, GROUND + (flight.type.groundClearance ?? 2.8), 0);
      Object.assign(s, { throttle: 1 });
      for (let i = 0; i < 120 * 40 && !s.crashed; i++) flight.update(1 / 120, { pitch: s.grounded ? 1 : 0 });
      return s;
    });
    assert.ok(!runs[0].grounded && !runs[0].crashed, `${id} climbed out`);
    assert.ok(Math.abs(runs[0].position.y - runs[1].position.y) < 1e-6, `${id}: ${runs[0].position.y} vs ${runs[1].position.y}`);
  }
});
