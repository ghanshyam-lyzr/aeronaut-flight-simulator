import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';

const flat = () => 40;
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} vs ${expected}`);
const wind = (direction, speed) => ({ direction, speed });

test('every aircraft starts parked with current airspeed, before any physics step', () => {
  for (const [id, type] of Object.entries(FLEET)) {
    const f = new FlightController(flat, id);
    // Repeat starts at the same flight time, including a non-cardinal runway and its reciprocal.
    for (const heading of [0, 0.7, 0.7 + Math.PI]) {
      for (const [offset, speed, fixedWingAirspeed] of [[0, 0, 0], [0, 8, 8], [Math.PI, 8, 0], [Math.PI / 2, 8, 0]]) {
        f.setWind(wind(heading + offset, speed), { immediate: true });
        const s = f.runwayStart(15, 40 + (type.groundClearance ?? 2.8), -20, heading);
        assert.equal(s, f.state);
        assert.equal(s.grounded, true, id);
        assert.equal(s.speed, 0, `${id}: wheels/ground motion stopped`);
        assert.deepEqual(s.velocity.toArray(), [0, 0, 0], id);
        close(s.airspeed, type.flight.rotorcraft ? speed : fixedWingAirspeed, `${id}: runway ${heading}, wind offset ${offset}`);
        assert.equal(s.flightTime, 0, `${id}: no synthetic flight step`);
        assert.equal(f.windSnapshot().time, 0, `${id}: wind clock unchanged`);
        assert.equal(s.distance, 0, `${id}: no roll distance added`);
        assert.equal(s.throttle, 0, id);
        assert.equal(s.spool, 0, id);
        assert.equal(s.crashed, false, id);
      }
    }
  }
});

test('immediate wind setup refreshes parked airspeed without moving an aircraft or advancing clocks', () => {
  for (const [id, type] of Object.entries(FLEET)) {
    const f = new FlightController(flat, id);
    const s = f.runwayStart(15, 40 + (type.groundClearance ?? 2.8), -20, 0);
    f.update(0.1, { brake: 1 });
    const position = s.position.toArray(), quaternion = s.quaternion.toArray();
    const time = s.flightTime, windTime = f.windSnapshot().time;
    for (const [direction, speed, fixedWingAirspeed] of [[0, 12, 12], [Math.PI, 12, 0], [Math.PI / 2, 12, 0], [0, 0, 0]]) {
      f.setWind(wind(direction, speed), { immediate: true });
      close(s.airspeed, type.flight.rotorcraft ? speed : fixedWingAirspeed, `${id}: wind changed while parked`);
      assert.deepEqual(s.position.toArray(), position, id);
      assert.deepEqual(s.quaternion.toArray(), quaternion, id);
      assert.deepEqual(s.velocity.toArray(), [0, 0, 0], id);
      assert.equal(s.speed, 0, id);
      assert.equal(s.flightTime, time, id);
      assert.equal(f.windSnapshot().time, windTime, id);
      assert.equal(s.distance, 0, id);
    }
  }
});

test('leaving a runway start restores airborne airspeed and preserves normal wind blending', () => {
  for (const id of Object.keys(FLEET)) {
    const f = new FlightController(flat, id);
    f.setWind(wind(0, 8), { immediate: true });
    f.runwayStart(0, 43, 0, 0);
    const s = f.reset();
    assert.equal(s.grounded, false, id);
    assert.equal(s.airspeed, s.speed, `${id}: reset airborne`);
    f.update(0.1);
    f.setWind(wind(Math.PI / 2, 12), { immediate: true });
    assert.equal(s.airspeed, s.speed, `${id}: airborne wind setup keeps the flight model airspeed`);
    f.runwayStart(0, 43, 0, 0);
    const airspeed = s.airspeed, sample = s.windVelocity.toArray();
    f.setWind(wind(0, 18));
    assert.equal(s.airspeed, airspeed, `${id}: a deferred wind change waits for simulation time`);
    assert.deepEqual(s.windVelocity.toArray(), sample, id);
    assert.equal(f.windSnapshot().transitioning, true, id);
  }
});

test('immediate wind setup keeps wheel speed and adds only the headwind component to rolling airspeed', () => {
  for (const [id, type] of Object.entries(FLEET)) {
    if (type.flight.rotorcraft) continue;
    const f = new FlightController(flat, id);
    const s = f.runwayStart(0, 40 + (type.groundClearance ?? 2.8), 0, Math.PI / 2);
    for (let step = 0; step < 4 * 120; step++) f.update(1 / 120, { throttle: 1 });
    assert.equal(s.grounded, true, `${id}: rolling with the stick released`);
    assert.ok(s.speed > 0, `${id}: accelerated with normal controls`);
    // Prop torque swings a hands-off roll a little; square the heading up so the wind is exactly abeam again.
    s.heading = Math.PI / 2;
    const wheelSpeed = s.speed, position = s.position.toArray(), time = s.flightTime, distance = s.distance;
    for (const [direction, airspeed] of [[Math.PI / 2, wheelSpeed + 8], [Math.PI * 1.5, Math.max(0, wheelSpeed - 8)], [0, wheelSpeed]]) {
      f.setWind(wind(direction, 8), { immediate: true });
      close(s.airspeed, airspeed, `${id}: rolling airspeed`);
      assert.equal(s.speed, wheelSpeed, id);
      assert.deepEqual(s.position.toArray(), position, id);
      assert.equal(s.flightTime, time, id);
      assert.equal(s.distance, distance, id);
    }
  }
});

test('rotorcraft resets and selections report wind-relative airspeed in a stationary airborne hover', () => {
  for (const [id, type] of Object.entries(FLEET)) {
    if (!type.flight.rotorcraft) continue;
    const f = new FlightController(flat, 'trainer');
    for (const config of [wind(0, 0), wind(0, 8), wind(1.1, 12), 'gusts']) {
      f.setWind(config, { immediate: true });
      f.setAircraft(id);
      const s = f.state;
      const check = label => {
        const expected = Math.hypot(s.windVelocity.x, s.windVelocity.z);
        assert.equal(s.grounded, false, label);
        assert.deepEqual(s.velocity.toArray(), [0, 0, 0], label);
        close(s.speed, expected, `${id}: ${label} true airspeed`);
        close(s.airspeed, expected, `${id}: ${label} displayed airspeed`);
        assert.equal(s.flightTime, 0, label);
        assert.equal(f.windSnapshot().time, 0, label);
        assert.equal(s.distance, 0, label);
      };
      check('aircraft selection');
      for (let i = 0; i < 120; i++) f.update(1 / 120, { pitch: -0.3, throttle: 0.1 });
      f.reset(); check('airborne reset');
    }
  }
});

test('immediate airborne rotorcraft wind changes refresh both airspeeds without moving or stepping the aircraft', () => {
  const motion = s => ({ position: s.position.toArray(), velocity: s.velocity.toArray(), quaternion: s.quaternion.toArray(),
    flightTime: s.flightTime, distance: s.distance, throttle: s.throttle, spool: s.spool, rotorSpeed: s.rotorSpeed,
    verticalSpeed: s.verticalSpeed, gForce: s.gForce, autopilot: s.autopilot });
  for (const [id, type] of Object.entries(FLEET)) {
    if (!type.flight.rotorcraft) continue;
    const f = new FlightController(flat, id), s = f.state;
    for (let i = 0; i < 3 * 120; i++) f.update(1 / 120, { pitch: -0.4, roll: 0.2, throttle: 0.1 });
    assert.ok(s.velocity.length() > 1 && s.velocity.y > 0, `${id}: translating and climbing with ordinary controls`);
    const before = motion(s), windTime = f.windSnapshot().time;
    for (const config of [wind(0, 8), wind(Math.PI, 12), wind(Math.PI / 2, 6), wind(0, 0)]) {
      f.setWind(config, { immediate: true });
      const expected = Math.hypot(s.velocity.x - s.windVelocity.x, s.velocity.y, s.velocity.z - s.windVelocity.z);
      close(s.speed, expected, `${id}: refreshed true airspeed includes vertical and lateral motion`);
      close(s.airspeed, expected, `${id}: refreshed display`);
      assert.deepEqual(motion(s), before, id);
      assert.equal(f.windSnapshot().time, windTime, id);
      f.update(0); assert.deepEqual(motion(s), before, `${id}: a paused update remains frozen`);
    }
    f.update(1 / 120);
    close(s.speed, Math.hypot(s.velocity.x - s.windVelocity.x, s.velocity.y, s.velocity.z - s.windVelocity.z), `${id}: normal physics continues consistently`);
  }
});

test('immediate wind changes preserve a crashed rotorcraft zero-speed state', () => {
  for (const [id, type] of Object.entries(FLEET)) {
    if (!type.flight.rotorcraft) continue;
    const f = new FlightController(flat, id), s = f.state;
    // Cut collective from the ordinary airborne reset until the real collision model records a crash.
    for (let i = 0; i < 90 * 120 && !s.crashed; i++) f.update(1 / 120, { throttle: -1 });
    assert.equal(s.crashed, true, id);
    const position = s.position.toArray(), time = s.flightTime, windTime = f.windSnapshot().time;
    f.setWind(wind(0, 8), { immediate: true });
    assert.equal(s.speed, 0, id); assert.equal(s.airspeed, 0, id);
    assert.deepEqual(s.position.toArray(), position, id);
    assert.equal(s.flightTime, time, id); assert.equal(f.windSnapshot().time, windTime, id);
  }
});
