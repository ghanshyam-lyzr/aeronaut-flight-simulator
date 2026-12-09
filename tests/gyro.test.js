import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { FlightController, propellerSound } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { createAircraft, createCockpit } from '../src/aircraft.js';
import { gyroRotorRpm } from '../src/gyro.js';
import { disposeObject } from '../src/helicopter.js';
import { groundHeight } from '../src/world.js';
import { runwayCoordinates, runwayPoint } from '../src/airfield.js';
import { airportById, runwayDirection, RUNWAY_NEEDS, suitability } from '../src/airports.js';
import { LandingMission, TOUCHDOWN_ZONE } from '../src/landing-mission.js';
import { airframeBounds } from './airframe-bounds.js';

const id = 'gyro', type = FLEET[id], f = type.flight;
const flying = () => new FlightController(groundHeight, id);
const run = (flight, seconds, controls = {}) => { for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, controls); };
const named = (root, name) => { const objects = []; root.traverse(o => { if (o.name === name) objects.push(o); }); return objects; };

test('Ardea is a unique fictional autogyro, with fixed gear, no flaps, a slow cruise and a busy piston voice', () => {
  assert.equal(type.name, 'Ardea G2'); assert.match(type.help, /fictional arcade tuning/);
  assert.equal(Object.values(FLEET).filter(t => t.registration === type.registration).length, 1);
  assert.equal(type.engine, 'piston'); assert.equal(type.fixedGear, true); assert.equal(type.noFlaps, true);
  assert.ok(f.stallSpeed < FLEET.ultralight.flight.stallSpeed, 'the free rotor flies slower than any wing');
  assert.ok(f.rotateSpeed < FLEET.ultralight.flight.rotateSpeed && f.cruiseSpeed > FLEET.ultralight.flight.cruiseSpeed);
  const sound = propellerSound(type.engine, 0.72, f.cruiseSpeed, type.propVoice), plain = propellerSound('piston', 0.72, f.cruiseSpeed);
  assert.ok(sound.tone > plain.tone && sound.toneGain < plain.toneGain);
  const flight = new FlightController(groundHeight, 'jet'); flight.setAircraft(id);
  flight.toggleGear(); flight.cycleFlaps(); assert.equal(flight.state.gearDown, true); assert.equal(flight.state.flaps, 0);
  run(flight, 30);
  assert.equal(flight.state.crashed, false); assert.equal(flight.state.stalled, false);
  assert.ok(Math.abs(flight.state.speed - f.cruiseSpeed) < 0.01); assert.ok(Math.abs(flight.state.position.y - 620) < 0.01);
  flight.reset(); assert.equal(flight.state.aircraft, id); assert.equal(flight.state.flightTime, 0);
});

for (const fieldId of ['alpine-field', 'verdance-meadow', 'brume-col']) {
  const airport = airportById(fieldId);
  for (const direction of [airport.runway, airport.reciprocal]) test(`Ardea: depart, climb, approach and stop at ${fieldId} ${direction}`, t => {
    const field = runwayDirection(airport, direction), flight = flying(), s = flight.state, point = runwayPoint(100, 0, field), input = new FlightInputs(0);
    assert.equal(suitability(airport, id).rating, 'recommended');
    flight.runwayStart(point.x, field.elevation + type.groundClearance, point.z, field.heading);
    let previous = 0, largest = 0;
    for (let frame = 1; frame < 30 * 60 && s.grounded; frame++) {
      input.set({ throttle: 1, pitch: s.speed > f.rotateSpeed - 3 ? 1 : 0 }, (frame - 1) / 60);
      input.advance(frame / 60, (dt, c) => { flight.update(dt, c); largest = Math.max(largest, s.speed - previous); previous = s.speed; });
    }
    assert.equal(s.grounded, false); assert.equal(s.crashed, false);
    assert.ok(s.distance > 50 && s.distance * 1.5 < RUNWAY_NEEDS[id].length, `takeoff ${s.distance}`);
    assert.ok(s.speed >= f.rotateSpeed && s.speed < f.rotateSpeed + 1);
    assert.ok(largest <= f.maxAcceleration * 0.025 + 1e-6);
    const takeoff = { distance: s.distance, speed: s.speed, seconds: s.flightTime };
    for (let i = 0; i < 10 * 120; i++) flight.update(1 / 120, { throttle: 1, pitch: s.pitch < 0.15 ? 1 : 0 });
    assert.equal(s.stalled, false); assert.equal(s.crashed, false); assert.ok(s.position.y > field.elevation + 40);

    const mission = new LandingMission(field), landingInput = new FlightInputs(0); mission.start(flight);
    assert.equal(s.flaps, 0); assert.equal(s.gearDown, true);
    const p = mission.profile;
    for (let frame = 1; frame < 90 * 60 && mission.active; frame++) {
      const height = s.position.y - field.elevation - p.clearance;
      const sink = height < 8 ? Math.min(1.8, p.maxSink * 0.65) : p.speed * p.slope;
      const desiredPitch = Math.asin((-sink + Math.max(0, 0.32 - s.spool) * 6) / Math.max(s.speed, 1));
      landingInput.set({ pitch: (desiredPitch - s.pitch) * 4, throttle: s.grounded ? -1 : 0 }, (frame - 1) / 60);
      landingInput.advance(frame / 60, (dt, c) => { if (!mission.active) return; flight.update(dt, c); mission.update(dt, s); });
    }
    assert.equal(mission.status, 'success', JSON.stringify(mission.snapshot()));
    assert.equal(s.crashed, false); assert.ok(s.speed < 3);
    assert.ok(mission.touchdown.along >= TOUCHDOWN_ZONE.start && mission.touchdown.along <= TOUCHDOWN_ZONE.end);
    assert.ok(mission.touchdown.sink > 0.3 && mission.touchdown.sink < f.maxTouchdownSink);
    assert.ok(mission.touchdown.speed < f.maxTouchdownSpeed);
    const rollout = runwayCoordinates(s.position, field).along - mission.touchdown.along;
    assert.ok(rollout > 30 && rollout * 1.5 < RUNWAY_NEEDS[id].length, `rollout ${rollout}`);
    t.diagnostic(JSON.stringify({ field: fieldId, direction, takeoff, touchdown: mission.touchdown, rollout, completionSeconds: s.flightTime }));
  });
}

