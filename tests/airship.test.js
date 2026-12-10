import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Quaternion, Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { ENVELOPE_SHARE, VELARO } from '../src/velaro-z12.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'airship', type = FLEET[id], f = type.flight;
const knots = v => v * 1.94384;

test('Velaro Z12 is a unique airship on the rotorcraft model, a slow cruise near 60 kt', () => {
  assert.equal(type.name, 'Velaro Z12'); assert.equal(f.rotorcraft, true); assert.equal(type.landingGear, 'wheels');
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.match(type.choice, /airship/i); assert.match(type.help, /swivel/i);
  const flight = new FlightController(() => 0, id, { engine: 'javascript' }), s = flight.state; s.position.set(0, 800, 0);
  for (let i = 0; i < 10 * 60; i++) flight.update(1 / 60, {});
  assert.ok(Math.abs(s.verticalSpeed) < 0.3 && s.speed < 1, 'floats in a hover at its trim collective');
  for (let i = 0; i < 90 * 60; i++) flight.update(1 / 60, { pitch: -1 });
  assert.ok(knots(s.speed) > 55 && knots(s.speed) < 65, `cruise ${knots(s.speed)} kt`);
});

test('model: a 62 m envelope on gondola and tail wheels, three propellers, the side pair swivelling with speed', () => {
  const a = createAircraft(id); a.update(0.01, 0.5, { flightTime: 0, grounded: true, speed: 0, rotorSpeed: 1 });
  const box = airframeBounds(a.group), size = box.getSize(new Vector3());
  assert.match(a.group.name, /Velaro Z12/);
  assert.ok(Math.abs(box.min.y + f.groundClearance) < 1e-6, `wheels on the contact datum ${box.min.y}`);
  assert.ok(size.z > 62 && size.z < 66, `length ${size.z}`); assert.ok(size.y > 14 && size.y < 20, `height ${size.y}`);
  const props = []; a.group.traverse(o => { if (o.name === 'propeller') props.push(o); });
  assert.equal(props.length, 3);
  assert.equal(a.swivel, 1, 'discs flat for lift while parked');
  for (let i = 0; i < 300; i++) a.update(1 / 30, 0.5, { flightTime: 5, grounded: false, speed: 28, pitch: -0.3, rotorSpeed: 1 });
  assert.ok(a.swivel < 0.02, 'swivelled to push in cruise');
  // The envelope keeps only a share of the nose-down attitude; the propellers carry the rest.
  a.group.rotation.set(-0.3, 0, 0); a.group.updateMatrixWorld(true);
  const pitchOf = o => new Euler().setFromQuaternion(o.getWorldQuaternion(new Quaternion()), 'XYZ').x;
  assert.ok(Math.abs(pitchOf(a.group.getObjectByName('airframe')) - -0.3 * ENVELOPE_SHARE.pitch) < 1e-6);
  const before = props.map(p => p.rotation.z); a.update(0.1, 0.5, { flightTime: 6, speed: 28, rotorSpeed: 1 });
  props.forEach((p, i) => assert.notEqual(p.rotation.z, before[i]));
  assert.ok(VELARO.sideProp.x - VELARO.sideProp.radius > 7.25, 'side propellers clear the envelope');
  let meshes = 0; a.group.traverse(o => { if (o.isMesh) meshes++; }); assert.ok(meshes < 90, `${meshes} meshes`);
  const resources = new Set(); a.group.traverse(o => { if (o.isMesh) { resources.add(o.geometry); resources.add(o.material); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++)); a.dispose(); assert.equal(released, resources.size);
  const deck = createCockpit(id); assert.match(deck.name, /Velaro Z12/); disposeObject(deck);
});
