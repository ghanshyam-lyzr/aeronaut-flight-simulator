import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { WEATHERVANE, WEATHERVANE_TAPER_SPEED, TAXI_STEER_SPEED, weathervane, weathervaneRate, groundSteerRate, groundTurnRate } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const TAILWHEEL = ['biplane', 'bush', 'motorglider', 'aerobatic', 'racer', 'warbird'];
const deg = d => d * Math.PI / 180;
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const KT15 = 15 * 0.514444;

// A grounded aircraft on runway heading 0 (north), rolling steadily at `speed`, in a steady wind from `from` degrees.
function rolling(id, speed, from, windSpeed = KT15) {
  const f = FLEET[id].flight, flight = new FlightController(() => 78, id);
  // Prop torque is measured on its own (tests/prop-torque.test.js).
  flight.type = { ...flight.type, flight: { ...flight.type.flight, propTorque: 0 } };
  flight.setWind({ direction: deg(from), speed: windSpeed }, { immediate: true });
  const s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
  const spool = speed ? 0.2 + speed / f.groundThrust : 0;
  Object.assign(s, { speed, throttle: spool, spool });
  return flight;
}
const roll = (flight, seconds, controls = {}) => {
  for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, controls);
  return flight.state;
};

test('every fixed-wing type has a tuned weathervane gain; tailwheel types swing hardest, heavy jets least', () => {
  for (const id of FIXED_WING) assert.equal(weathervane(FLEET[id]), WEATHERVANE[id], `${id} is tuned explicitly`);
  for (const id of Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft)) assert.equal(weathervane(FLEET[id]), 0);
  const tricycle = FIXED_WING.filter(id => !TAILWHEEL.includes(id));
  const weakestTail = Math.min(...TAILWHEEL.map(id => weathervane(FLEET[id])));
  for (const id of tricycle) assert.ok(weathervane(FLEET[id]) < weakestTail, `${id} weathervanes less than any taildragger`);
  assert.ok(weathervane(FLEET.trainer) > weathervane(FLEET.widebody));
});

test('the law turns the nose into the wind, builds with wheel speed like steering and tapers at speed', () => {
  assert.equal(weathervaneRate(5, 0, 0.01), -0);
  assert.ok(weathervaneRate(5, TAXI_STEER_SPEED, 0.01) < 0, 'wind from the left turns the nose left');
  assert.ok(weathervaneRate(-5, TAXI_STEER_SPEED, 0.01) > 0, 'wind from the right turns it right');
  assert.equal(weathervaneRate(5, TAXI_STEER_SPEED / 2, 0.01) * 2, weathervaneRate(5, TAXI_STEER_SPEED, 0.01));
  assert.equal(weathervaneRate(5, WEATHERVANE_TAPER_SPEED, 0.01), weathervaneRate(5, TAXI_STEER_SPEED, 0.01));
  assert.ok(Math.abs(weathervaneRate(5, WEATHERVANE_TAPER_SPEED * 2, 0.01) * 2 - weathervaneRate(5, TAXI_STEER_SPEED, 0.01)) < 1e-15,
    'at twice the taper speed, half the swing');
});

test('a parked aircraft is held by its tyres in a strong crosswind', () => {
  for (const id of FIXED_WING) {
    const s = roll(rolling(id, 0, 90, 18), 5, { brake: 1 });
    assert.equal(s.heading, 0, id);
  }
});

test('hands-off, a rolling aircraft swings into a crosswind from either side; a headwind leaves it straight', () => {
  for (const id of FIXED_WING) {
    const right = roll(rolling(id, 12, 90), 2), left = roll(rolling(id, 12, 270), 2), head = roll(rolling(id, 12, 0), 2);
    assert.ok(right.grounded && left.grounded, id);
    assert.ok(angle(right.heading) > 0.01, `${id} turns towards a wind from the east: ${angle(right.heading)}`);
    assert.ok(Math.abs(angle(left.heading) + angle(right.heading)) < 1e-9, `${id} is symmetric`);
    assert.ok(Math.abs(angle(head.heading)) < 1e-9, `${id}: no swing in a headwind`);
  }
  // In the same wind and roll, a taildragger swings much more than a tricycle trainer or a 737.
  const swing = id => angle(roll(rolling(id, 12, 90), 2).heading);
  assert.ok(swing('biplane') > 2 * swing('trainer') && swing('trainer') > swing('airliner'));
  // A 15 kt crosswind yaws a biplane about 6°/s: noticeable, never violent.
  const rate = -weathervaneRate(KT15, 12, weathervane(FLEET.biplane)) * 180 / Math.PI;
  assert.ok(rate > 5 && rate < 7, `${rate}°/s`);
});

test('rudder always out-steers a 15 kt crosswind, from a slow taxi to the rotate speed', () => {
  for (const id of FIXED_WING) {
    const max = groundTurnRate(FLEET[id]), gain = weathervane(FLEET[id]);
    for (let v = 1; v <= FLEET[id].flight.rotateSpeed; v += 1) {
      const vane = Math.abs(weathervaneRate(KT15, v, gain)), rudder = groundSteerRate(1, v, max);
      assert.ok(rudder > 1.5 * vane, `${id} at ${v} m/s: rudder ${rudder.toFixed(3)} vs wind ${vane.toFixed(3)} rad/s`);
    }
    // And a pilot holding the centreline with rudder keeps the heading on a crosswind takeoff roll.
    const flight = rolling(id, 0, 90), s = flight.state;
    Object.assign(s, { throttle: 1 });
    for (let i = 0; i < 120 * 20 && s.grounded && s.speed < FLEET[id].flight.rotateSpeed * 0.9; i++) {
      flight.update(1 / 120, { yaw: Math.max(-1, Math.min(1, -angle(s.heading) * 40)) });
    }
    assert.ok(Math.abs(angle(s.heading)) < deg(1), `${id} held within 1°: ${(angle(s.heading) * 180 / Math.PI).toFixed(2)}°`);
  }
});
