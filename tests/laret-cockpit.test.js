import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { createLaretCockpit, laretReadout, laretControlPose, LARET_TRAVEL } from '../src/laret-cockpit.js';
import { FlightController } from '../src/flight.js';
import { Systems } from '../src/systems.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { let found = null; root.traverse(o => { if (o.name === name) found = found ?? o; }); return found; };

test('Laret readout turns the rotorcraft state into gauge values without changing it', () => {
  const state = { airspeed: 20, speed: 20, position: { y: 94 }, verticalSpeed: -1.2, heading: Math.PI, bank: 0.05, pitch: -0.08, rotorSpeed: 1, spool: 0.58, throttle: 0.58, autopilot: true, headingHold: true, flightTime: 70 };
  const before = structuredClone(state), v = laretReadout(state, { systems: { fuel: 0.5, failures: { engine: false, flaps: false } } });
  assert.equal(v.airspeedKt, 39); assert.equal(v.altitudeFt, 310); assert.equal(v.verticalFpm, -240); assert.equal(v.headingDeg, 180);
  assert.equal(v.rotorPct, 100); assert.equal(v.collectivePct, 58); assert.equal(v.hoverPct, 58); assert.equal(v.torquePct, 63); assert.equal(v.fuel, 50);
  assert.equal(v.hoverHold, true); assert.equal(v.headingHold, true); assert.equal(v.minutes, 1); assert.equal(v.seconds, 10); assert.deepEqual(v.messages, []);
  assert.deepEqual(state, before);
  const low = laretReadout({ rotorSpeed: 0.8, grounded: false, spool: 1, throttle: 1 }, { systems: { fuel: 0.1, failures: { engine: false }, restarting: false } });
  assert.deepEqual(low.messages.map(([m]) => m), ['LOW ROTOR RPM', 'LOW FUEL', 'TORQUE LIMIT']);
  const out = laretReadout({ rotorSpeed: 0.95, spool: 0.5 }, { systems: { fuel: 1, failures: { engine: true }, restarting: true, restartProgress: 0.25 } });
  assert.equal(out.engineOut, true); assert.equal(out.torquePct, 0); assert.ok(out.messages.some(([m]) => m === 'ENG RESTART 25%'));
  for (const invalid of [undefined, NaN, Infinity, '5']) {
    const bad = laretReadout({ airspeed: invalid, speed: invalid, position: { y: invalid }, heading: invalid, bank: invalid, pitch: invalid, verticalSpeed: invalid, rotorSpeed: invalid, spool: invalid, throttle: invalid }, {});
    for (const key of ['airspeedKt', 'altitudeFt', 'verticalFpm', 'headingDeg', 'bank', 'pitch', 'rotorPct', 'enginePct', 'torquePct', 'collectivePct', 'tempC']) assert.ok(Number.isFinite(bad[key]), `${key} for ${invalid}`);
  }
});

test('the cyclic tilts with the stick, the collective rises with power, the pedals slide with yaw', () => {
  const deck = createLaretCockpit(), cyclic = named(deck, 'cyclic'), collective = named(deck, 'collective'), left = named(deck, 'left pedal'), right = named(deck, 'right pedal'), lamp = named(deck, 'hover hold lamp');
  deck.userData.update({ throttle: 0, rotorSpeed: 1 }, { pitch: 0, roll: 0, yaw: 0 }, {});
  assert.equal(cyclic.rotation.x + 0, 0); assert.equal(cyclic.rotation.z + 0, 0); assert.equal(collective.rotation.x, LARET_TRAVEL.collectiveRest); assert.equal(lamp.material.emissiveIntensity, 0);
  deck.userData.update({ throttle: 1, rotorSpeed: 1, autopilot: true }, { pitch: -1, roll: 1, yaw: 1 }, {});
  assert.ok(cyclic.rotation.x < -0.2, 'W pushes the cyclic forward'); assert.ok(cyclic.rotation.z < -0.2, 'D tilts the cyclic right');
  assert.ok(Math.abs(collective.rotation.x - (LARET_TRAVEL.collectiveRest + LARET_TRAVEL.collective)) < 1e-9, 'full collective is the lever raised');
  assert.ok(right.position.z > left.position.z, 'right pedal forward for right yaw'); assert.equal(lamp.material.emissiveIntensity, 1, 'hover hold lights its lamp');
  const pose = laretControlPose(laretReadout({ throttle: 0.58 }, {}), { pitch: 0.5 });
  assert.ok(Math.abs(pose.collective - (LARET_TRAVEL.collectiveRest + 0.58 * LARET_TRAVEL.collective)) < 1e-9); assert.ok(Math.abs(pose.cyclicPitch - 0.5 * LARET_TRAVEL.cyclic) < 1e-9);
  disposeObject(deck);
});

test('every part stays beyond the 1 m near plane at every control extreme; the console is narrow with the chin open beside it', () => {
  const deck = createLaretCockpit(), box = new Box3();
  for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }, {}]) {
    deck.userData.update({ throttle: 1, rotorSpeed: 1 }, inputs, {}); deck.updateMatrixWorld(true);
    deck.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${o.name || 'part'} reaches z=${box.max.z.toFixed(2)} with ${JSON.stringify(inputs)}`); });
  }
  assert.ok(deck.userData.screens.console.width < 1, 'the console leaves the chin windows open either side');
  assert.ok(deck.userData.eyePitch < 0);
  disposeObject(deck);
});

test('the helicopter dispatches to the Laret deck; fit narrows and raises the console on phones', () => {
  const deck = createCockpit('helicopter');
  assert.equal(deck.name, 'Laret H4 — cockpit'); assert.equal(typeof deck.userData.update, 'function');
  const panel = deck.userData.panel;
  deck.userData.fit(16 / 9); assert.equal(panel.scale.x, 1);
  deck.userData.fit(390 / 844); assert.ok(panel.scale.x < 0.6 && panel.scale.x >= 0.55); assert.ok(panel.position.y > -0.3);
  disposeObject(deck);
});

test('the console paints from a real hover with the real systems, caches unchanged values and disposes fully', t => {
  const original = globalThis.document, calls = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => gradient : (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const flight = new FlightController(() => 400, 'helicopter'), systems = new Systems(), deck = createLaretCockpit();
  flight.state.position.y = 460;
  for (let i = 0; i < 60; i++) flight.update(1 / 30, { throttle: 0 });
  const labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  const snapshot = JSON.stringify(flight.state);
  deck.userData.update(flight.state, {}, { systems: systems.snapshot() });
  assert.equal(JSON.stringify(flight.state), snapshot);
  const painted = labels();
  assert.ok(painted.includes('LARET H4  /  A-LH04')); assert.ok(painted.includes('TORQUE')); assert.ok(painted.includes('ROTOR / ENG')); assert.ok(painted.some(l => l.startsWith('COLLECTIVE %')));
  assert.ok(painted.every(l => !/NaN|Infinity|undefined/.test(l)));
  calls.length = 0; deck.userData.update(flight.state, {}, { systems: systems.snapshot() });
  assert.equal(calls.length, 0, 'unchanged values repaint nothing');
  systems.fail('engine', 'test'); flight.state.flightTime += 1;
  deck.userData.update(flight.state, {}, { systems: systems.snapshot() }, true);
  assert.ok(labels().includes('ENG FAIL')); assert.ok(labels().includes('ENG OUT'));
  const resources = new Set(); deck.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of [o.material].flat().filter(Boolean)) { resources.add(m); if (m.map) resources.add(m.map); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++));
  disposeObject(deck); assert.equal(released, resources.size);
});
