import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController, propellerSound } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { runwayCoordinates, runwayPoint } from '../src/airfield.js';
import { airportById, runwayDirection, RUNWAY_NEEDS, suitability } from '../src/airports.js';
import { LandingMission, TOUCHDOWN_ZONE } from '../src/landing-mission.js';

const id = 'warbird', type = FLEET[id], f = type.flight;
const flying = () => new FlightController(groundHeight, id);
const run = (flight, seconds, controls = {}) => { for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, controls); };
const named = (root, pattern) => { const objects = []; root.traverse(o => { if (pattern.test(o.name)) objects.push(o); }); return objects; };

test('Strale is a unique fictional warbird: retractable tailwheel gear, flaps, free aerobatics and a deep radial voice', () => {
  assert.equal(type.name, 'Strale W4'); assert.match(type.help, /fictional arcade tuning/);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration).length, 1);
  assert.equal(type.engine, 'piston'); assert.ok(!type.fixedGear && !type.noFlaps); assert.equal(f.aerobatic, true);
  assert.ok(f.cruiseSpeed > FLEET.racer.flight.cruiseSpeed && f.cruiseSpeed < FLEET.jet.flight.cruiseSpeed * 1.3);
  assert.ok(f.rollRate < FLEET.aerobatic.flight.rollRate, 'the heavy warbird rolls slower than the Silex A3');
  const deep = propellerSound(type.engine, 0.72, f.cruiseSpeed, type.propVoice), plain = propellerSound('piston', 0.72, f.cruiseSpeed);
  assert.ok(deep.tone < plain.tone && deep.toneGain > plain.toneGain);
  for (const other of Object.values(FLEET)) if (other.id !== id && other.propVoice) assert.ok(other.propVoice.pitch > type.propVoice.pitch, other.id);
});

test('Strale holds cruise, then pulls through a full loop and comes out flying', () => {
  const flight = flying(), s = flight.state;
  run(flight, 10); assert.ok(Math.abs(s.speed - f.cruiseSpeed) < 0.2); assert.equal(s.gearDown, false);
  flight.state.throttle = flight.state.spool = 1; run(flight, 5, { throttle: 1 });
  let inverted = false;
  for (let i = 0; i < 20 * 120 && !(inverted && s.pitch > -0.1 && s.pitch < 0.15 && Math.abs(s.bank) < 0.5); i++) {
    flight.update(1 / 120, { throttle: 1, pitch: 1 });
    inverted ||= Math.abs(s.bank) > 2.5;
  }
  assert.equal(inverted, true, 'went over the top'); assert.equal(s.crashed, false);
  run(flight, 3, { throttle: 1 }); assert.equal(s.crashed, false); assert.ok(s.speed > f.stallSpeed);
});

