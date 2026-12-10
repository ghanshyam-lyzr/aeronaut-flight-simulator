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

const id = 'twin', type = FLEET[id], f = type.flight;
const flying = () => new FlightController(groundHeight, id);
const run = (flight, seconds, controls = {}) => { for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, controls); };
const named = (root, name) => { const objects = []; root.traverse(o => { if (o.name === name) objects.push(o); }); return objects; };

test('Merla is a unique fictional piston twin: retractable gear, flaps, normal limits and a fuller voice', () => {
  assert.equal(type.name, 'Merla D4'); assert.match(type.help, /fictional arcade tuning/);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.equal(type.engine, 'piston'); assert.ok(!type.fixedGear && !type.noFlaps); assert.equal(f.aerobatic, false);
  assert.ok(f.cruiseSpeed > FLEET.trainer.flight.cruiseSpeed && f.cruiseSpeed < FLEET.commuter.flight.cruiseSpeed * 1.15);
  const voice = propellerSound(type.engine, 0.72, f.cruiseSpeed, type.propVoice), plain = propellerSound('piston', 0.72, f.cruiseSpeed);
  assert.ok(voice.tone < plain.tone && voice.toneGain > plain.toneGain);
  const flight = flying(); run(flight, 20);
  assert.equal(flight.state.crashed, false); assert.ok(Math.abs(flight.state.speed - f.cruiseSpeed) < 0.2); assert.equal(flight.state.gearDown, false);
});

for (const fieldId of ['alpine-field', 'verdance-meadow']) {
  const airport = airportById(fieldId);
  test(`Merla: depart with flaps, raise the gear, then land at ${fieldId} ${airport.reciprocal}`, t => {
    const field = runwayDirection(airport, airport.reciprocal), flight = flying(), s = flight.state, point = runwayPoint(100, 0, field), input = new FlightInputs(0);
    assert.equal(suitability(airport, id).rating, 'recommended');
    flight.runwayStart(point.x, field.elevation + type.groundClearance, point.z, field.heading); flight.cycleFlaps();
    for (let frame = 1; frame < 60 * 60 && s.grounded; frame++) {
      input.set({ throttle: 1, pitch: s.speed > f.rotateSpeed - f.flapStallGain - 3 ? 1 : 0 }, (frame - 1) / 60);
      input.advance(frame / 60, (dt, c) => flight.update(dt, c));
    }
    assert.equal(s.grounded, false); assert.equal(s.crashed, false);
    assert.ok(s.distance * 1.5 < RUNWAY_NEEDS[id].length, `takeoff ${s.distance}`);
    const takeoff = s.distance;
    run(flight, 4, { throttle: 1 }); flight.toggleGear(); assert.equal(s.gearDown, false);
    run(flight, 6, { throttle: 1 }); assert.equal(s.crashed, false); assert.equal(s.stalled, false); assert.ok(s.position.y > field.elevation + 40);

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
    t.diagnostic(JSON.stringify({ field: fieldId, takeoff, rollout, touchdown: mission.touchdown.speed }));
  });
}

test('wing nacelles carry counter-rotating props clear of the cabin and the ground; the commuter keeps its own nacelles', () => {
  const a = createAircraft(id), bounds = new Box3().setFromObject(a.group);
  const props = named(a.group, 'propeller'); assert.equal(props.length, 2);
  for (const prop of props) {
    const box = new Box3().setFromObject(prop);
    assert.ok(box.min.y > bounds.min.y + 0.2, 'props clear the runway');
    assert.ok(Math.min(Math.abs(box.min.x), Math.abs(box.max.x)) > 0.9, 'props clear the cabin');
  }
  const before = props.map(p => p.rotation.z); a.update(0.1, 0.72, { spool: 0.72, flightTime: 1 });
  const turned = props.map((p, i) => p.rotation.z - before[i]); assert.ok(turned[0] * turned[1] < 0, 'opposite rotation');
  a.dispose();
  const commuter = createAircraft('commuter'), cb = new Box3().setFromObject(commuter.group);
  assert.ok(Math.abs(FLEET.commuter.groundClearance + cb.min.y - 0.925) < 1e-6); commuter.dispose();
});

test('Merla cockpit shows both props, flaps and gear on the twin flight deck', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => calls.push([name, ...args]), set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createCockpit(id);
  deck.userData.update({ flightTime: 1, speed: 97, position: { y: 1000 }, verticalSpeed: 0, spool: 0.72, bank: 0, pitch: 0, heading: 0, flaps: 1, gearDown: false }, {}, {});
  const labels = calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  for (const value of ['RPM', 'L', 'R', 'FLAPS 15°', 'GEAR DOWN']) assert.ok(labels.includes(value), value);
  let throttles = 0, gearLever = null; deck.traverse(o => { if (o.name === 'throttle') throttles++; if (o.name === 'gear lever') gearLever = o; });
  assert.equal(throttles, 2, 'two throttles on the twin'); assert.ok(gearLever.visible && gearLever.rotation.x < 0, 'the gear lever is up');
  disposeObject(deck);
});
