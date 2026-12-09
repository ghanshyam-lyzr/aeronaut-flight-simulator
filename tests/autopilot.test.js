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

import { approachGeometry, GLIDESLOPE, APR_MINIMUMS, AIM_POINT } from '../src/autopilot.js';
import { airportById } from '../src/airports.js';
import { runwayPoint } from '../src/airfield.js';
import { groundHeight } from '../src/world.js';

const field = airportById('alpine-field'), threshold = runwayPoint(0, 0, field);
const RUNWAY = { x: threshold.x, z: threshold.z, heading: field.heading, elevation: field.elevation, name: 'QAAF 36' };

// 9 km out on a 30° intercept, 600 m right of the centreline, below the glide path, gear down and a notch of flaps.
function approach(id) {
  const flight = new FlightController(groundHeight, id), s = flight.state, type = flight.type, ap = new Autopilot();
  const fx = Math.sin(field.heading), fz = -Math.cos(field.heading);
  s.position.set(threshold.x - fx * 9000 + Math.cos(field.heading) * 600, field.elevation + 300, threshold.z - fz * 9000 + Math.sin(field.heading) * 600);
  s.heading = field.heading - 0.5; s.gearDown = true; s.flaps = type.noFlaps ? 0 : 1;
  s.speed = (type.landing?.speed || 40) * 1.25;
  ap.setRunway({ ...RUNWAY, approachSpeed: (type.landing?.speed || 40) * 1.15 });
  ap.engage(flight); ap.toggleAutothrottle(flight);
  return { flight, s, ap, type };
}

test('approach geometry: signs, the 3° path and the needles', () => {
  const ahead = approachGeometry({ x: RUNWAY.x, y: RUNWAY.elevation + Math.tan(GLIDESLOPE) * (5000 + AIM_POINT), z: RUNWAY.z + 5000 }, RUNWAY);
  assert.ok(Math.abs(ahead.cross) < 1e-9 && Math.abs(ahead.glideslope) < 1e-9 && Math.abs(ahead.localizer) < 1e-9, 'on the beam 5 km out');
  assert.ok(approachGeometry({ x: RUNWAY.x + 100, y: 400, z: RUNWAY.z + 5000 }, RUNWAY).cross > 0, 'east of a north runway is right');
  assert.ok(approachGeometry({ x: RUNWAY.x, y: RUNWAY.elevation + 600, z: RUNWAY.z + 5000 }, RUNWAY).glideslope > 0, 'high is positive');
});

test('APR intercepts the localizer, captures the glide slope from below and hands over at 200 ft on the beam', () => {
  for (const id of ['trainer', 'bush', 'twin', 'jet', 'airliner', 'widebody', 'racer', 'fighter']) {
    const { flight, s, ap, type } = approach(id);
    assert.ok(ap.setApproach(flight) && ap.lateral === 'LOC' && ap.glideslopeArmed, id);
    let capturedAt = null, worstLoc = 0, worstGs = 0, last, t = 0, heldAltitude = true;
    const wheel = type.groundClearance ?? 2.8, start = s.position.y;
    while (t < 600 && ap.engaged && !s.crashed) {
      flight.update(dt, ap.command(flight, dt, {})); t += dt;
      if (capturedAt === null && ap.vertical !== 'GS' && Math.abs(s.position.y - start) > 20) heldAltitude = false;
      if (capturedAt === null && ap.vertical === 'GS') capturedAt = t;
      last = approachGeometry(s.position, RUNWAY, wheel);
      if (capturedAt !== null && last.distance < 4000) { worstLoc = Math.max(worstLoc, Math.abs(last.cross)); worstGs = Math.max(worstGs, Math.abs(s.position.y - last.pathHeight)); }
    }
    assert.equal(ap.lastEvent, 'minimums', `${id}: ${ap.lastEvent}`);
    assert.ok(capturedAt > 10, `${id} held its altitude until the beam came down (${capturedAt?.toFixed(0)} s)`);
    assert.ok(heldAltitude, `${id} did not leave the altitude before capture`);
    assert.ok(Math.abs(last.height - APR_MINIMUMS) < 3, `${id} hands over at ${last.height.toFixed(1)} m`);
    assert.ok(worstLoc < 10 && worstGs < 6, `${id}: localizer within ${worstLoc.toFixed(1)} m, glide path within ${worstGs.toFixed(1)} m`);
    assert.ok(!s.crashed && !s.stalled && !ap.autothrottle, id);
  }
});

test('APR needs a runway; HDG or another lateral mode leaves the approach', () => {
  const flight = new FlightController(() => 78, 'trainer'), ap = new Autopilot();
  assert.equal(ap.setApproach(flight), false);
  ap.setRunway(RUNWAY); assert.ok(ap.setApproach(flight));
  ap.setLateral('HDG'); assert.equal(ap.glideslopeArmed, false);
  ap.setRunway(null); assert.equal(ap.lateral, 'HDG');
});

test('the flight director shows what the autopilot commands, and clears when it lets go', () => {
  const flight = new FlightController(() => 78, 'trainer'), ap = new Autopilot();
  ap.engage(flight); ap.targets.heading = Math.PI / 2;
  flight.update(dt, ap.command(flight, dt, {}));
  assert.ok(ap.director && ap.director.bank > 0.1 && Number.isFinite(ap.director.pitch), 'banks right towards 090');
  flight.update(dt, ap.command(flight, dt, { roll: -1 }));
  assert.equal(ap.director, null, 'override clears it');
  ap.engage(flight); flight.update(dt, ap.command(flight, dt, {})); ap.disengage();
  assert.equal(ap.director, null);
});
