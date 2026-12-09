import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { createTrainerCockpit, trainerReadout, trainerControlPose, TRAINER_TRAVEL } from '../src/trainer-cockpit.js';
import { FlightController } from '../src/flight.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { let found = null; root.traverse(o => { if (o.name === name) found = found ?? o; }); return found; };

test('trainer readout converts the flight state to gauge values without changing it', () => {
  const state = { airspeed: 33, speed: 30, position: { y: 150 }, verticalSpeed: -1.6, heading: -Math.PI / 2, bank: 0.21, pitch: -0.05,
    spool: 0.5, throttle: 0.8, flaps: 2, pitchTrim: 0.25, brake: 0.4, flightTime: 125, distance: 3704, bodyRates: { pitch: 0, roll: 0, yaw: 3 * Math.PI / 180 },
    stalled: false, grounded: false, autopilot: true, headingHold: false, selectedHeading: 90 };
  const before = structuredClone(state), v = trainerReadout(state);
  assert.equal(v.airspeedKt, 64); assert.equal(v.altitudeFt, 490); assert.equal(v.verticalFpm, -310); assert.equal(v.headingDeg, 270);
  assert.equal(v.rpm, 1600, 'half spool reads 1,600 rpm'); assert.equal(v.throttle, 80); assert.equal(v.flapsDeg, 30); assert.equal(v.trim, 0.25);
  assert.equal(v.brake, true); assert.equal(v.minutes, 2); assert.equal(v.seconds, 5); assert.equal(v.nm, 2); assert.equal(v.selectedHeading, 90);
  assert.ok(Math.abs(v.turn - 1) < 0.03, 'a 3°/s yaw rate fills the standard-rate index'); assert.equal(v.assist, true);
  assert.deepEqual(state, before);
  assert.equal(trainerReadout({ heading: 2 * Math.PI - 0.001 }).headingDeg, 0, 'rounded north wraps to 0');
  assert.equal(trainerReadout({ airspeed: 400 }).airspeedKt, 160, 'the needle stops at the end of the dial');
  assert.equal(trainerReadout({ verticalSpeed: 40 }).verticalFpm, 2000);
  assert.equal(trainerReadout({ spool: 0.2, grounded: false }).lowRpm, true);
  assert.equal(trainerReadout({ spool: 0.2, grounded: true }).lowRpm, false);
  assert.equal(trainerReadout({ crashed: true, spool: 1 }).rpm, 0, 'a crashed engine reads zero');
});

test('nonfinite flight values fall back to zero rather than NaN needles', () => {
  for (const invalid of [undefined, null, NaN, Infinity, '50']) {
    const v = trainerReadout({ airspeed: invalid, speed: invalid, position: { y: invalid }, heading: invalid, bank: invalid, pitch: invalid,
      verticalSpeed: invalid, spool: invalid, throttle: invalid, flaps: invalid, pitchTrim: invalid, bodyRates: { yaw: invalid } });
    for (const key of ['airspeedKt', 'altitudeFt', 'verticalFpm', 'headingDeg', 'bank', 'pitch', 'turn', 'slip', 'rpm', 'throttle', 'flapsDeg', 'trim']) {
      assert.ok(Number.isFinite(v[key]), `${key} for ${invalid}`);
    }
    assert.equal(v.selectedHeading, null);
  }
});

