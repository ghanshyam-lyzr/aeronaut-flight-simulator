import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Quaternion, Euler } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController, helicopterSound } from '../src/flight.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { RUNWAY_NEEDS } from '../src/airports.js';
import { NACELLE_SHARE } from '../src/tiltrotor.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'tiltrotor', type = FLEET[id], f = type.flight;
const topSpeed = which => {
  const flight = new FlightController(groundHeight, which), s = flight.state; let top = 0;
  for (let i = 0; i < 60 * 120; i++) { flight.update(1 / 120, { pitch: -1, throttle: s.position.y < 600 ? 1 : 0 }); top = Math.max(top, s.speed); }
  assert.equal(s.crashed, false); return top * 1.94384;
};

test('Corvara is a unique fictional tiltrotor on the rotorcraft model, with wheels and a quicker two-rotor beat', () => {
  assert.equal(type.name, 'Corvara V2'); assert.match(type.help, /fictional arcade tuning/);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration || t.badge === type.badge).length, 1);
  assert.equal(f.rotorcraft, true); assert.equal(type.landingGear, 'wheels'); assert.equal(RUNWAY_NEEDS[id].length, 0);
  const beat = helicopterSound(1, 0.6, 0, type.rotor), heavy = helicopterSound(1, 0.6, 0, FLEET.tandem.rotor);
  assert.ok(beat.rotor > heavy.rotor, 'a higher rotor note than the heavy tandem');
});

test('full forward cyclic tilts it to about 115 kt, well past the other helicopters, without losing height', () => {
  const tilt = topSpeed(id), light = topSpeed('helicopter');
  assert.ok(tilt > 110 && tilt < 125, `${tilt} kt`); assert.ok(tilt > light * 1.25, `${tilt} vs ${light}`);
  assert.match(type.choice, /115 kt/);
});

test('it hovers at its own collective and settles on its wheels', () => {
  const flight = new FlightController(groundHeight, id), s = flight.state;
  for (let i = 0; i < 20 * 120; i++) flight.update(1 / 120, {});
  assert.equal(s.crashed, false); assert.ok(Math.abs(s.throttle - f.hoverCollective) < 1e-9); assert.ok(Math.abs(s.verticalSpeed) < 0.3);
});

test('the nacelles take most of a forward tilt while the cabin stays near level; the discs keep the full tilt', () => {
  const a = createAircraft(id), pitch = -0.6;
  a.update(0.01, 0.6, { flightTime: 0, grounded: false, pitch, rotorSpeed: 1 });
  assert.ok(Math.abs(a.nacelleTilt - -pitch * NACELLE_SHARE) < 1e-9);
  a.group.rotation.set(pitch, 0, 0); a.group.updateMatrixWorld(true);
  const cabin = a.group.getObjectByName('airframe'), nacelles = []; a.group.traverse(o => { if (o.name === 'tilting nacelle') nacelles.push(o); });
  const pitchOf = o => new Euler().setFromQuaternion(o.getWorldQuaternion(new Quaternion()), 'XYZ').x;
  assert.ok(Math.abs(pitchOf(cabin) - pitch * (1 - NACELLE_SHARE)) < 1e-6, 'cabin keeps a fifth of the nose-down pitch');
  for (const n of nacelles) assert.ok(Math.abs(pitchOf(n) - pitch) < 1e-6, 'the disc keeps the flight model tilt');
  const disc = new Vector3(0, 1, 0).applyQuaternion(nacelles[0].getWorldQuaternion(new Quaternion()));
  assert.ok(disc.z < -0.5, 'rotor axis leans forward');
  a.update(0.01, 0.6, { flightTime: 0, grounded: true, pitch: 0 }); assert.equal(a.nacelleTilt, 0, 'upright on the ground');
  a.update(0.01, 0.6, { flightTime: 0, grounded: false, pitch: 0.3 }); assert.equal(a.nacelleTilt, 0, 'a nose-up flare tilts the whole aircraft');
  a.dispose();
});

test('airframe: wheels on the contact datum, counter-rotating proprotors clear of the cabin, protected blades and disposal', () => {
  const a = createAircraft(id); a.update(0.01, 0.6, { flightTime: 0, grounded: true, rotorSpeed: 1 });
  const box = airframeBounds(a.group), size = box.getSize(new Vector3());
  assert.ok(Math.abs(box.min.y + f.groundClearance) < 1e-6, 'tyres meet the contact datum');
  assert.ok(size.x > 16 && size.x < 19, `rotor-to-rotor span ${size.x}`); assert.ok(size.z > 11.5 && size.z < 14.5, `length ${size.z}`);
  const rotors = []; a.group.traverse(o => { if (o.name === 'proprotor') rotors.push(o); });
  assert.equal(rotors.length, 2);
  const before = rotors.map(r => r.rotation.y); a.update(0.1, 0.6, { flightTime: 1, grounded: true, rotorSpeed: 1 });
  assert.ok((rotors[0].rotation.y - before[0]) * (rotors[1].rotation.y - before[1]) < 0, 'opposite rotation');
  // Whatever their angle, the blade tips stay outboard of the 0.98 m half-width cabin.
  for (let step = 0; step < 12; step++) {
    a.update(0.013, 0.6, { flightTime: 2, grounded: true, rotorSpeed: 1 });
    for (const r of rotors) { const b = new Box3().setFromObject(r, true); assert.ok(Math.min(Math.abs(b.min.x), Math.abs(b.max.x)) > 1, 'blades clear the cabin'); }
  }
  let meshes = 0; a.group.traverse(o => { if (o.isMesh) meshes++; }); assert.ok(meshes < 90, `${meshes} meshes`);
  const resources = new Set(); a.group.traverse(o => { if (o.isMesh || o.isSprite) { resources.add(o.geometry); resources.add(o.material); if (o.material.map) resources.add(o.material.map); } });
  const released = new Set(); resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});

test('Corvara cockpit reads airspeed, collective, rotor speed and the nacelle angle', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => calls.push([name, ...args]), set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createCockpit(id);
  deck.userData.update({ speed: 50, position: { y: 1000 }, verticalSpeed: 0, throttle: 0.6, rotorSpeed: 1, pitch: -0.5, autopilot: false }, {}, {});
  const labels = calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  assert.ok(labels.includes('CORVARA V2  /  A-CV02')); assert.ok(labels.includes('ROTOR / ENG')); assert.ok(labels.includes('TORQUE'));
  assert.ok(labels.some(l => l.startsWith('COLLECTIVE %')), labels.join('|'));
  disposeObject(deck);
});
