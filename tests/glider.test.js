import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Scene, Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { runwayPoint } from '../src/airfield.js';
import { airportById, runwayDirection, RUNWAY_NEEDS } from '../src/airports.js';
import { Aerotow, TOW, createTowView } from '../src/aerotow.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'glider', type = FLEET[id], f = type.flight;
const field = runwayDirection(airportById('alpine-field'), airportById('alpine-field').reciprocal);
function onRunway() {
  const flight = new FlightController(groundHeight, id), point = runwayPoint(100, 0, field);
  flight.runwayStart(point.x, field.elevation + type.groundClearance, point.z, field.heading);
  return flight;
}

test('Sylph S15 is an engineless sailplane in the fleet, with its own model and a glider cockpit', () => {
  assert.equal(type.name, 'Sylph S15'); assert.equal(type.noEngine, true); assert.equal(type.fixedGear, true);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.match(type.help, /aerotow/i); assert.match(type.runwayHint, /Y releases/);
  const a = createAircraft(id); a.update(0.01, 0, { grounded: true, flightTime: 0 });
  const box = airframeBounds(a.group), size = box.getSize(new Vector3());
  assert.match(a.group.name, /Sylph S15/);
  assert.ok(Math.abs(box.min.y - (0.925 - type.groundClearance)) < 1e-6, 'tyres meet the runway datum');
  assert.ok(size.x > 15 && size.x < 15.4, `span ${size.x}`); assert.ok(size.z > 6.5 && size.z < 7.5, `length ${size.z}`);
  assert.ok(a.hook.z < box.min.z + 0.3, 'tow hook at the nose');
  assert.equal(a.surfaces.flaps.length, 2); assert.equal(a.surfaces.ailerons.length, 2);
  let meshes = 0; a.group.traverse(o => { if (o.isMesh) meshes++; }); assert.ok(meshes < 40, `${meshes} meshes`);
  a.dispose();
  const deck = createCockpit(id); assert.match(deck.name, /Sylph S15/); disposeObject(deck);
});

test('aerotow: the tug pulls the glider off the runway and up, releasing it at the release height', () => {
  const flight = onRunway(), s = flight.state, tow = new Aerotow();
  assert.equal(tow.sync(flight), 'towing');
  const start = s.position.y;
  let airborneAt = null, released = null;
  for (let i = 0; i < 240 * 60 && !released; i++) {
    const pitch = s.grounded ? (s.speed > f.rotateSpeed ? 1 : 0) : (0.1 - s.pitch) * 4;
    flight.update(1 / 60, tow.control(s, { pitch, throttle: -1 }));
    if (!s.grounded && airborneAt === null) airborneAt = s.distance;
    tow.sync(flight);
    const [event] = tow.drain(); if (event) released = event;
    assert.equal(s.crashed, false);
  }
  assert.ok(airborneAt !== null && airborneAt * 1.5 < RUNWAY_NEEDS[id].length, `towed take-off roll ${airborneAt} m`);
  assert.ok(released && released.reason === 'height', 'the tug released the glider');
  assert.ok(Math.abs(released.altitude - start - TOW.release) < 5, `released ${released.altitude - start} m up`);
  assert.equal(tow.release(s), false, 'no second release');
});

test('released, the sailplane has no power: the throttle stays shut and it glides near 40:1', () => {
  const flight = new FlightController(groundHeight, id), s = flight.state, tow = new Aerotow();
  assert.equal(tow.sync(flight), 'released', 'an airborne start is already off tow');
  assert.equal(s.throttle, 0);
  for (let i = 0; i < 60 * 60; i++) flight.update(1 / 60, tow.control(s, { throttle: 1 }));
  assert.equal(s.throttle, 0); assert.ok(s.spool < 0.01, `spool ${s.spool}`);
  const y0 = s.position.y, d0 = s.distance;
  for (let i = 0; i < 60 * 60; i++) flight.update(1 / 60, tow.control(s, { throttle: 1 }));
  const sink = (y0 - s.position.y) / 60, ratio = (s.distance - d0) / (y0 - s.position.y);
  assert.ok(s.speed > 25 && s.speed < 29, `glide speed ${s.speed}`);
  assert.ok(sink > 0.4 && sink < 0.9, `sink ${sink} m/s`); assert.ok(ratio > 35 && ratio < 60, `glide ratio ${ratio}`);
  assert.equal(s.crashed, false);
});

test('the pilot can release early; powered types never see a tow', () => {
  const flight = onRunway(), s = flight.state, tow = new Aerotow(); tow.sync(flight);
  for (let i = 0; i < 25 * 60; i++) flight.update(1 / 60, tow.control(s, { pitch: s.grounded ? (s.speed > f.rotateSpeed ? 1 : 0) : (0.1 - s.pitch) * 4 }));
  assert.equal(s.grounded, false);
  assert.equal(tow.release(s), true); assert.deepEqual(tow.drain().map(e => e.reason), ['pilot']);
  flight.update(1 / 60, tow.control(s, {})); assert.equal(s.throttle, 0);
  const trainer = new FlightController(groundHeight, 'trainer'), other = new Aerotow();
  assert.equal(other.sync(trainer), 'off');
  const inputs = { throttle: 1 }; assert.equal(other.control(trainer.state, inputs), inputs);
});

test('the tow view puts the tug ahead on the rope, peels it away after the release and cleans up', () => {
  const scene = new Scene(), view = createTowView(scene, createAircraft, x => FLEET[x].groundClearance);
  const flight = onRunway(), s = flight.state, tow = new Aerotow(), glider = createAircraft(id); tow.sync(flight);
  glider.group.position.copy(s.position); glider.group.quaternion.copy(s.quaternion);
  view.update(0.016, tow, s, glider);
  assert.ok(view.tug && scene.children.includes(view.tug.group) && scene.children.includes(view.rope));
  const ahead = view.tug.group.position.clone().sub(s.position);
  const forward = new Vector3(0, 0, -1).applyQuaternion(s.quaternion);
  assert.ok(Math.abs(ahead.dot(forward) - TOW.rope - 5) < 1e-6, 'tug a rope length ahead');
  const tyres = group => { let low = Infinity; group.updateMatrixWorld(true); group.traverse(o => { if (o.name === 'tyre') low = Math.min(low, new Box3().setFromObject(o, true).min.y); }); return low; };
  assert.ok(Math.abs(tyres(view.tug.group) - tyres(glider.group)) < 0.02, `both on the same runway: ${tyres(view.tug.group)} vs ${tyres(glider.group)}`);
  tow.release(s);
  for (let t = 0; t < TOW.peel + 1; t += 0.5) view.update(0.5, tow, s, glider);
  assert.equal(view.tug, null); assert.ok(!scene.children.includes(view.rope));
  view.dispose(); glider.dispose();
});
