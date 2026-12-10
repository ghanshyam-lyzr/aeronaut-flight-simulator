import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Quaternion, Vector3, Euler } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { createFighterCockpit, fighterReadout, fighterControlPose, FIGHTER_TRAVEL, HUD_PX_PER_DEG, FIGHTER_HUD } from '../src/fighter-cockpit.js';
import { FlightController } from '../src/flight.js';
import { Systems } from '../src/systems.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { let found = null; root.traverse(o => { if (o.name === name) found = found ?? o; }); return found; };

test('fighter readout: Mach, flight-path marker and angle of attack from the velocity in the airframe frame', () => {
  const q = new Quaternion(), velocity = new Vector3(0, -Math.tan(3 * Math.PI / 180) * 200, -200);
  const state = { airspeed: 200, speed: 200, position: { x: 0, y: 1000, z: 0 }, velocity, quaternion: q, verticalSpeed: -10, heading: Math.PI / 2, gForce: 2.3, spool: 0.95, throttle: 0.95, afterburner: true, gearDown: false, flightTime: 61 };
  const v = fighterReadout(state, { systems: { fuel: 0.15, failures: { engine: false } } });
  assert.equal(v.airspeedKt, 389); assert.ok(Math.abs(v.mach - 0.6) < 0.02, `mach ${v.mach}`); assert.equal(v.altitudeFt, 3280);
  assert.ok(Math.abs(v.fpmY + 3) < 0.3, 'the flight path is three degrees below the nose'); assert.ok(Math.abs(v.aoa - 3) < 0.3, 'so the angle of attack is three degrees');
  assert.equal(v.heading, 90); assert.equal(v.gForce, 2.3); assert.equal(v.afterburner, true); assert.equal(v.nozzle, 90); assert.ok(v.fuelFlow > 6000, 'reheat burns');
  assert.deepEqual(v.messages, ['BINGO FUEL']); assert.equal(v.minutes, 1); assert.equal(v.seconds, 1);
  const still = fighterReadout({ speed: 0, position: { y: 400 } }, {});
  assert.equal(still.fpmX, 0); assert.equal(still.aoa, 0); assert.equal(still.mach, 0);
  const out = fighterReadout({ ...state, afterburner: true, stalled: true }, { systems: { fuel: 1, failures: { engine: true }, restarting: false } });
  assert.equal(out.afterburner, false, 'no reheat on a dead engine'); assert.deepEqual(out.messages, ['STALL', 'ENGINE FAIL']);
  for (const invalid of [undefined, NaN, Infinity, '5']) {
    const bad = fighterReadout({ airspeed: invalid, speed: invalid, position: { y: invalid }, heading: invalid, bank: invalid, pitch: invalid, verticalSpeed: invalid, spool: invalid, gForce: invalid }, {});
    for (const key of ['airspeedKt', 'mach', 'altitudeFt', 'verticalFpm', 'heading', 'bank', 'pitch', 'fpmX', 'aoa', 'gForce', 'rpm']) assert.ok(Number.isFinite(bad[key]), `${key} for ${invalid}`);
  }
});

test('one degree of HUD symbology subtends one degree at the eye', () => {
  const metresPerDegree = Math.abs(FIGHTER_HUD.z) * Math.tan(Math.PI / 180), pxPerMetre = FIGHTER_HUD.pixels[0] / FIGHTER_HUD.width;
  assert.ok(Math.abs(HUD_PX_PER_DEG - metresPerDegree * pxPerMetre) < 1e-9);
  assert.ok(FIGHTER_HUD.width / 2 / metresPerDegree > 10, 'the combiner spans more than twenty degrees across');
});

