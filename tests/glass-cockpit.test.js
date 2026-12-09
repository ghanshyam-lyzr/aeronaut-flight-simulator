import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { createGlassCockpit, glassReadout, glassControlPose, GLASS_TRAVEL, GLASS_DISPLAYS, GLASS_LAYOUTS } from '../src/glass-cockpit.js';
import { FlightController } from '../src/flight.js';
import { Autopilot } from '../src/autopilot.js';
import { Systems } from '../src/systems.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const zero = value => value + 0;

test('glass readout converts the flight state, autopilot and systems snapshots to display values without changing them', () => {
  const state = { airspeed: 56, speed: 54, position: { x: 0, y: 146, z: 0 }, verticalSpeed: -2.5, heading: Math.PI / 2, bank: 0.1, pitch: 0.05, spool: 0.43, throttle: 0.43,
    flaps: 2, gearDown: true, pitchTrim: 0.2, gForce: 1.04, flightTime: 65, windVelocity: { x: 0, z: 5 }, bodyRates: { yaw: 0 }, autopilot: false };
  const ap = { engaged: true, lateral: 'HDG', vertical: 'ALT', autothrottle: true, targets: { heading: Math.PI, altitude: 152.4, verticalSpeed: 0, speed: 60 },
    destination: { x: 3000, z: -4000, name: 'QAAF' }, runway: null, glideslopeArmed: false, lastEvent: 'engaged' };
  const sys = { fuel: 0.5, failures: { engine: false, flaps: false }, restarting: false, restartProgress: 0 };
  const before = JSON.stringify([state, ap, sys]), v = glassReadout(state, { autopilot: ap, systems: sys });
  assert.equal(v.airspeedKt, 109); assert.equal(v.groundKt, 105); assert.equal(v.altitudeFt, 479); assert.equal(v.verticalFpm, -500); assert.equal(v.heading, 90);
  assert.equal(v.n1, 56, 'N1 runs from 22% at idle to 100% at full spool'); assert.equal(v.fuel, 50); assert.equal(v.flapsDeg, 30); assert.equal(v.gearDown, true);
  assert.equal(v.ap.heading, 180); assert.equal(v.ap.altitude, 500); assert.equal(v.ap.speed, 117); assert.equal(v.ap.autothrottle, true);
  assert.equal(v.destination.name, 'QAAF'); assert.ok(Math.abs(v.destination.distanceNm - 2.7) < 0.05); assert.equal(v.destination.bearing, 37);
  assert.equal(v.windFrom, 0, 'wind blowing toward +z comes from the north'); assert.equal(v.windKt, 10);
  assert.deepEqual(v.messages, []); assert.equal(v.ils, null);
  assert.equal(JSON.stringify([state, ap, sys]), before);
});

test('ILS deviations, failures and warnings reach the displays as messages and needles', () => {
  const runway = { x: 0, z: 0, heading: 0, elevation: 400 };
  const state = { position: { x: 60, y: 400 + 160, z: 3000 }, speed: 50, airspeed: 50, verticalSpeed: -3, heading: 0, spool: 0.5, stalled: true, gearDown: false, windVelocity: { x: 0, z: 0 } };
  const v = glassReadout(state, { autopilot: { engaged: true, lateral: 'LOC', vertical: 'GS', targets: {}, runway, destination: null }, systems: { fuel: 0.1, failures: { engine: true, flaps: true }, restarting: true, restartProgress: 0.5 } });
  assert.ok(v.ils && v.ils.localizer > 0, 'right of the centreline deflects the localizer');
  assert.ok(Math.abs(v.ils.distanceNm - 3300 / 1852) < 0.01);
  assert.equal(v.engineOut, true); assert.equal(v.n1, Math.round(0.5 * 100 * 0.25), 'a failed engine winds down');
  const labels = v.messages.map(([m]) => m);
  assert.ok(labels.includes('STALL')); assert.ok(labels.includes('ENG RESTART 50%')); assert.ok(labels.includes('LOW FUEL')); assert.ok(labels.includes('FLAP FAIL')); assert.ok(labels.includes('GEAR NOT DOWN'));
  assert.equal(v.messages.find(([m]) => m === 'STALL')[1], 'red');
  for (const invalid of [undefined, NaN, Infinity, '5']) {
    const bad = glassReadout({ airspeed: invalid, speed: invalid, position: { x: invalid, y: invalid, z: invalid }, heading: invalid, bank: invalid, pitch: invalid, verticalSpeed: invalid, spool: invalid, windVelocity: { x: invalid, z: invalid } }, {});
    for (const key of ['airspeedKt', 'altitudeFt', 'verticalFpm', 'heading', 'bank', 'pitch', 'n1', 'windKt']) assert.ok(Number.isFinite(bad[key]), `${key} for ${invalid}`);
    assert.equal(bad.ap, null); assert.equal(bad.ils, null); assert.equal(bad.destination, null);
  }
});

