import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { createVelaCockpit, velaReadout } from '../src/vela-cockpit.js';
import { FlightController } from '../src/flight.js';
import { disposeObject } from '../src/helicopter.js';

test('Vela readouts use actual airspeed, signed VSI, altitude and wrapped heading without changing flight state', () => {
  const state = { airspeed: 50, speed: 0, position: { y: 1000 }, verticalSpeed: -3, heading: -Math.PI / 2,
    bank: 0.3, pitch: -0.1, spool: 0.27, throttle: 0.9, gearDown: true, flaps: 2, autopilot: true, headingHold: true };
  const before = structuredClone(state), v = velaReadout(state);
  assert.equal(v.airspeed, 97, 'wind can register airspeed while wheel speed is zero');
  assert.equal(v.altitude, 3281); assert.equal(v.verticalSpeed, -590); assert.equal(v.heading, 270);
  assert.equal(v.spool, 27); assert.equal(v.throttle, 90, 'lever and lagging spool remain distinct');
  assert.equal(v.gear, 'Down'); assert.equal(v.flaps, 30); assert.equal(v.mode, 'Heading hold');
  assert.deepEqual(state, before);
  assert.equal(velaReadout({ heading: 2 * Math.PI - 0.001 }).heading, 0, 'rounded north wraps to 000');
  assert.equal(velaReadout({ heading: 5 * Math.PI }).heading, 180);
  assert.equal(velaReadout({ speed: 100 }).airspeed, 194, 'older states without airspeed remain supported');
});

test('unavailable or nonfinite data never appears as plausible flight numbers', () => {
  for (const invalid of [undefined, null, NaN, Infinity, -Infinity, '50']) {
    const v = velaReadout({ airspeed: invalid, speed: invalid, position: { y: invalid }, heading: invalid,
      bank: invalid, pitch: invalid, verticalSpeed: invalid, spool: invalid, throttle: invalid, flaps: invalid });
    for (const key of ['airspeed', 'altitude', 'heading', 'verticalSpeed', 'bank', 'pitch', 'spool', 'throttle', 'flaps']) assert.equal(v[key], null, `${key}: ${invalid}`);
  }
  assert.equal(velaReadout({ gearDown: undefined }).gear, '—');
  assert.equal(velaReadout({ spool: 2, throttle: -1 }).spool, 100);
  assert.equal(velaReadout({ spool: 2, throttle: -1 }).throttle, 0);
  assert.equal(velaReadout({ crashed: true, grounded: true, autopilot: true }).mode, 'Crashed');
  assert.equal(velaReadout({ grounded: true, autopilot: true }).mode, 'On ground');
  assert.equal(velaReadout({ autopilot: true }).mode, 'Flight assist');
});

test('Vela dispatch and fallback use the live deck, with fixed-size panels clear of page instruments and near plane', () => {
  for (const id of ['jet', 'unknown-saved-aircraft']) {
    const deck = createCockpit(id);
    assert.equal(deck.name, 'Vela J8 — cockpit'); assert.equal(typeof deck.userData.update, 'function');
    // Safe in Node, where canvas rendering is unavailable.
    deck.userData.update(new FlightController().state);
    const cases = [
      [1600, 900, 70, 'wide', [330, 530, 1270, 735]],
      [1280, 800, 70, 'wide', [260, 440, 1010, 646]],
      [390, 844, 58, 'compact', [14, 358, 340, 458]],
    ];
    for (const [width, height, top, name, gap] of cases) {
      deck.userData.fit(width / (height - top)); deck.updateMatrixWorld(true);
      assert.deepEqual(Object.entries(deck.userData.panels).filter(([, p]) => p.group.visible).map(([key]) => key), [name]);
      deck.traverse(o => { if (o.isMesh) { assert.equal(o.frustumCulled, false); assert.ok(new Box3().setFromObject(o).max.z < -1); } });
      const box = new Box3().setFromObject(deck.userData.panels[name].group), focal = (height - top) / 2 / Math.tan(67 * Math.PI / 360), depth = -box.max.z;
      const rect = [width / 2 + box.min.x / depth * focal, top + (height - top) / 2 - box.max.y / depth * focal,
        width / 2 + box.max.x / depth * focal, top + (height - top) / 2 - box.min.y / depth * focal];
      assert.ok(rect[0] >= gap[0] && rect[1] >= gap[1] && rect[2] <= gap[2] && rect[3] <= gap[3], `${width}: ${rect} outside ${gap}`);
    }
    disposeObject(deck);
  }
});

