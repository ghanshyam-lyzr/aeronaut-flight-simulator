import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { vortexRingLoss, VORTEX_RING_LOSS } from '../src/handling.js';

const ROTORCRAFT = Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft);

// Steady descent after 30 s at a share of hover collective; `forward` holds that ground speed northwards (calm air).
function settle(id, share, forward = 0) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  s.position.y = 2000; s.throttle = flight.type.flight.hoverCollective * share;
  for (let i = 0; i < 120 * 30; i++) {
    if (forward) { s.velocity.x = 0; s.velocity.z = -forward; }
    flight.update(1 / 120, {});
  }
  return -s.verticalSpeed;
}

test('the ring needs a powered rotor sinking fast with little airspeed', () => {
  assert.equal(vortexRingLoss(8, 0, 0.6, 0.6), VORTEX_RING_LOSS, 'fully developed');
  assert.equal(vortexRingLoss(2, 0, 0.6, 0.6), 0, 'a gentle descent');
  assert.equal(vortexRingLoss(8, 14, 0.6, 0.6), 0, 'flown out with forward speed');
  assert.equal(vortexRingLoss(8, 0, 0.1, 0.6), 0, 'autorotation, collective down');
  assert.equal(vortexRingLoss(-5, 0, 0.6, 0.6), 0, 'climbing');
  assert.ok(vortexRingLoss(4.5, 8, 0.4, 0.6) > 0 && vortexRingLoss(4.5, 8, 0.4, 0.6) < VORTEX_RING_LOSS, 'partly');
  let previous = 0;
  for (let d = 0; d <= 10; d += 0.1) { const x = vortexRingLoss(d, 0, 0.6, 0.6); assert.ok(x >= previous - 1e-12 && x - previous < 0.02); previous = x; }
});

test('a steep powered descent settles faster than before; gentle ones and the hover are untouched', () => {
  for (const id of ROTORCRAFT) {
    assert.ok(Math.abs(settle(id, 1)) < 1e-6, `${id} hovers`);
    const gentle = settle(id, 0.8), steep = settle(id, 0.65);
    // Without the ring, 80% and 65% of hover settle at 2.5 and 4.3 m/s.
    assert.ok(Math.abs(gentle - 2.45) < 0.1, `${id} gentle descent ${gentle.toFixed(2)} m/s`);
    assert.ok(steep > 5.5, `${id} settles into its downwash at ${steep.toFixed(2)} m/s`);
  }
});

test('forward speed flies out of the ring: the same collective sinks far slower moving forward', () => {
  for (const id of ROTORCRAFT) {
    const vertical = settle(id, 0.65), moving = settle(id, 0.65, 15);
    assert.ok(moving < vertical * 0.6, `${id}: ${moving.toFixed(2)} m/s at 15 m/s forward vs ${vertical.toFixed(2)} straight down`);
  }
});

test('collective down (autorotation) is unaffected', () => {
  for (const id of ROTORCRAFT) {
    const flight = new FlightController(() => 78, id), s = flight.state;
    s.position.y = 1500; s.throttle = 0;
    for (let i = 0; i < 120 * 20; i++) flight.update(1 / 120);
    assert.ok(Math.abs(s.verticalSpeed + 8.5) < 0.3, `${id} autorotates at ${s.verticalSpeed.toFixed(2)} m/s`);
  }
});