test('controls move with the pilot: yoke turns and pulls, throttle slides, flap lever, pedals and trim wheel follow', () => {
  const deck = createTrainerCockpit('trainer');
  const wheel = named(deck, 'yoke wheel'), yoke = named(deck, 'yoke'), throttle = named(deck, 'throttle'), flapLever = named(deck, 'flap lever');
  const left = named(deck, 'left pedal'), right = named(deck, 'right pedal'), trimWheel = named(deck, 'trim wheel');
  deck.userData.update({ throttle: 1, flaps: 0, pitchTrim: 0 }, { pitch: 0, roll: 0, yaw: 0 });
  assert.equal(wheel.rotation.z + 0, 0); assert.equal(yoke.position.z + 0, 0); assert.equal(throttle.position.z + 0, 0, 'full power is the knob pushed in');
  assert.equal(flapLever.rotation.x + 0, 0); assert.equal(left.position.z + 0, 0); assert.equal(trimWheel.rotation.x + 0, 0);
  deck.userData.update({ throttle: 0, flaps: 2, pitchTrim: 0.5, brake: 1 }, { pitch: 1, roll: 1, yaw: 1 });
  assert.ok(wheel.rotation.z < -0.5, 'a right roll turns the yoke clockwise');
  assert.equal(yoke.position.z, TRAINER_TRAVEL.yokePull, 'pulling brings the yoke toward the pilot');
  assert.equal(throttle.position.z, TRAINER_TRAVEL.throttle, 'idle is the knob pulled out');
  assert.ok(Math.abs(flapLever.rotation.x - 2 * TRAINER_TRAVEL.flapStep) < 1e-9);
  assert.ok(right.position.z > 0 && left.position.z < 0, 'right rudder pushes the right pedal away');
  assert.ok(left.rotation.x > 0, 'the brakes tilt the pedals');
  assert.ok(trimWheel.rotation.x > 0);
  deck.userData.update({ throttle: 0.5, flaps: 1 }, { pitch: -1, roll: -1, yaw: -1 });
  assert.ok(wheel.rotation.z > 0.5); assert.equal(yoke.position.z, -TRAINER_TRAVEL.yokePull);
  assert.ok(Math.abs(throttle.position.z - TRAINER_TRAVEL.throttle / 2) < 1e-9);
  const pose = trainerControlPose(trainerReadout({ throttle: 0.25 }), {});
  assert.ok(Math.abs(pose.throttle - 0.75 * TRAINER_TRAVEL.throttle) < 1e-9); assert.equal(pose.yokeTurn + 0, 0);
  disposeObject(deck);
});

test('every part stays beyond the 1 m near plane at every control extreme, with the pilot row above the panel bottom', () => {
  const deck = createTrainerCockpit('trainer'), box = new Box3();
  for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }, {}]) {
    deck.userData.update({ throttle: 0, flaps: 2, pitchTrim: 1, brake: 1 }, inputs);
    deck.updateMatrixWorld(true);
    deck.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      assert.ok(box.max.z < -1, `${o.name || 'part'} reaches z=${box.max.z.toFixed(2)} with ${JSON.stringify(inputs)}`);
    });
  }
  // The six-pack is left of centre on the pilot's side and its top row sits below the glareshield, in view.
  const sixpack = deck.userData.screens.sixpack;
  assert.ok(sixpack.x < -0.5); assert.ok(sixpack.y + sixpack.height / 2 <= 0);
  disposeObject(deck);
});

test('trainer and bush dispatch to the modelled cabin; fit keeps the pilot row and narrows the panel on phones', () => {
  for (const [id, name] of [['trainer', 'Mira T2'], ['bush', 'Brenta B6']]) {
    const deck = createCockpit(id);
    assert.equal(deck.name, `${name} — cockpit`); assert.equal(typeof deck.userData.update, 'function'); assert.equal(typeof deck.userData.fit, 'function');
    const panel = deck.userData.panel;
    deck.userData.fit(16 / 9); assert.equal(panel.scale.x, 1);
    deck.userData.fit(390 / 844); assert.ok(panel.scale.x < 0.6 && panel.scale.x >= 0.5); assert.ok(panel.position.y > -0.2, 'the panel rises so the gauges stay in the narrow view');
    deck.userData.fit(1280 / 800); assert.equal(panel.scale.x, 1);
    disposeObject(deck);
  }
});

test('gauges follow a real flight and disposal releases everything the deck owns', () => {
  const flight = new FlightController(() => 0, 'trainer'), deck = createTrainerCockpit('trainer');
  flight.state.position.y = 800;
  for (let i = 0; i < 120; i++) flight.update(1 / 30, { pitch: 0.3, throttle: 1 });
  deck.userData.update(flight.state, { pitch: 0.3 });
  const v = trainerReadout(flight.state);
  assert.ok(v.airspeedKt > 40 && v.airspeedKt < 160); assert.ok(v.rpm > 1500, 'full power spools the engine up');
  assert.ok(Math.abs(named(deck, 'yoke').position.z - 0.3 * TRAINER_TRAVEL.yokePull) < 1e-9);
  const resources = new Set();
  deck.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of [o.material].flat().filter(Boolean)) { resources.add(m); if (m.map) resources.add(m.map); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++));
  disposeObject(deck); assert.equal(released, resources.size);
});