test('canvas shows live values, resets and configuration changes at a frozen clock; unchanged values avoid texture uploads', t => {
  const original = globalThis.document, calls = [];
  // Exercise the real draw/update path without adding a canvas dependency. Browser evidence checks actual rendering.
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createVelaCockpit(), { wide, compact } = deck.userData.panels, flight = new FlightController(() => 78, 'jet');
  const labels = () => calls.filter(([name]) => name === 'fillText').map(([, value]) => value);
  const snapshot = JSON.stringify(flight.state);
  deck.userData.update(flight.state);
  assert.ok(labels().includes('Vela J8  /  A-VJ08')); assert.ok(labels().includes('194')); assert.ok(labels().includes('2034'));
  assert.ok(labels().includes('One shared simulated spool')); assert.ok(labels().includes('Gear selected: Up'));
  assert.equal(JSON.stringify(flight.state), snapshot);
  const uploaded = wide.texture.version; calls.length = 0;
  deck.userData.update(flight.state); assert.equal(wide.texture.version, uploaded); assert.equal(calls.length, 0);
  Object.assign(flight.state, { throttle: 0.9, spool: 0.2, autopilot: true, gearDown: true, flaps: 2, verticalSpeed: 4 });
  deck.userData.update(flight.state);
  assert.ok(wide.texture.version > uploaded); assert.ok(labels().includes('Flight assist')); assert.ok(labels().includes('90%'));
  assert.ok(labels().includes('20')); assert.ok(labels().includes('+790')); assert.ok(labels().includes('Flaps selected: 30°'));
  calls.length = 0; deck.userData.fit(390 / 786);
  assert.ok(labels().includes('Vela J8'), 'fit populates the compact texture in the same paused render frame');
  assert.ok(compact.texture.version > 1); assert.ok(labels().includes('Spool · L/R shared')); assert.ok(labels().includes('20%'));
  assert.ok(labels().includes('Gear sel. Down')); assert.ok(labels().includes('Flaps sel. 30°'));
  calls.length = 0; flight.reset(); deck.userData.update(flight.state);
  assert.ok(labels().includes('72%')); assert.ok(labels().includes('Manual')); assert.ok(labels().includes('Gear sel. Up'));
  calls.length = 0; deck.userData.fit(1600 / 830); deck.userData.update(flight.state);
  assert.ok(labels().includes('Airspeed / kt')); assert.ok(labels().includes('Heading 000°'));
  calls.length = 0; deck.userData.update({ speed: Infinity, bank: NaN, pitch: NaN, spool: NaN, crashed: true });
  assert.ok(labels().includes('Crashed')); assert.ok(labels().includes('Attitude unavailable'));
  assert.ok(labels().every(label => !/NaN|Infinity|LOWI|GPS|6,800/.test(label)));
  const resources = new Set(); deck.traverse(o => { if (o.isMesh) { resources.add(o.geometry); resources.add(o.material); if (o.material.map) resources.add(o.material.map); } });
  let disposed = 0; resources.forEach(r => r.addEventListener('dispose', () => disposed++));
  disposeObject(deck); assert.equal(disposed, resources.size);
});

test('hidden Vela panels defer painting and refresh the latest paused state on first reveal', t => {
  const original = globalThis.document, calls = [];
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); }, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const deck = createVelaCockpit(), { wide, compact } = deck.userData.panels;
  const state = new FlightController(() => 78, 'jet').state;
  deck.visible = false;
  deck.userData.update(state);
  const versions = [wide.texture.version, compact.texture.version];
  Object.assign(state, { throttle: .9, spool: .2, gearDown: true, flaps: 2 });
  deck.userData.update(state);
  deck.userData.fit(.5);
  assert.equal(calls.length, 0, 'hidden updates and layout changes do not paint');
  assert.deepEqual([wide.texture.version, compact.texture.version], versions);
  const snapshot = JSON.stringify(state);
  deck.visible = true;
  deck.userData.update(state);
  const labels = calls.filter(([name]) => name === 'fillText').map(([, value]) => value);
  assert.ok(labels.includes('90%') && labels.includes('20%'));
  assert.ok(labels.includes('Gear sel. Down') && labels.includes('Flaps sel. 30°'));
  assert.ok(compact.texture.version > versions[1]);
  assert.equal(JSON.stringify(state), snapshot);
  calls.length = 0;
  deck.userData.update(state);
  assert.equal(calls.length, 0, 'the revealed panel still caches unchanged values');
  disposeObject(deck);
});