test('controls move with the pilot: linked yokes, thrust levers, flap, gear and trim', () => {
  const deck = createGlassCockpit('jet');
  const wheels = named(deck, 'yoke wheel'), yokes = [named(deck, 'pilot yoke')[0], named(deck, 'copilot yoke')[0]];
  const levers = named(deck, 'thrust lever'), flap = named(deck, 'flap lever')[0], gear = named(deck, 'gear lever')[0], trims = named(deck, 'trim wheel');
  assert.equal(wheels.length, 2); assert.equal(levers.length, 2); assert.equal(trims.length, 2);
  deck.userData.update({ throttle: 1, flaps: 0, gearDown: false, pitchTrim: 0 }, { pitch: 0, roll: 0, yaw: 0 }, {});
  assert.equal(zero(wheels[0].rotation.z), 0); assert.equal(zero(yokes[0].rotation.x), 0);
  assert.ok(Math.abs(levers[0].rotation.x - (GLASS_TRAVEL.thrustIdle - GLASS_TRAVEL.thrust)) < 1e-9, 'full thrust is the levers swung forward');
  assert.equal(gear.rotation.x, -GLASS_TRAVEL.gear);
  deck.userData.update({ throttle: 0, flaps: 2, gearDown: true, pitchTrim: 0.5 }, { pitch: 1, roll: 1, yaw: 1 }, {});
  for (const wheel of wheels) assert.ok(wheel.rotation.z < -1, 'both yokes turn clockwise for a right roll');
  for (const yoke of yokes) assert.equal(yoke.rotation.x, GLASS_TRAVEL.yokePull, 'both columns come back for a pull');
  assert.ok(Math.abs(levers[1].rotation.x - GLASS_TRAVEL.thrustIdle) < 1e-9, 'idle is the levers back');
  assert.ok(Math.abs(flap.rotation.x - 2 * GLASS_TRAVEL.flapStep) < 1e-9); assert.equal(gear.rotation.x, GLASS_TRAVEL.gear); assert.ok(trims[0].rotation.x > 0);
  const pose = glassControlPose(glassReadout({ throttle: 0.5 }, {}), {});
  assert.ok(Math.abs(pose.thrust - (GLASS_TRAVEL.thrustIdle - GLASS_TRAVEL.thrust / 2)) < 1e-9); assert.equal(zero(pose.yokeTurn), 0);
  disposeObject(deck);
});

test('every part stays beyond the 1 m near plane at every control extreme; the displays sit in a row under the glareshield', () => {
  for (const id of ['jet', 'airliner']) {
  const deck = createGlassCockpit(id), box = new Box3();
  for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }, {}]) {
    deck.userData.update({ throttle: 0, flaps: 2, gearDown: true, pitchTrim: 1 }, inputs, {});
    deck.updateMatrixWorld(true);
    deck.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      assert.ok(box.max.z < -1, `${o.name || 'part'} reaches z=${box.max.z.toFixed(2)} with ${JSON.stringify(inputs)}`);
    });
  }
  assert.ok(deck.userData.eyePitch < 0, 'the resting head looks a little down at the displays');
  disposeObject(deck);
  }
  assert.deepEqual(GLASS_DISPLAYS.x.map(Math.sign), [-1, -1, 1, 1]);
  assert.ok(GLASS_DISPLAYS.y + GLASS_DISPLAYS.height / 2 < 0, 'the displays hang below the glareshield edge');
});

