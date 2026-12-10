import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { FLEET } from '../src/fleet.js';
import { AUTOROTATION_INFLOW, windmillSpeed, autorotationShare } from '../src/helicopter-flight.js';

const ROTORCRAFT = Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft);
const GROUND = 78;
const helicopter = (id, height) => {
  const flight = new FlightController(() => GROUND, id);
  flight.state.position.y = GROUND + flight.type.flight.groundClearance + height;
  return flight;
};

test('a descent drives the rotor; climbing, hovering or sitting on the ground does not', () => {
  assert.equal(windmillSpeed(-AUTOROTATION_INFLOW, false), 1);
  assert.equal(windmillSpeed(-AUTOROTATION_INFLOW * 3, false), 1);
  assert.equal(windmillSpeed(-AUTOROTATION_INFLOW / 2, false), 0.5);
  assert.equal(windmillSpeed(0, false), 0);
  assert.equal(windmillSpeed(4, false), 0);
  assert.equal(windmillSpeed(-10, true), 0);
  // The parachute braking acts only with the collective well below hover, never in a powered descent.
  assert.equal(autorotationShare(0, 0.6), 1);
  assert.equal(autorotationShare(0.15, 0.6), 0.5);
  assert.equal(autorotationShare(0.3, 0.6), 0);
  assert.equal(autorotationShare(0.6, 0.6), 0);
});

test('collective at idle in flight settles into a steady autorotation at flight RPM', () => {
  for (const id of ROTORCRAFT) {
    const flight = helicopter(id, 500), s = flight.state;
    s.throttle = 0;
    for (let i = 0; i < 120 * 20; i++) flight.update(1 / 120);
    assert.ok(!s.crashed && !s.grounded, id);
    assert.ok(s.rotorSpeed > 0.98, `${id} rotor ${s.rotorSpeed}`);
    // About 1,700 fpm: brisk, but far gentler than the free fall a stopped rotor gave.
    assert.ok(Math.abs(s.verticalSpeed + 8.5) < 0.3, `${id} descends at ${s.verticalSpeed} m/s`);
  }
});

test('raising the collective out of an autorotation arrests the descent at once, from full RPM', () => {
  for (const id of ROTORCRAFT) {
    const flight = helicopter(id, 300), s = flight.state, inputs = new FlightInputs(0), hover = flight.type.flight.hoverCollective;
    const start = s.position.y;
    let lowest = start, rpm = 0;
    for (let i = 1; i <= 120 * 30; i++) {
      const now = i / 120;
      if (i === 6 * 120) rpm = s.rotorSpeed;
      inputs.set({ throttle: now < 6 ? -1 : s.throttle < hover * 1.25 ? 1 : 0 }, now - 1 / 120);
      inputs.advance(now, (dt, c) => flight.update(dt, c));
      lowest = Math.min(lowest, s.position.y);
    }
    assert.ok(rpm > 0.95, `${id}: ${rpm} RPM when the collective comes up`);
    assert.ok(!s.crashed && s.verticalSpeed > 0, `${id} climbs again`);
    assert.ok(start - lowest < 65, `${id} lost ${(start - lowest).toFixed(0)} m`);
  }
});

test('a timely collective pull at the bottom of an autorotation lands or hovers safely; too late still crashes', () => {
  // A straight-down recovery passes through vortex ring state (src/handling.js vortexRingLoss), so it needs about
  // 10 m more height than before that was modelled.
  const pull = { helicopter: 40, transport: 50, tandem: 50, tiltrotor: 45, airship: 50 };
  for (const id of ROTORCRAFT) {
    for (const [height, safe] of [[pull[id], true], [10, false]]) {
      const flight = helicopter(id, 150), s = flight.state, inputs = new FlightInputs(0), f = flight.type.flight;
      let now = 0, pulled = false;
      while (!s.grounded && !s.crashed && now < 40) {
        if (s.position.y - GROUND - f.groundClearance < height) pulled = true;
        inputs.set({ throttle: !pulled ? -1 : s.throttle < f.hoverCollective ? 1 : 0 }, now);
        now += 1 / 120;
        inputs.advance(now, (dt, c) => flight.update(dt, c));
      }
      assert.equal(s.crashed, !safe, `${id} pulling at ${height} m: ${s.crashReason} ${s.touchdown?.sink}`);
    }
  }
});

test('on the ground, idle collective still runs the rotor down', () => {
  for (const id of ROTORCRAFT) {
    const flight = new FlightController(() => GROUND, id), s = flight.runwayStart(0, GROUND, 0);
    Object.assign(s, { rotorSpeed: 1, throttle: 0, spool: 0 });
    for (let i = 0; i < 120 * 10; i++) flight.update(1 / 120);
    // Exactly the type's existing spin-down: autorotation never drives a rotor on the ground.
    assert.ok(s.grounded && Math.abs(s.rotorSpeed - Math.exp(-flight.type.flight.rotorSpinDown * 10)) < 1e-6, `${id} ${s.rotorSpeed}`);
  }
});
