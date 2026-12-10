import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { AFLOAT_DROP, AFLOAT_DRAFT, ONDINE } from '../src/ondine-a6.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'amphibian', type = FLEET[id], f = type.flight;
// Lake Azure: open water running 3 km north from here.
const LAKE = { x: -1800, z: -2800 };

/** Glides the type onto Lake Azure from 25 m with the given gear, holding a 1.5 m/s sink, and reports the result. */
function lakeLanding(id, gearDown) {
  const flight = new FlightController(groundHeight, id), s = flight.state, type = FLEET[id];
  assert.ok(groundHeight(LAKE.x, LAKE.z) <= 10.2 && groundHeight(LAKE.x, LAKE.z - 2500) <= 10.2, 'open water ahead');
  s.position.set(LAKE.x, 10 + type.groundClearance + 25, LAKE.z);
  Object.assign(s, { heading: 0, speed: type.landing.speed, gearDown, flaps: 2, throttle: 0.3, spool: 0.3 });
  flight.setQuaternion();
  for (let i = 0; i < 60 * 60 && !s.grounded && !s.crashed; i++) {
    const desired = Math.asin(-1.5 / Math.max(s.speed, 1));
    flight.update(1 / 60, { pitch: (desired - s.pitch) * 4 });
  }
  return flight;
}

test('Ondine A6 is a unique amphibian on retractable wheels with a turboprop deck', () => {
  assert.equal(type.name, 'Ondine A6'); assert.equal(f.amphibian, true); assert.ok(!type.fixedGear);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.match(type.help, /wheels up/i); assert.match(type.runwayHint, /lake/i);
  for (const other of Object.values(FLEET)) if (other.id !== id) assert.ok(!other.flight.amphibian, `${other.id} is not an amphibian`);
  const deck = createCockpit(id); assert.match(deck.name, /Ondine A6/); disposeObject(deck);
});

test('a wheels-up touchdown on the lake is a landing; it settles, stops and flies off the water again', () => {
  const flight = lakeLanding(id, false), s = flight.state;
  s.throttle = 0; assert.equal(flight.gearWarning, false, 'wheels up over water is right for an amphibian');
  s.throttle = 0; s.gearDown = true; assert.equal(flight.gearWarning, true, 'wheels down over water warns'); s.gearDown = false;
  assert.equal(s.crashed, false, s.crashReason); assert.equal(s.grounded, true);
  assert.ok(groundHeight(s.position.x, s.position.z) <= 10.2, 'on the water');
  s.throttle = s.spool = 0;
  for (let i = 0; i < 40 * 60; i++) flight.update(1 / 60, { brake: 1 });
  assert.ok(s.speed < 1, `stops on the water ${s.speed}`);
  Object.assign(s, { flaps: 1 });
  for (let i = 0; i < 60 * 60 && s.grounded; i++) { s.throttle = 1; flight.update(1 / 60, { pitch: s.speed > f.rotateSpeed - f.flapStallGain ? 1 : 0 }); }
  assert.equal(s.grounded, false, 'airborne off the lake'); assert.equal(s.crashed, false);
  for (let i = 0; i < 10 * 60; i++) { s.throttle = 1; flight.update(1 / 60, { pitch: (0.12 - s.pitch) * 4 }); }
  assert.ok(s.position.y > 10 + type.groundClearance + 20, 'climbing away');
});

test('wheels down in the water flips it; a landplane on the lake crashes as before', () => {
  for (const [who, gear] of [[id, true], ['trainer', true], ['utility', true]]) {
    const s = lakeLanding(who, gear).state;
    assert.equal(s.crashed, true, `${who} wheels ${gear ? 'down' : 'up'} on the water`);
  }
});

test('model: floats on the runway datum with wheels down; afloat they settle into the lake and rise onto the step', () => {
  const a = createAircraft(id), land = { flightTime: 0, grounded: true, gearDown: true, speed: 0, spool: 0 };
  a.update(0.01, 0, land);
  const box = airframeBounds(a.group), size = box.getSize(new Vector3());
  assert.ok(Math.abs(box.min.y - (0.925 - type.groundClearance)) < 1e-6, `wheels on the runway datum ${box.min.y}`);
  assert.ok(size.x > 15.8 && size.x < 16.2 && size.z > 11 && size.z < 12.5, JSON.stringify(size));
  const tyres = [], legs = []; a.group.traverse(o => { if (o.name === 'tyre') tyres.push(o); if (/^retractable/.test(o.name)) legs.push(o); });
  assert.equal(tyres.length, 4); assert.equal(legs.length, 4);
  assert.equal(a.afloat, 0);
  // Afloat at rest: the keels sit a little below the water (the lake's surface is the wheels' datum less the drop).
  a.update(0.01, 0, { ...land, flightTime: 0, gearDown: false });
  assert.equal(a.gearPosition, 0); assert.ok(legs.every(l => !l.visible), 'wheels tucked into the floats');
  assert.ok(Math.abs(a.afloat - (AFLOAT_DROP - AFLOAT_DRAFT)) < 1e-9);
  // Afloat the origin is groundClearance above the lake: the keels sit just under the water line at rest.
  const waterLine = -type.groundClearance;
  assert.ok(AFLOAT_DROP < -1, 'the model settles down to the water');
  assert.ok(Math.abs(ONDINE.keel + a.afloat - (waterLine - AFLOAT_DRAFT)) < 1e-9, 'keels a draft below the water line');
  for (let i = 0; i < 200; i++) a.update(1 / 30, 1, { flightTime: 5, grounded: true, gearDown: false, speed: 26, spool: 1 });
  assert.ok(Math.abs(a.afloat - AFLOAT_DROP) < 1e-3, 'on the step the draft is gone');
  for (let i = 0; i < 300; i++) a.update(1 / 30, 1, { flightTime: 9, grounded: false, gearDown: false, speed: 40, spool: 1 });
  assert.ok(Math.abs(a.afloat) < 0.01, 'airborne, the settle eases out');
  a.dispose();
});
