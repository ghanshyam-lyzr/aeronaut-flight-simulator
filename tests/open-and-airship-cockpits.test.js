import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Quaternion } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { openReadout, openControlPose, OPEN_TRAVEL } from '../src/open-cockpit.js';
import { airshipReadout, airshipControlPose, AIRSHIP_TRAVEL, createAirshipCockpit } from '../src/airship-cockpit.js';
import { aircraftType } from '../src/fleet.js';
import { FlightController } from '../src/flight.js';
import { Systems } from '../src/systems.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };

test('open-frame readout: gauges from the state, the gyro rotor from airspeed, warnings from the systems', () => {
  const state = { airspeed: 20, speed: 21, position: { y: 300 }, verticalSpeed: 1, heading: Math.PI / 2, spool: 0.5, throttle: 0.6, autopilot: true, flightTime: 65 };
  const u = openReadout(state, { systems: { fuel: 0.1, failures: { engine: false } } }, aircraftType('ultralight')), g = openReadout(state, {}, aircraftType('gyro'));
  assert.equal(u.airspeedKt, 39); assert.equal(u.altitudeFt, 985); assert.equal(u.verticalFpm, 200); assert.equal(u.headingDeg, 90); assert.equal(u.rpm, 3840); assert.equal(u.rotorPct, 0);
  assert.equal(u.fuel, 10); assert.deepEqual(u.messages, [['LOW FUEL', 'amber']]); assert.equal(u.assist, true); assert.equal(u.minutes, 1);
  assert.ok(g.rotorPct > 60 && g.rotorPct <= 110, 'the gyro rotor turns up with airspeed'); assert.ok(openReadout({ speed: 2 }, {}, aircraftType('gyro')).rotorPct < 30);
  assert.equal(openReadout({ spool: 1 }, { systems: { fuel: 1, failures: { engine: true } } }).rpm, 1300, 'a failed engine winds down');
  const pose = openControlPose(openReadout({ throttle: 0.5 }), { pitch: 1, roll: -1, yaw: 1 });
  assert.ok(Math.abs(pose.stickPitch - OPEN_TRAVEL.stick) < 1e-9 && Math.abs(pose.stickRoll - OPEN_TRAVEL.stick) < 1e-9); assert.ok(Math.abs(pose.throttle + OPEN_TRAVEL.throttle / 2) < 1e-9); assert.ok(pose.rightPedal > 0);
  for (const invalid of [undefined, NaN, Infinity, '5']) {
    const bad = openReadout({ airspeed: invalid, speed: invalid, position: { y: invalid }, heading: invalid, verticalSpeed: invalid, spool: invalid, throttle: invalid }, {});
    for (const key of ['airspeedKt', 'altitudeFt', 'verticalFpm', 'headingDeg', 'rpm', 'rotorPct', 'throttle']) assert.ok(Number.isFinite(bad[key]), `${key} for ${invalid}`);
  }
});

test('airship readout: the bridge instruments, the ship\'s own pressure, ballast and gas readings, and the helm pose', () => {
  const state = { airspeed: 15, speed: 15, position: { y: 1500 }, verticalSpeed: -0.5, heading: Math.PI, spool: 0.5, throttle: 0.5, autopilot: true, headingHold: true, flightTime: 125 };
  const v = airshipReadout(state, { systems: { fuel: 0.5, failures: { engine: false } } });
  assert.equal(v.airspeedKt, 29); assert.equal(v.altitudeFt, 4920); assert.equal(v.verticalFpm, -100); assert.equal(v.headingDeg, 180); assert.equal(v.power, 50); assert.equal(v.rpm, 65);
  assert.ok(v.pressure > 1.5 && v.pressure < 2.5, `pressure ${v.pressure} sags with height`); assert.equal(v.ballast, 51); assert.ok(v.gasTemp > 14); assert.equal(v.hover, true); assert.equal(v.headingHold, true);
  assert.deepEqual(v.messages, []); assert.equal(v.minutes, 2); assert.equal(v.seconds, 5);
  const high = airshipReadout({ position: { y: 3000 }, speed: 10 }, { systems: { fuel: 0.1, failures: { engine: true }, restarting: false } });
  assert.deepEqual(high.messages.map(([m]) => m), ['ENGINE FAIL', 'LOW FUEL', 'PRESSURE HEIGHT']); assert.ok(high.pressure < v.pressure);
  const pose = airshipControlPose(airshipReadout({ throttle: 1 }), { yaw: 1, pitch: -1 });
  assert.ok(Math.abs(pose.helm + AIRSHIP_TRAVEL.helm) < 1e-9, 'right helm turns the wheel clockwise'); assert.ok(Math.abs(pose.elevator - AIRSHIP_TRAVEL.elevator) < 1e-9); assert.ok(Math.abs(pose.telegraph - (AIRSHIP_TRAVEL.telegraphIdle + AIRSHIP_TRAVEL.telegraph)) < 1e-9, 'full ahead swings the telegraphs forward');
});