test('the stick tilts with the pilot, the throttle slides forward with power and lights reheat, the gear handle drops', () => {
  const deck = createFighterCockpit('fighter'), stick = named(deck, 'stick'), throttle = named(deck, 'throttle'), gear = named(deck, 'gear handle'), lamps = deck.userData.lamps;
  deck.userData.update({ throttle: 0, gearDown: false }, { pitch: 0, roll: 0, yaw: 0 }, {});
  assert.equal(stick.rotation.x + 0, 0); assert.ok(Math.abs(throttle.position.z + 1.2) < 1e-9, 'idle is the throttle aft'); assert.equal(gear.rotation.x + 0, 0); assert.equal(lamps.AB.emissiveIntensity, 0);
  deck.userData.update({ throttle: 1, afterburner: true, gearDown: true, spool: 1 }, { pitch: -1, roll: 1, yaw: 1 }, {});
  assert.ok(stick.rotation.x < -0.2, 'W pushes the stick forward'); assert.ok(stick.rotation.z < -0.2, 'D tilts it right');
  assert.ok(Math.abs(throttle.position.z + 1.2 + FIGHTER_TRAVEL.throttle) < 1e-9, 'full power is the throttle forward'); assert.equal(lamps.AB.emissiveIntensity, 1, 'reheat lights its lamp');
  assert.equal(gear.rotation.x, FIGHTER_TRAVEL.gear); assert.equal(lamps.GEAR.emissiveIntensity, 1);
  const pose = fighterControlPose(fighterReadout({ throttle: 0.5 }, {}), { pitch: 0.5 });
  assert.ok(Math.abs(pose.throttle + FIGHTER_TRAVEL.throttle / 2) < 1e-9); assert.ok(Math.abs(pose.stickPitch - FIGHTER_TRAVEL.stick / 2) < 1e-9);
  disposeObject(deck);
});

test('both fighters dispatch to the deck, clear the near plane at every control extreme and fit phones', () => {
  const box = new Box3();
  for (const [id, name] of [['fighter', 'Arolla F7'], ['interceptor', 'Taris F12']]) {
    const deck = createCockpit(id);
    assert.equal(deck.name, `${name} — cockpit`); assert.ok(deck.userData.glass); assert.ok(named(deck, 'hud combiner')); assert.ok(named(deck, 'canopy bow'));
    for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }, {}]) {
      deck.userData.update({ throttle: 1, gearDown: true, quaternion: new Quaternion(), position: { x: 0, y: 500, z: 0 } }, inputs, {}); deck.updateMatrixWorld(true);
      deck.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${id}: ${o.name} at z=${box.max.z.toFixed(2)}`); } });
    }
    deck.userData.fit(390 / 844); assert.ok(deck.userData.panel.scale.x < 0.7); deck.userData.fit(16 / 9); assert.equal(deck.userData.panel.scale.x, 1);
    disposeObject(deck);
  }
});

test('the HUD and displays paint from a real flight with the real systems, cache unchanged values and dispose fully', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const flight = new FlightController(() => 400, 'fighter'), systems = new Systems(), deck = createFighterCockpit('fighter');
  flight.state.position.y = 2000;
  for (let i = 0; i < 90; i++) flight.update(1 / 30, { throttle: 1 });
  const labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => String(value));
  const snapshot = JSON.stringify(flight.state);
  deck.userData.update(flight.state, {}, { systems: systems.snapshot(), autopilot: { destination: { x: 9000, z: -9000, name: 'QAAF' }, targets: {} } });
  assert.equal(JSON.stringify(flight.state), snapshot);
  const painted = labels();
  assert.ok(painted.some(l => l.startsWith('M 0.')), 'the HUD shows Mach'); assert.ok(painted.some(l => l.startsWith('G ')), 'and g'); assert.ok(painted.some(l => l.startsWith('α ')), 'and angle of attack');
  assert.ok(painted.some(l => l.startsWith('NAV  QAAF')), 'the mode line names the steerpoint'); assert.ok(painted.includes('HSD')); assert.ok(painted.includes('ENG'));
  assert.ok(painted.every(l => !/NaN|Infinity|undefined/.test(l)));
  calls.length = 0; deck.userData.update(flight.state, {}, { systems: systems.snapshot(), autopilot: { destination: { x: 9000, z: -9000, name: 'QAAF' }, targets: {} } });
  assert.equal(calls.length, 0, 'unchanged values repaint nothing');
  systems.fail('engine', 'test'); flight.state.flightTime += 1;
  deck.userData.update(flight.state, {}, { systems: systems.snapshot() }, true);
  assert.ok(labels().includes('ENGINE OUT')); assert.ok(labels().includes('ENGINE FAIL'));
  const resources = new Set(); deck.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of [o.material].flat().filter(Boolean)) { resources.add(m); if (m.map) resources.add(m.map); } });
  let released = 0; resources.forEach(r => r.addEventListener('dispose', () => released++));
  disposeObject(deck); assert.equal(released, resources.size);
});
