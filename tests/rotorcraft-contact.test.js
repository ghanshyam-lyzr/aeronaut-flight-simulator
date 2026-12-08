import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';

const ROTORCRAFT = Object.values(FLEET).filter(type => type.flight.rotorcraft);
const HEADINGS = [0, 45, 90, 135, 180, 225, 270, 315];

// Rotate the same planar terrain with the aircraft. The support heights relative
// to its gear remain identical, so yaw alone must never change the landing result.
function land(type, degrees, crossSlope, lengthSlope) {
  const heading = degrees * Math.PI / 180, c = Math.cos(heading), h = Math.sin(heading);
  const heightAt = (x, z) => 78 + crossSlope * (c * x + h * z) + lengthSlope * (-h * x + c * z);
  const flight = new FlightController(heightAt, type.id), s = flight.state, f = type.flight;
  // Initial hover only; the descent uses the ordinary collective control path.
  s.position.set(0, 78 + f.groundClearance + 6, 0);
  s.heading = heading; flight.setQuaternion();
  const collective = f.hoverCollective * (1 - 0.8 * 0.8 / 9.81);
  for (let i = 0; i < 30 * 120 && !s.grounded && !s.crashed; i++) {
    flight.update(1 / 120, { throttle: (collective - s.throttle) * 6 });
  }
  assert.ok(s.touchdown, `${type.id} at ${degrees}° reaches contact`);
  assert.ok(s.touchdown.sink > 0.7 && s.touchdown.sink < 0.9, 'a gentle collective-only descent');
  assert.equal(s.touchdown.speed, 0, 'no sideways or forward landing speed');
  assert.equal(s.touchdown.bank, 0); assert.equal(s.touchdown.pitch, 0);
  return s;
}

for (const type of ROTORCRAFT) {
  const [halfWidth, halfLength] = type.flight.footprint ?? [1.2, 1.2];
  test(`${type.name}: a gentle landing within the support slope limit stays safe at every yaw`, () => {
    // 0.6 m of terrain height variation across the gear, below the existing 0.8 m limit.
    for (const heading of HEADINGS) {
      const s = land(type, heading, 0.3 / halfWidth, 0);
      assert.equal(s.crashed, false, `${heading}°: the same supported landing must not crash`);
      assert.equal(s.grounded, true, `${heading}°: rests on its gear`);
    }
  });

  test(`${type.name}: yaw never makes an excessive lengthwise support slope safe`, () => {
    // 1 m of height variation along the gear, beyond the same unchanged limit.
    for (const heading of HEADINGS) {
      const s = land(type, heading, 0, 0.5 / halfLength);
      assert.equal(s.crashed, true, `${heading}°: the excessive support slope is still unsafe`);
      assert.equal(s.grounded, false, `${heading}°: cannot settle on this terrain`);
      assert.equal(s.crashReason, 'Hard landing');
    }
  });
}