test('the 737 deck sits to the right of the captain\'s eye with five displays, a centre post and the pedestal on the centreline', () => {
  const deck = createCockpit('airliner'), L = GLASS_LAYOUTS.airliner;
  assert.equal(deck.name, 'Boeing 737-800 — cockpit');
  assert.equal(deck.userData.panel.position.x, L.centre, 'the panel is centred on the aircraft, 0.65 m right of the captain');
  assert.equal(named(deck, 'display bezel').length, 5); assert.equal(named(deck, 'centre post').length, 1);
  assert.ok(L.displays.x[0] + L.centre < 0 && L.displays.x[1] + L.centre >= 0, 'the captain\'s PFD is a little left of straight ahead and the ND dead ahead');
  assert.equal(named(deck, 'pilot yoke')[0].position.x + L.centre, 0, 'the captain\'s yoke is straight ahead of the eye');
  const vela = createCockpit('jet');
  assert.equal(named(vela, 'centre post').length, 0, 'the Vela keeps its one-piece windshield'); assert.equal(named(vela, 'display bezel').length, 4);
  disposeObject(deck); disposeObject(vela);
});

test('jet and unknown saved aircraft dispatch to the glass deck; fit narrows and raises the panel on phones', () => {
  for (const id of ['jet', 'unknown-saved-aircraft']) {
    const deck = createCockpit(id);
    assert.equal(deck.name, 'Vela J8 — cockpit'); assert.equal(typeof deck.userData.update, 'function');
    const panel = deck.userData.panel;
    deck.userData.fit(16 / 9); assert.equal(panel.scale.x, 1);
    deck.userData.fit(390 / 844); assert.ok(panel.scale.x < 0.5 && panel.scale.x >= 0.45); assert.ok(panel.position.y > -0.25);
    disposeObject(deck);
  }
});

test('displays paint from a real flight with the real autopilot and systems, cache unchanged values and dispose fully', t => {
  const original = globalThis.document, calls = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => gradient : (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const flight = new FlightController(() => 400, 'jet'), autopilot = new Autopilot(), systems = new Systems();
  flight.state.position.y = 1200;
  for (let i = 0; i < 60; i++) flight.update(1 / 30, { throttle: 1 });
  assert.ok(autopilot.engage(flight));
  autopilot.setDestination({ x: 8000, z: -9000, name: 'QAAF' });
  const deck = createGlassCockpit('jet'), labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  const extras = () => ({ autopilot: autopilot.snapshot(flight.state), systems: systems.snapshot(), director: autopilot.director });
  const snapshot = JSON.stringify(flight.state);
  deck.userData.update(flight.state, { pitch: 0 }, extras());
  assert.equal(JSON.stringify(flight.state), snapshot);
  const painted = labels();
  assert.ok(painted.includes('HDG SEL') && painted.includes('ALT HOLD') && painted.includes('AP'), 'the flight mode annunciator shows the engaged autopilot');
  assert.ok(painted.includes('QAAF'), 'the navigation display names the destination');
  assert.ok(painted.includes('NO MESSAGES')); assert.ok(painted.includes('MAP')); assert.ok(painted.some(l => /^\d+ KT$/.test(l)), 'the standby horizon reads airspeed');
  assert.ok(painted.every(l => !/NaN|Infinity|undefined/.test(l)));
  const versions = Object.fromEntries(Object.entries(deck.userData.screens).map(([name]) => [name, null]));
  calls.length = 0; deck.userData.update(flight.state, { pitch: 0 }, extras());
  assert.equal(calls.length, 0, 'unchanged values repaint nothing');
  systems.fail('engine', 'test'); flight.state.flightTime += 1;
  deck.userData.update(flight.state, { pitch: 0 }, extras(), true);
  assert.ok(labels().includes('ENG FAIL'), 'an engine failure reaches the alerts');
  assert.ok(labels().includes('MASTER WARN'));
  void versions;
  const resources = new Set(); deck.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of [o.material].flat().filter(Boolean)) { resources.add(m); if (m.map) resources.add(m.map); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++));
  disposeObject(deck); assert.equal(released, resources.size);
});
