import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { Autopilot, autopilotAvailable, bearingTo, FEET, KNOT, FPM, AP_MAX_BANK } from '../src/autopilot.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);
const dt = 1 / 120;
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const fly = (flight, ap, seconds, pilot = () => ({}), each = () => {}) => {
  for (let i = 0; i < seconds * 120; i++) { flight.update(dt, ap.command(flight, dt, pilot(i * dt))); each(); }
};

test('only fixed-wing types have the autopilot; bearings follow the world axes', () => {
  for (const id of FIXED_WING) assert.ok(autopilotAvailable(FLEET[id]), id);
  for (const id of Object.keys(FLEET).filter(id => FLEET[id].flight.rotorcraft)) assert.ok(!autopilotAvailable(FLEET[id]), id);
  assert.ok(Math.abs(bearingTo({ x: 0, z: 0 }, { x: 0, z: -100 })) < 1e-12, 'north is −z');
  assert.ok(Math.abs(bearingTo({ x: 0, z: 0 }, { x: 100, z: 0 }) - Math.PI / 2) < 1e-12, 'east is +x');
  const heli = new FlightController(() => 78, 'helicopter'), ap = new Autopilot();
  assert.equal(ap.engage(heli), false);
});

test('engaging holds the current heading and altitude in every fixed-wing type', () => {
  for (const id of FIXED_WING) {
    const flight = new FlightController(() => 78, id), s = flight.state, ap = new Autopilot();
    assert.ok(ap.engage(flight), id);
    const heading = s.heading;
    fly(flight, ap, 60);
    assert.ok(ap.engaged, `${id}: ${ap.lastEvent}`);
    assert.ok(Math.abs(s.position.y - ap.targets.altitude) < 15 * FEET, `${id} holds altitude: ${((s.position.y - ap.targets.altitude) / FEET).toFixed(0)} ft`);
    assert.ok(Math.abs(angle(s.heading - heading)) < 0.01, `${id} holds heading`);
  }
});

test('HDG turns to a new heading at a gentle bank; V/S climbs and captures the selected altitude; A/T holds speed', () => {
  for (const id of FIXED_WING) {
    const flight = new FlightController(() => 78, id), s = flight.state, ap = new Autopilot();
    ap.engage(flight);
    const start = s.position.y;
    ap.targets.heading = Math.PI / 2;
    ap.targets.altitude = start + 1000 * FEET; ap.targets.verticalSpeed = 700 * FPM; ap.setVertical('VS');
    ap.toggleAutothrottle(flight); ap.targets.speed = s.speed - 10 * KNOT;
    let maxBank = 0, peakVs = 0;
    fly(flight, ap, 150, undefined, () => { maxBank = Math.max(maxBank, Math.abs(s.bank)); peakVs = Math.max(peakVs, s.verticalSpeed); });
    assert.ok(ap.engaged && ap.vertical === 'ALT', `${id}: ${ap.vertical} ${ap.lastEvent}`);
    assert.ok(Math.abs(angle(s.heading - Math.PI / 2)) < 0.01, `${id} on heading`);
    assert.ok(maxBank <= AP_MAX_BANK + 0.03, `${id} banks ${(maxBank * 57.3).toFixed(1)}°`);
    assert.ok(Math.abs(s.position.y - ap.targets.altitude) < 20 * FEET, `${id} captured: ${((s.position.y - ap.targets.altitude) / FEET).toFixed(0)} ft`);
    assert.ok(peakVs < 900 * FPM, `${id} climbed at ${(peakVs / FPM).toFixed(0)} fpm`);
    assert.ok(Math.abs(s.speed - ap.targets.speed) < 2 * KNOT, `${id} speed ${((s.speed - ap.targets.speed) / KNOT).toFixed(1)} kt`);
    assert.ok(!s.crashed && !s.stalled, id);
  }
});

test('NAV flies direct to the selected destination', () => {
  for (const id of ['trainer', 'airliner', 'jet', 'aerobatic']) {
    const flight = new FlightController(() => 78, id), s = flight.state, ap = new Autopilot();
    ap.engage(flight);
    const target = { x: s.position.x + 8000, z: s.position.z + 3000, name: 'TEST' };
    ap.setDestination(target);
    assert.ok(ap.setLateral('NAV'));
    let closest = Infinity;
    fly(flight, ap, 400, undefined, () => { closest = Math.min(closest, Math.hypot(target.x - s.position.x, target.z - s.position.z)); });
    assert.ok(closest < 700, `${id} passes within ${closest.toFixed(0)} m`);
  }
  const ap = new Autopilot();
  assert.equal(ap.setLateral('NAV'), false, 'no destination, no NAV');
});

test('pilot inputs take over; the autopilot drops out on the ground, in a stall and on throttle for A/T', () => {
  const flight = new FlightController(() => 78, 'trainer'), ap = new Autopilot();
  ap.engage(flight); ap.toggleAutothrottle(flight);
  fly(flight, ap, 1, () => ({ throttle: 1 }));
  assert.ok(ap.engaged && !ap.autothrottle && ap.lastEvent === 'throttle');
  fly(flight, ap, 1, () => ({ roll: 0.6 }));
  assert.ok(!ap.engaged && ap.lastEvent === 'override');
  const parked = new FlightController(() => 78, 'trainer');
  parked.runwayStart(0, 78 + (FLEET.trainer.groundClearance ?? 2.8), 0);
  assert.equal(new Autopilot().engage(parked), false, 'not on the ground');
  // Assist and the autopilot never fly together.
  const assisted = new FlightController(() => 78, 'trainer'), ap2 = new Autopilot();
  assisted.toggleAutopilot(); ap2.engage(assisted);
  assert.equal(assisted.state.autopilot, false);
});
