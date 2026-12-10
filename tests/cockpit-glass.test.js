import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Euler, Box3 } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { glarePoint, glareStrength, wiperAngle, WIPER } from '../src/cockpit-glass.js';
import { disposeObject } from '../src/helicopter.js';

const pane = { width: 3, height: 1.8, y: -0.34, z: -1.88, tilt: -0.22 };
const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };

test('the glare lands where the line to the sun crosses the pane, and only for a sun ahead of the pilot', () => {
  const ahead = glarePoint({ x: 0, y: 0.25, z: -1 }, pane);
  assert.ok(ahead && ahead.inside, 'a sun a little above straight ahead is on the glass');
  assert.ok(Math.abs(ahead.u) < 1e-9, 'straight ahead is the pane\'s centre line'); assert.ok(ahead.v > 0.3 && ahead.v < 0.8);
  const low = glarePoint({ x: 0, y: -0.3, z: -1 }, pane);
  assert.ok(!low || !low.inside, 'a sun below the glareshield is not on the glass');
  const right = glarePoint({ x: 0.5, y: 0.25, z: -1 }, pane);
  assert.ok(right.u > 0.5 && right.u <= 1, 'a sun to the right lands right of centre');
  assert.equal(glarePoint({ x: 0, y: 0.2, z: 1 }, pane), null, 'a sun behind the pilot never glares');
  assert.equal(glarePoint({ x: 0, y: 0.2, z: 0 }, pane), null);
  const far = glarePoint({ x: 3, y: 0.25, z: -1 }, pane);
  assert.ok(far && !far.inside, 'a sun past the posts is outside the pane');
});

test('glare strength follows the sun, fades at the frame edges and dies in rain and at night', () => {
  const inside = { u: 0, v: 0.5, inside: true }, edge = { u: 1.1, v: 0.5, inside: false };
  assert.equal(glareStrength(inside, { sunUp: 1, night: 0 }), 1);
  assert.equal(glareStrength(inside, { sunUp: 1, night: 0 }, 1), 0, 'overcast rain kills the glare');
  assert.equal(glareStrength(inside, { sunUp: 1, night: 1 }), 0);
  assert.ok(glareStrength(edge, { sunUp: 1, night: 0 }) < 0.2, 'past the posts the glare has faded');
  assert.ok(glareStrength({ u: 0.95, v: 0.5 }, { sunUp: 1, night: 0 }) < glareStrength({ u: 0.5, v: 0.5 }, { sunUp: 1, night: 0 }));
  assert.equal(glareStrength(null, { sunUp: 1 }), 0); assert.equal(glareStrength(inside, null), 0);
});

test('wipers sweep in rain and park when it stops', () => {
  assert.ok(Math.abs(wiperAngle(0, 1)) < 1e-9, 'a sweep starts from the park position');
  assert.ok(Math.abs(wiperAngle(0.5 / WIPER.hz, 1) - WIPER.sweep) < 1e-9, 'half a cycle later the arm is at full sweep');
  let angle = WIPER.sweep; for (let i = 0; i < 120; i++) angle = wiperAngle(i / 60, 0, angle, 1 / 60);
  assert.ok(angle < 0.02, 'two seconds dry and the arm is parked');
});

test('every modelled deck has a windscreen, a glare and wipers that react to the sky through the cockpit hook', () => {
  const sunAhead = { x: 0, y: 0.3, z: -1 };
  for (const id of ['trainer', 'jet', 'airliner', 'helicopter']) {
    const deck = createCockpit(id), glass = deck.userData.glass;
    assert.ok(glass, `${id} has canopy glass`); assert.equal(named(deck, 'windscreen pane').length, 1); assert.ok(named(deck, 'wiper').length >= 1, `${id} has a wiper`);
    const state = { quaternion: new Quaternion(), position: { x: 0, y: 500, z: 0 }, flightTime: 1, rotorSpeed: 1, throttle: 0.5 };
    deck.userData.update(state, {}, undefined);
    assert.equal(glass.glare.visible, false, 'no sky, no glare');
    deck.userData.update(state, {}, { sky: { sun: sunAhead, sunUp: 1, night: 0 }, wetness: 0, time: 0 });
    assert.ok(glass.strength > 0.5 && glass.glare.visible, `${id}: the sun ahead glares on the glass`);
    // Turn the aircraft around: the same world sun is now behind the pilot.
    state.quaternion.setFromEuler(new Euler(0, Math.PI, 0));
    deck.userData.update(state, {}, { sky: { sun: sunAhead, sunUp: 1, night: 0 }, wetness: 0, time: 0 });
    assert.equal(glass.glare.visible, false, `${id}: a sun behind does not glare`);
    deck.userData.update(state, {}, { sky: { sun: sunAhead, sunUp: 1, night: 0 }, wetness: 1, time: 0.5 / WIPER.hz });
    assert.ok(glass.wipers.every(w => Math.abs(w.pivot.rotation.z - w.rest - WIPER.sweep) < 1e-9), `${id}: wipers sweep in rain`);
    deck.updateMatrixWorld(true); const box = new Box3();
    deck.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${id} ${o.name} clears the near plane`); } });
    disposeObject(deck);
  }
});