for (const fieldId of ['alpine-field', 'verdance-meadow']) {
  const airport = airportById(fieldId);
  test(`Strale: depart with flaps, raise the gear, then land at ${fieldId} ${airport.runway}`, t => {
    const field = runwayDirection(airport, airport.runway), flight = flying(), s = flight.state, point = runwayPoint(100, 0, field), input = new FlightInputs(0);
    assert.equal(suitability(airport, id).rating, 'recommended');
    flight.runwayStart(point.x, field.elevation + type.groundClearance, point.z, field.heading); flight.cycleFlaps();
    for (let frame = 1; frame < 60 * 60 && s.grounded; frame++) {
      input.set({ throttle: 1, pitch: s.speed > f.rotateSpeed - f.flapStallGain - 3 ? 1 : 0 }, (frame - 1) / 60);
      input.advance(frame / 60, (dt, c) => flight.update(dt, c));
    }
    assert.equal(s.grounded, false); assert.equal(s.crashed, false);
    assert.ok(s.distance * 1.5 < RUNWAY_NEEDS[id].length, `takeoff ${s.distance}`);
    const takeoff = s.distance;
    run(flight, 4, { throttle: 1, pitch: 0 }); flight.toggleGear(); assert.equal(s.gearDown, false);
    run(flight, 6, { throttle: 1 }); assert.equal(s.crashed, false); assert.ok(s.position.y > field.elevation + 60);

    const mission = new LandingMission(field), landingInput = new FlightInputs(0); mission.start(flight);
    assert.equal(s.flaps, 2); assert.equal(s.gearDown, true);
    const p = mission.profile;
    for (let frame = 1; frame < 90 * 60 && mission.active; frame++) {
      const height = s.position.y - field.elevation - p.clearance;
      const sink = height < 8 ? Math.min(1.8, p.maxSink * 0.65) : p.speed * p.slope;
      const desiredPitch = Math.asin((-sink + Math.max(0, 0.32 - s.spool) * 6) / Math.max(s.speed, 1));
      landingInput.set({ pitch: (desiredPitch - s.pitch) * 4, throttle: s.grounded ? -1 : 0 }, (frame - 1) / 60);
      landingInput.advance(frame / 60, (dt, c) => { if (!mission.active) return; flight.update(dt, c); mission.update(dt, s); });
    }
    assert.equal(mission.status, 'success', JSON.stringify(mission.snapshot()));
    assert.ok(mission.touchdown.along >= TOUCHDOWN_ZONE.start && mission.touchdown.along <= TOUCHDOWN_ZONE.end);
    const rollout = runwayCoordinates(s.position, field).along - mission.touchdown.along;
    assert.ok(rollout * 1.5 < RUNWAY_NEEDS[id].length, `rollout ${rollout}`);
    t.diagnostic(JSON.stringify({ field: fieldId, takeoff, touchdown: mission.touchdown, rollout }));
  });
}

test('radial cowl, four-blade prop clear of the ground, retracting tailwheel gear and bounded resources', () => {
  const a = createAircraft(id), bounds = new Box3().setFromObject(a.group);
  assert.ok(Math.abs(type.groundClearance + bounds.min.y - 0.925) < 1e-6, 'tyres sit on the runway');
  const prop = named(a.group, /^propeller$/)[0], propBox = new Box3().setFromObject(prop);
  assert.ok(propBox.min.y > bounds.min.y + 0.2, 'the big prop clears the ground in the level attitude');
  assert.equal(named(prop, /^blade$/).length, 4, 'four blades'); assert.equal(named(prop, /^blade tip$/).length, 4, 'four tips');
  const gear = named(a.group, /retractable/);
  assert.deepEqual(gear.map(g => g.name).sort(), ['retractable main gear', 'retractable main gear', 'retractable tailwheel']);
  const s = { flightTime: 5, gearDown: true, flaps: 0, speed: f.cruiseSpeed, bank: 0, pitch: 0, heading: 0, bodyRates: { roll: 0, pitch: 0, yaw: 0 } };
  a.update(0.1, 0.72, { ...s, flightTime: 0 }); assert.equal(a.gearPosition, 1, 'a fresh start shows the gear where it is set');
  for (let i = 0; i < 60; i++) a.update(0.1, 0.72, { ...s, gearDown: false });
  assert.equal(a.gearPosition, 0); assert.ok(gear.every(g => !g.visible));
  const resources = new Set(); let meshes = 0;
  a.group.traverse(o => { if (o.isMesh) { meshes++; resources.add(o.geometry); resources.add(o.material); } });
  assert.ok(meshes < 80, `${meshes} meshes`);
  const released = new Set(); resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});

test('Strale cockpit uses the single-seat dial deck with the bubble canopy frame', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => calls.push([name, ...args]), set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createCockpit(id), bubbleDeck = createCockpit('aerobatic');
  deck.userData.update({ flightTime: 1, speed: 120, position: { y: 1000 }, verticalSpeed: 2, spool: 0.7, bank: 0, pitch: 0, heading: 0, flaps: 0, gearDown: false }, {}, {});
  const labels = calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  for (const value of ['AIRSPEED', 'RPM', 'GEAR DOWN']) assert.ok(labels.includes(value), value);
  const hoops = root => { let n = 0; root.traverse(o => { if (o.name === 'canopy hoop') n++; }); return n; };
  assert.equal(hoops(deck), 1); assert.equal(hoops(bubbleDeck), 1, 'same open bubble-canopy frame as the Silex A3');
  disposeObject(deck); disposeObject(bubbleDeck);
});
