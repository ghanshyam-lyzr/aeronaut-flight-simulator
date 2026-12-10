import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Quaternion } from 'three';
import { createCockpit, DIAL_DECK_TYPES, GLASS_DECK_TYPES, ROTORCRAFT_DECK_TYPES } from '../src/aircraft.js';
import { FLEET, aircraftType } from '../src/fleet.js';
import { TRAINER_STYLES, TWIN_ENGINE_TYPES } from '../src/trainer-cockpit.js';
import { glassLayout } from '../src/glass-cockpit.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const state = { throttle: 0.5, flaps: 2, gearDown: true, pitchTrim: 1, rotorSpeed: 1, spool: 0.5, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion(), flightTime: 1 };

test('every fleet type flies from a modelled deck named for it, clear of the near plane at every control extreme', () => {
  const covered = new Set([...DIAL_DECK_TYPES, ...GLASS_DECK_TYPES, ...ROTORCRAFT_DECK_TYPES, 'ultralight', 'gyro', 'interceptor', 'fighter', 'airship']);
  for (const id of Object.keys(FLEET)) assert.ok(covered.has(id), `${id} has a deck`);
  const box = new Box3();
  for (const id of [...DIAL_DECK_TYPES, ...GLASS_DECK_TYPES, ...ROTORCRAFT_DECK_TYPES]) {
    const deck = createCockpit(id), type = aircraftType(id);
    assert.equal(deck.name, `${type.name} — cockpit`); assert.ok(deck.userData.glass, `${id} has canopy glass`);
    for (const inputs of [{ pitch: 1, roll: 1, yaw: 1 }, { pitch: -1, roll: -1, yaw: -1 }]) {
      deck.userData.update(state, inputs, {}); deck.updateMatrixWorld(true);
      deck.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${id}: ${o.name} at z=${box.max.z.toFixed(2)}`); } });
    }
    deck.userData.fit(390 / 844); deck.userData.fit(16 / 9);
    disposeObject(deck);
  }
});

test('the dial deck follows each light type: cabin style, twin throttles, gear lever and flap lever', () => {
  for (const id of DIAL_DECK_TYPES) {
    const deck = createCockpit(id), type = aircraftType(id), style = TRAINER_STYLES[id] ?? (type.fixedGear ? 'highwing' : 'lowwing');
    assert.equal(named(deck, 'canopy hoop').length, style === 'bubble' ? 1 : 0, `${id} ${style}`);
    assert.equal(named(deck, 'door post').length, style === 'bubble' ? 0 : 2, `${id} posts`);
    assert.equal(named(deck, 'wing strut').length, style === 'highwing' ? 2 : 0, `${id} struts`);
    assert.equal(named(deck, 'throttle').length, TWIN_ENGINE_TYPES.includes(id) ? 2 : 1, `${id} throttles`);
    assert.equal(named(deck, 'gear lever')[0].visible, !type.fixedGear, `${id} gear lever`);
    assert.equal(named(deck, 'flap lever')[0].visible, !type.noFlaps, `${id} flap lever`);
    assert.equal(named(deck, 'wiper').length, style === 'bubble' ? 0 : 2, `${id} wipers`);
    const expected = style === 'bubble' ? 0.3 : -(type.cockpitOffset?.[0] ?? 0);
    assert.ok(Math.abs(deck.userData.panel.position.x - expected) < 1e-9, `${id} panel centred on the airframe`);
    disposeObject(deck);
  }
  const twin = createCockpit('twin'), gear = named(twin, 'gear lever')[0];
  twin.userData.update({ ...state, gearDown: false }, {}, {}); assert.ok(gear.rotation.x < 0, 'gear up swings the lever up');
  twin.userData.update({ ...state, gearDown: true }, {}, {}); assert.ok(gear.rotation.x > 0, 'gear down swings it down');
  disposeObject(twin);
});

test('the glass deck lays itself out from each type\'s eye point', () => {
  assert.equal(glassLayout('jet').centre, 0); assert.equal(glassLayout('airliner').centre, 0.65);
  assert.equal(glassLayout('commuter').centre, 0.4); assert.equal(glassLayout('commuter').displays.x.length, 4, 'a commuter gets the four-display deck');
  assert.equal(glassLayout('widebody').centre, 0.85); assert.equal(glassLayout('widebody').displays.x.length, 5, 'a widebody gets the five-display deck with a centre post');
  for (const id of GLASS_DECK_TYPES) {
    const deck = createCockpit(id), L = glassLayout(id);
    assert.ok(Math.abs(deck.userData.panel.position.x - L.centre) < 1e-9, `${id} centred`);
    assert.equal(named(deck, 'centre post').length, L.centrePost ? 1 : 0); assert.equal(named(deck, 'display bezel').length, L.displays.x.length);
    disposeObject(deck);
  }
});

test('two-seat rotorcraft centre the bubble deck on the airframe', () => {
  for (const id of ROTORCRAFT_DECK_TYPES) {
    const deck = createCockpit(id), expected = -(aircraftType(id).cockpitOffset?.[0] ?? 0);
    assert.ok(Math.abs(deck.userData.panel.position.x - expected) < 1e-9, `${id} console centred`);
    assert.equal(named(deck, 'cyclic').length, 1); assert.equal(named(deck, 'collective').length, 1);
    disposeObject(deck);
  }
});