test('Ardea slows into a real stall and recovers after the nose drops and power is restored', () => {
  const flight = flying(), s = flight.state;
  for (let i = 0; i < 30 * 120 && !s.stalled; i++) flight.update(1 / 120, { throttle: -1, pitch: 0.3 });
  assert.equal(s.stalled, true); assert.ok(s.speed < f.stallSpeed && s.speed > f.stallSpeed - 0.3);
  const height = s.position.y;
  for (let i = 0; i < 30 * 120 && s.stalled; i++) flight.update(1 / 120, { throttle: 1 });
  assert.equal(s.stalled, false); assert.equal(s.crashed, false); assert.ok(s.pitch < 0); assert.ok(height - s.position.y < 40);
});

test('Ardea brief taps stay small and consistent across render cadences', () => {
  const tap = (axis, sign, hz, duration) => {
    const flight = flying(), input = new FlightInputs(0);
    input.set({ [axis]: sign }, 0.013); input.set({}, 0.013 + duration);
    for (let time = 0; time < 1.6 - 1e-9;) { time = Math.min(1.6, time + 1 / hz); input.advance(time, (dt, c) => flight.update(dt, c)); }
    return flight.state;
  };
  for (const axis of ['pitch', 'roll', 'yaw', 'throttle']) for (const sign of [-1, 1]) for (const duration of [0.03, 0.1]) {
    const reference = tap(axis, sign, 120, duration), baseline = tap(axis, 0, 120, duration);
    const field = { pitch: 'pitch', roll: 'bank', yaw: 'heading', throttle: 'throttle' }[axis], difference = reference[field] - baseline[field];
    const delta = (axis === 'yaw' ? Math.atan2(Math.sin(difference), Math.cos(difference)) : difference) * sign;
    assert.ok(delta > 0 && delta < 0.04, `${axis}: ${delta}`);
    assert.equal(reference.crashed, false); assert.equal(reference.stalled, false);
    for (const hz of [10, 30, 60]) {
      const s = tap(axis, sign, hz, duration); assert.ok(s.quaternion.angleTo(reference.quaternion) < 1e-4);
      assert.ok(Math.abs(s.throttle - reference.throttle) < 1e-12);
    }
  }
});

