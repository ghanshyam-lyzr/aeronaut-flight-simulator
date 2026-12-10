import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3, Box3 } from 'three';
import { createCockpit, DIAL_DECK_TYPES, GLASS_DECK_TYPES, ROTORCRAFT_DECK_TYPES } from '../src/aircraft.js';
import { nearestPoint } from '../src/cockpit-exterior.js';
import { CABIN, ROCKER_LABELS, pruneNearEye } from '../src/cabin-interior.js';
import { TRAINER_STYLES } from '../src/trainer-cockpit.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const state = { throttle: 0.5, flaps: 0, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion(), flightTime: 0 };

test('every dial deck gets a cabin beside it: doors, windows, bench and seats for the cabin types, a tub for the bubbles, all clear of the near plane', () => {
  for (const id of DIAL_DECK_TYPES) {
    const deck = createCockpit(id), cabin = deck.userData.cabin, exterior = deck.userData.exterior;
    assert.ok(cabin?.group, `${id} has a cabin`); assert.ok(cabin.group.parent === exterior.group, `${id}: the cabin rides in the exterior group beside the deck`);
    deck.userData.update(state, {}, {});
    assert.ok(nearestPoint(cabin.group) > CABIN.minEye - 0.05, `${id}: the cabin keeps clear of the eye (${nearestPoint(cabin.group).toFixed(2)} m)`);
    const style = TRAINER_STYLES[id] ?? 'lowwing';
    if (style === 'bubble') { assert.equal(named(cabin.group, 'sidewall').length, 2); assert.ok(named(cabin.group, 'rollover hoop').length === 1, `${id}: a hoop behind the seat`); assert.equal(named(cabin.group, 'door skin').length, 0); }
    else {
      assert.equal(named(cabin.group, 'door skin').length, 2, `${id}: two doors`); assert.equal(named(cabin.group, 'side window').length, 2); assert.equal(named(cabin.group, 'armrest').length, 2);
      assert.equal(named(cabin.group, 'rear bench').length, 1); assert.equal(named(cabin.group, 'right seat back').length, 1); assert.equal(named(cabin.group, 'headliner').length, 1); assert.equal(named(cabin.group, 'floor').length, 1);
      const right = named(cabin.group, 'right seat cushion')[0]; assert.ok(right.position.x > 1, 'the right seat sits against the far door');
      const floor = named(cabin.group, 'floor')[0]; assert.ok(floor.position.y < -1.3, 'the floor is below the pedals');
    }
    disposeObject(deck); disposeObject(exterior.group);
  }
});

test('the panel carries placards under the switches, the registration and the limits, and screws, all ahead of the eye', () => {
  const deck = createCockpit('trainer'), panel = named(deck, 'panel')[0];
  assert.equal(named(panel, 'switch labels').length, 1); assert.equal(named(panel, 'registration placard').length, 1); assert.equal(named(panel, 'limits placard').length, 1); assert.equal(named(panel, 'warning placard').length, 1);
  assert.equal(named(panel, 'screw').length, 8); assert.equal(ROCKER_LABELS.length, 6, 'one label per rocker');
  deck.updateMatrixWorld(true); const box = new Box3();
  for (const o of [...named(panel, 'switch labels'), ...named(panel, 'screw')]) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${o.name} at z=${box.max.z.toFixed(2)}`); }
  const labels = named(panel, 'switch labels')[0], rocker = named(panel, 'rocker switch')[0];
  assert.ok(labels.position.y < rocker.position.y, 'the labels sit under the rockers');
  disposeObject(deck);
});

test('the airliners get a flight deck around the seats: sidewalls with sliding windows, the tiller, breakers, both seats, the jump seat and the door', () => {
  for (const id of GLASS_DECK_TYPES) {
    const deck = createCockpit(id), cabin = deck.userData.cabin;
    assert.ok(cabin?.group && cabin.group.parent === deck.userData.exterior.group, `${id}: the flight deck rides beside the deck`);
    deck.userData.update(state, {}, {});
    assert.ok(nearestPoint(cabin.group) > CABIN.minEye - 0.05, `${id}: clear of the eye (${nearestPoint(cabin.group).toFixed(2)} m)`);
    assert.equal(named(cabin.group, 'sidewall').length, 2); assert.equal(named(cabin.group, 'sliding window').length, 2); assert.equal(named(cabin.group, 'breaker panel').length, 2);
    assert.equal(named(cabin.group, 'tiller').length, 1, `${id}: the tiller on the captain's side`); assert.equal(named(cabin.group, 'flight deck door').length, 1); assert.equal(named(cabin.group, 'jump seat').length, 1);
    assert.ok(named(cabin.group, 'seat cushion').length >= 1, `${id}: at least the seat cushions show (backs at the eye are pruned when the eye sits between the seats)`);
    assert.equal(named(cabin.group, 'floor').length, 1); assert.equal(named(cabin.group, 'headliner').length, 1);
    disposeObject(deck); disposeObject(deck.userData.exterior.group);
  }
});

test('the rotorcraft get doors with windows, both seats, the bench behind, the firewall with its extinguisher, floor and headliner', () => {
  for (const id of ROTORCRAFT_DECK_TYPES) {
    const deck = createCockpit(id), cabin = deck.userData.cabin;
    assert.ok(cabin?.group && cabin.group.parent === deck.userData.exterior.group, `${id}: the cabin rides beside the deck`);
    deck.userData.update({ ...state, rotorSpeed: 1 }, {}, {});
    assert.ok(nearestPoint(cabin.group) > CABIN.minEye - 0.05, `${id}: clear of the eye (${nearestPoint(cabin.group).toFixed(2)} m)`);
    assert.equal(named(cabin.group, 'door skin').length, 2); assert.equal(named(cabin.group, 'door window').length, 2); assert.equal(named(cabin.group, 'rear bench').length, 1);
    assert.equal(named(cabin.group, 'fire extinguisher').length, 1); assert.equal(named(cabin.group, 'rear bulkhead').length, 1); assert.equal(named(cabin.group, 'floor').length, 1); assert.equal(named(cabin.group, 'headliner').length, 1);
    assert.ok(named(cabin.group, 'seat cushion').length >= 1, `${id}: the seat cushions show`);
    disposeObject(deck); disposeObject(deck.userData.exterior.group);
  }
});

test('anything that would come within reach of the near plane is pruned from a cabin', () => {
  const deck = createCockpit('jet'), cabin = deck.userData.cabin;
  assert.ok(cabin.pruned > 0, 'the jet\'s eye sits between the seats, so the parts at the eye went');
  assert.equal(pruneNearEye(cabin.group), 0, 'and nothing else is left within reach');
  disposeObject(deck);
});
