import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { runwayCoordinates, runwayPoint } from '../src/airfield.js';
import { airportById, runwayDirection, RUNWAY_NEEDS, suitability } from '../src/airports.js';
import { LandingMission, TOUCHDOWN_ZONE } from '../src/landing-mission.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'jettrainer', type = FLEET[id], f = type.flight;
const flying = () => new FlightController(groundHeight, id);
const run = (flight, seconds, controls = {}) => { for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, controls); };

test('Alcyon is a unique fictional jet trainer between the props and the fighters', () => {
  assert.equal(type.name, 'Alcyon T5'); assert.match(type.help, /fictional arcade tuning/);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.equal(type.engine, 'turbofan'); assert.equal(f.aerobatic, true); assert.ok(!type.fixedGear && !type.noFlaps);
  assert.ok(f.cruiseSpeed > FLEET.warbird.flight.cruiseSpeed && f.cruiseSpeed < FLEET.fighter.flight.cruiseSpeed);
  assert.ok(f.rollRate < FLEET.fighter.flight.rollRate && f.rollRate > FLEET.warbird.flight.rollRate);
  const flight = flying(), s = flight.state; run(flight, 15);
  assert.equal(s.crashed, false); assert.ok(Math.abs(s.speed - f.cruiseSpeed) < 0.3);
});

test('Alcyon pulls through a full loop at full power and comes out flying', () => {
  const flight = flying(), s = flight.state; s.throttle = s.spool = 1; run(flight, 6, { throttle: 1 });
  let inverted = false;
  for (let i = 0; i < 25 * 120 && !(inverted && s.pitch > -0.1 && s.pitch < 0.15 && Math.abs(s.bank) < 0.5); i++) {
    flight.update(1 / 120, { throttle: 1, pitch: 1 }); inverted ||= Math.abs(s.bank) > 2.5;
  }
  assert.equal(inverted, true); assert.equal(s.crashed, false);
});

test('Alcyon departs Alpine Field 36 with flaps, then flies the landing mission to a stop', t => {
  const airport = airportById('alpine-field'), field = runwayDirection(airport, airport.runway), flight = flying(), s = flight.state, input = new FlightInputs(0);
  assert.equal(suitability(airport, id).rating, 'recommended');
  const point = runwayPoint(100, 0, field); flight.runwayStart(point.x, field.elevation + type.groundClearance, point.z, field.heading); flight.cycleFlaps();
  for (let frame = 1; frame < 60 * 60 && s.grounded; frame++) {
    input.set({ throttle: 1, pitch: s.speed > f.rotateSpeed - f.flapStallGain - 3 ? 1 : 0 }, (frame - 1) / 60);
    input.advance(frame / 60, (dt, c) => flight.update(dt, c));
  }
  assert.equal(s.grounded, false); assert.equal(s.crashed, false);
  assert.ok(s.distance * 1.5 < RUNWAY_NEEDS[id].length, `takeoff ${s.distance}`);
  const takeoff = s.distance;
  const mission = new LandingMission(field), landing = new FlightInputs(0); mission.start(flight);
  const p = mission.profile;
  for (let frame = 1; frame < 90 * 60 && mission.active; frame++) {
    const height = s.position.y - field.elevation - p.clearance;
    const sink = height < 8 ? Math.min(1.8, p.maxSink * 0.65) : p.speed * p.slope;
    const desiredPitch = Math.asin((-sink + Math.max(0, 0.32 - s.spool) * 6) / Math.max(s.speed, 1));
    landing.set({ pitch: (desiredPitch - s.pitch) * 4, throttle: s.grounded ? -1 : 0 }, (frame - 1) / 60);
    landing.advance(frame / 60, (dt, c) => { if (!mission.active) return; flight.update(dt, c); mission.update(dt, s); });
  }
  assert.equal(mission.status, 'success', JSON.stringify(mission.snapshot()));
  assert.ok(mission.touchdown.along >= TOUCHDOWN_ZONE.start && mission.touchdown.along <= TOUCHDOWN_ZONE.end);
  const rollout = runwayCoordinates(s.position, field).along - mission.touchdown.along;
  assert.ok(rollout * 1.5 < RUNWAY_NEEDS[id].length, `rollout ${rollout}`);
  t.diagnostic(JSON.stringify({ takeoff, rollout, touchdown: mission.touchdown.speed }));
});

test('airframe: cheek intakes with fans that spin together, a tail nozzle, no propeller, a tandem bubble that slides', () => {
  const a = createAircraft(id), fans = [], props = [];
  a.group.traverse(o => { if (o.name === 'turbofan fan') fans.push(o); if (o.name === 'propeller') props.push(o); });
  assert.equal(fans.length, 2); assert.equal(props.length, 0);
  assert.ok(fans.every(fan => fan.position.z < -1.5), 'intakes ahead of the wing');
  const before = fans.map(fan => fan.rotation.z); a.update(0.1, 0.8, { flightTime: 1, spool: 0.8 });
  const turned = fans.map((fan, i) => fan.rotation.z - before[i]); assert.ok(turned[0] > 0 && turned[1] > 0, 'one engine: both faces turn the same way');
  const box = airframeBounds(a.group), size = box.getSize(new box.min.constructor());
  assert.ok(size.z > 10.5 && size.z < 12.5, `length ${size.z}`); assert.ok(size.x > 9 && size.x < 10, `span ${size.x}`);
  a.update(0.01, 0, { flightTime: 0, grounded: true, speed: 0, spool: 0.05 }); assert.equal(a.canopy, 1);
  a.dispose();
  const deck = createCockpit(id); let hoops = 0, posts = 0; deck.traverse(o => { if (o.name === 'canopy hoop') hoops++; if (o.name === 'door post') posts++; });
  assert.match(deck.name, /Alcyon T5/); assert.equal(hoops, 1, 'the single-seat dial deck under an open bubble frame'); assert.equal(posts, 0); disposeObject(deck);
});