test('gyro model has ground contact, a free rotor on a tilting head, pusher and rudder, protected details and bounded resources', () => {
  const a = createAircraft(id), s = { bank: 0, pitch: 0, heading: 0, flightTime: 1, speed: 12, spool: 0.72, grounded: true };
  assert.notEqual(a.materials.body.color.getHexString(), 'ffffff', 'body paint must parse as a Three.js colour');
  assert.ok(a.materials.dark.color.r < 0.1, 'seats and blades retain their dark material');
  const bounds = airframeBounds(a.group), size = bounds.getSize(new Vector3());
  assert.ok(size.x > 8.3 && size.x < 8.7, `rotor span ${size.x}`); assert.ok(size.z > 5 && size.z < 6, `length ${size.z}`);
  assert.ok(Math.abs(type.groundClearance + bounds.min.y - 0.925) < 1e-6);
  const prop = named(a.group, 'pusher propeller')[0], wheels = named(a.group, 'fixed wheel'), rotor = named(a.group, 'main rotor')[0];
  assert.ok(prop.position.z > 1); assert.equal(wheels.length, 3); assert.ok(rotor);
  for (const wheel of wheels) assert.ok(Math.abs(new Box3().setFromObject(wheel).min.y - bounds.min.y) < 1e-6);
  const before = prop.rotation.z, spin = rotor.rotation.y; a.update(0.1, 0.72, s);
  assert.notEqual(prop.rotation.z, before); assert.notEqual(rotor.rotation.y, spin); assert.notEqual(wheels[0].rotation.x, 0);
  // The rotor follows airflow, not power: it winds up slowly and turns faster with more airspeed.
  const ground = gyroRotorRpm({ grounded: true, speed: 0, throttle: 0 }), slow = gyroRotorRpm({ speed: 20 }), fast = gyroRotorRpm({ speed: 40 });
  assert.ok(ground < slow && slow < fast && fast <= 420); assert.equal(gyroRotorRpm({ crashed: true, speed: 40 }), 0);
  assert.ok(a.rotorRpm < ground + 30, 'the rotor does not jump to speed in one frame');
  s.grounded = false;
  for (let i = 0; i < 30; i++) { s.bank += 0.005; s.pitch += 0.003; s.heading += 0.004; a.update(1 / 60, 0.72, s); }
  assert.ok(a.surfaces.rotor[0] > 0.02, 'pitching up tilts the disc aft'); assert.ok(a.surfaces.rotor[1] > 0.005, 'rolling right tilts it right');
  assert.ok(a.surfaces.rudder.every(v => v > 0.02));
  assert.equal(a.gearPosition, 1); assert.deepEqual(a.surfaces.flaps, []);
  a.setCockpit(true); assert.equal(a.group.visible, false); a.setCockpit(false);
  const protectedColor = a.materials.dark.color.clone(), factoryColor = a.materials.body.color.clone(); a.paint.apply('alpine-rescue');
  assert.ok(!a.materials.body.color.equals(factoryColor));
  assert.ok(a.materials.dark.color.equals(protectedColor)); a.paint.restore(); assert.ok(a.materials.body.color.equals(factoryColor));
  const resources = new Set(); let meshes = 0, triangles = 0;
  a.group.traverse(o => { if (o.isMesh) { meshes++; triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; resources.add(o.geometry); resources.add(o.material); } });
  assert.ok(meshes < 45 && triangles < 16000, `${meshes} meshes, ${triangles} triangles`);
  const released = new Set(); resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});

test('Ardea cockpit fits desktop, laptop and phone gaps and releases its canvas textures', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]), set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createCockpit(id), { wide, compact } = deck.userData.panels;
  const labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => value);
  const s = { speed: 30, airspeed: 26, position: { y: 1000 }, verticalSpeed: -2, spool: 0.4, throttle: 0.9, autopilot: true };
  const before = structuredClone(s); deck.userData.update(s); assert.deepEqual(s, before);
  for (const value of ['Ardea G2', '51', '3281', '-394', '40', String(gyroRotorRpm(s)), 'Flight assist', 'Fixed gear · No flaps · Free rotor']) assert.ok(labels().includes(value), value);
  const version = wide.texture.version; calls.length = 0; deck.userData.update(s); assert.equal(calls.length, 0); assert.equal(wide.texture.version, version);
  for (const [width, height, top, layout, gap] of [
    [1600, 900, 70, 'wide', [330, 530, 1270, 735]], [1280, 800, 70, 'wide', [260, 440, 1010, 646]], [390, 844, 58, 'compact', [14, 358, 340, 458]],
  ]) {
    deck.userData.fit(width / (height - top)); deck.updateMatrixWorld(true);
    assert.deepEqual(Object.entries(deck.userData.panels).filter(([, p]) => p.group.visible).map(([name]) => name), [layout]);
    const box = new Box3().setFromObject(deck.userData.panels[layout].group), focal = (height - top) / 2 / Math.tan(67 * Math.PI / 360), depth = -box.max.z;
    const rect = [width / 2 + box.min.x / depth * focal, top + (height - top) / 2 - box.max.y / depth * focal,
      width / 2 + box.max.x / depth * focal, top + (height - top) / 2 - box.min.y / depth * focal];
    assert.ok(rect[0] >= gap[0] && rect[1] >= gap[1] && rect[2] <= gap[2] && rect[3] <= gap[3], `${width}: ${rect} outside ${gap}`);
    deck.traverse(o => { if (o.isMesh) { assert.equal(o.frustumCulled, false); assert.ok(new Box3().setFromObject(o).max.z < -1); } });
  }
  assert.ok(labels().includes('40')); assert.ok(compact.texture.version > 0);
  calls.length = 0; deck.userData.update({ crashed: true }); assert.ok(labels().includes('Crashed')); assert.ok(labels().includes('—'));
  const resources = new Set(); deck.traverse(o => { if (o.isMesh) { resources.add(o.geometry); resources.add(o.material); if (o.material.map) resources.add(o.material.map); } });
  const released = new Set(); resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); disposeObject(deck); assert.equal(released.size, resources.size);
});