test('the Velaro Z12 flies from the gondola bridge: mullions, a rudder wheel, an elevator wheel and two telegraphs that move, centred on the gondola', () => {
  const deck = createCockpit('airship'), box = new Box3();
  assert.equal(deck.name, 'Velaro Z12 — cockpit'); assert.ok(deck.userData.glass && deck.userData.lighting);
  assert.equal(named(deck, 'mullion').length, 5); assert.equal(named(deck, 'engine telegraph').length, 2); assert.ok(named(deck, 'rudder wheel')[0]); assert.ok(named(deck, 'elevator wheel')[0]);
  assert.ok(Math.abs(deck.userData.panel.position.x - 0.4) < 1e-9, 'the console sits on the gondola\'s centreline, right of the helmsman');
  const wheel = named(deck, 'rudder wheel')[0], elevator = named(deck, 'elevator wheel')[0], telegraphs = named(deck, 'engine telegraph');
  for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }, {}]) {
    deck.userData.update({ throttle: 1, rotorSpeed: 1, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion() }, inputs, {}); deck.updateMatrixWorld(true);
    deck.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${o.name} at z=${box.max.z.toFixed(2)}`); } });
  }
  deck.userData.update({ throttle: 0 }, { yaw: 1 }, {}); assert.ok(wheel.rotation.z < -1, 'full right helm'); assert.ok(telegraphs.every(l => Math.abs(l.rotation.x - AIRSHIP_TRAVEL.telegraphIdle) < 1e-9), 'telegraphs at stop');
  deck.userData.update({ throttle: 1 }, { pitch: 1 }, {}); assert.ok(elevator.rotation.x < -1, 'nose up turns the elevator wheel'); assert.ok(telegraphs.every(l => l.rotation.x > 0), 'full ahead');
  deck.userData.fit(390 / 844); assert.ok(deck.userData.panel.scale.x < 0.6); deck.userData.fit(16 / 9);
  disposeObject(deck);
});

test('the open decks and the bridge paint from a real flight with the real systems and dispose fully', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  const flight = new FlightController(() => 400, 'airship'), systems = new Systems(), deck = createAirshipCockpit();
  flight.state.position.y = 900;
  for (let i = 0; i < 30; i++) flight.update(1 / 30, { throttle: 0.5 });
  const snapshot = JSON.stringify(flight.state);
  deck.userData.update(flight.state, {}, { systems: systems.snapshot() });
  assert.equal(JSON.stringify(flight.state), snapshot);
  for (const value of ['AIRSPEED', 'ALTITUDE', 'RISE / FALL', 'COMPASS', 'ENVELOPE', 'ENGINES', 'ALPINE VALLEY CHART']) assert.ok(labels().includes(value), value);
  assert.ok(labels().every(l => !/NaN|Infinity|undefined/.test(l)));
  calls.length = 0; deck.userData.update(flight.state, {}, { systems: systems.snapshot() }); assert.equal(calls.length, 0, 'unchanged values repaint nothing');
  systems.fail('engine', 'test'); flight.state.flightTime += 1; deck.userData.update(flight.state, {}, { systems: systems.snapshot() }, true); assert.ok(labels().includes('ENGINE FAIL'));
  const resources = new Set(); deck.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of [o.material].flat().filter(Boolean)) { resources.add(m); if (m.map) resources.add(m.map); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++));
  disposeObject(deck); assert.equal(released, resources.size);
});
