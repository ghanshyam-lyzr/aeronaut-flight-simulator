import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { dampedDisplacement } from '../src/handling.js';
import { initNumerics } from '../src/wasm/runtime.js';
import { groundVelocity } from '../src/flight-path.js';

await initNumerics(await readFile(new URL('../src/wasm/engine.wasm', import.meta.url)));

test('damped displacement integrates a constant target across partitions, including a velocity reversal', () => {
  for (const response of [2.1, 8]) for (const [initial, target] of [[8, 0], [-8, 0], [8, -3], [-8, 3], [3, 3]]) {
    // Integrate the independently known v(t) = target + (initial-target) exp(-response*t).
    const seconds = 2, expected = target * seconds + (initial - target) * (1 - Math.exp(-response * seconds)) / response;
    for (const steps of [[seconds], [1 / 120], [0.011, 0.023, 0.083, 0.017, 0.13, 0.003]]) {
      let elapsed = 0, distance = 0;
      for (let frame = 0; elapsed < seconds;) {
        const end = Math.min(seconds, elapsed + steps[frame++ % steps.length]);
        const velocity = target + (initial - target) * Math.exp(-response * elapsed);
        distance += dampedDisplacement(velocity, target, response, end - elapsed);
        elapsed = end;
      }
      assert.ok(Math.abs(distance - expected) < 1e-12, `${response}: ${initial} -> ${target}`);
    }
  }
  assert.equal(dampedDisplacement(8, -3, 0, 2), 16, 'zero response keeps the initial velocity');
  assert.equal(dampedDisplacement(8, -3, 2.1, 0), 0);
});

for (const aircraft of ['trainer', 'aerobatic']) for (const backend of ['javascript', 'webassembly']) {
  test(`${aircraft}/${backend}: level-flight vertical transient agrees with its analytic altitude at every cadence`, () => {
    const response = FLEET[aircraft].flight.aerobatic ? 8 : 2.1;
    for (const initial of [-8, 8]) for (const steps of [[1 / 120], [1 / 30], [0.011, 0.023, 0.083, 0.017, 0.13, 0.003]]) {
      const flight = new FlightController(() => 78, aircraft, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
      assert.equal(flight.backend, backend);
      const s = flight.state;
      Object.assign(s, { pitch: 0, bank: 0, heading: 0, pitchTrim: 0, verticalSpeed: initial, autopilot: false });
      s.position.set(0, 5000, 1900); s.velocity.set(0, initial, -s.speed);
      flight.setQuaternion(); flight.setWind('calm', { immediate: true });
      let elapsed = 0;
      for (let frame = 0; elapsed < 2;) {
        const end = Math.min(2, elapsed + steps[frame++ % steps.length]);
        const dt = end - elapsed, before = s.position.y;
        flight.update(dt); elapsed = end;
        assert.equal(s.verticalTravelEndpoint, s.verticalSpeed);
        // Compare displacement without dividing world-coordinate rounding by tiny frame remainders.
        if (dt <= 0.025) assert.ok(Math.abs(s.position.y - before - groundVelocity(s, flight.type).y * dt) < 1e-10);
        assert.ok(s.pitch === 0 && s.bank === 0);
        assert.equal(s.stalled, false); assert.equal(s.grounded, false); assert.equal(s.crashed, false);
        const expectedY = 5000 + initial * (1 - Math.exp(-response * elapsed)) / response;
        // Accumulated rounding in world coordinates; this is a numerical, not physical, limit.
        assert.ok(Math.abs(s.position.y - expectedY) < 1e-9, `altitude at ${elapsed}s`);
        assert.ok(Math.abs(s.verticalSpeed - initial * Math.exp(-response * elapsed)) < 1e-12);
      }
    }
  });
}

test('travel velocity resets and legacy states fall back to their endpoint vertical speed', () => {
  const flight = new FlightController(() => 78, 'trainer', { engine: 'javascript' });
  flight.state.verticalSpeed = -8; flight.update(1 / 120);
  assert.notEqual(flight.state.verticalTravelSpeed, flight.state.verticalSpeed);
  assert.equal(groundVelocity(flight.state, flight.type).y, flight.state.verticalTravelSpeed);
  flight.state.verticalSpeed = -4;
  assert.equal(groundVelocity(flight.state, flight.type).y, -4, 'direct edits invalidate cached travel');
  flight.reset(); flight.state.verticalSpeed = -3;
  assert.equal(groundVelocity(flight.state, flight.type).y, -3);
  const legacy = { ...flight.state }; delete legacy.verticalTravelSpeed;
  assert.equal(groundVelocity(legacy, flight.type).y, -3);
});
