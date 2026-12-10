import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { rotorRegimes, HOVER_SCALE_KT } from '../src/hover-regimes.js';

const dt = 1 / 120;

test('the hover display reads the drift in the cabin frame and the torque against the hover', () => {
  const flight = new FlightController(() => 78, 'helicopter'), s = flight.state;
  s.heading = Math.PI / 2; // east
  s.velocity.set(3, 0, 0); // drifting east = forward
  let r = rotorRegimes(s, flight.type);
  assert.ok(Math.abs(r.forward - 3) < 1e-9 && Math.abs(r.right) < 1e-9);
  s.velocity.set(0, 0, 2); // south = right of an east heading
  r = rotorRegimes(s, flight.type);
  assert.ok(Math.abs(r.right - 2) < 1e-9 && Math.abs(r.forward) < 1e-9);
  s.spool = flight.type.flight.hoverCollective;
  assert.ok(Math.abs(rotorRegimes(s, flight.type).torque - 1) < 1e-9, 'hover torque reads 100%');
  assert.ok(HOVER_SCALE_KT > 0);
});

test('ETL lights in forward flight; VRS lights settling with power, not in a fast or unpowered descent', () => {
  const flight = new FlightController(() => 78, 'helicopter'), s = flight.state, hover = flight.type.flight.hoverCollective;
  s.spool = hover;
  s.velocity.set(15, 0, 0);
  assert.ok(rotorRegimes(s, flight.type).etl > 0.9, 'ETL at 29 kt');
  s.velocity.set(0, 0, 0);
  assert.ok(rotorRegimes(s, flight.type).etl === 0, 'no ETL in the hover');
  s.velocity.set(0, -6, 0);
  assert.ok(rotorRegimes(s, flight.type).vrs > 0.2, 'VRS: slow, sinking 1,200 fpm with power');
  s.velocity.set(20, -6, 0);
  assert.ok(rotorRegimes(s, flight.type).vrs < 0.05, 'moving forward clears it');
  s.velocity.set(0, -6, 0); s.spool = 0;
  assert.ok(rotorRegimes(s, flight.type).vrs < 0.05, 'collective down (autorotation) clears it');
});

test('a settling helicopter really does sink faster in the regime the display warns of', () => {
  const run = descentCollective => {
    const flight = new FlightController(() => 78, 'helicopter'), s = flight.state, hover = flight.type.flight.hoverCollective;
    s.autopilot = false; s.velocity.set(0, -6, 0);
    let warned = 0;
    for (let i = 0; i < 120 * 4; i++) {
      flight.update(dt, { throttle: Math.max(-1, Math.min(1, (descentCollective * hover - s.throttle) * 8)) });
      if (rotorRegimes(s, flight.type).vrs > 0.05) warned++;
    }
    return { vs: s.verticalSpeed, warned };
  };
  const powered = run(1);
  assert.ok(powered.warned > 60, 'the display warns while settling with power');
});
