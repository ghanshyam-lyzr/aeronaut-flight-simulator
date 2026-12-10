import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { glassTemperature, frostTarget, FROST } from '../src/cockpit-glass.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };

test('the air at the glass: warm in the valley by day, freezing high up, at night and under cloud', () => {
  assert.ok(Math.abs(glassTemperature({ altitude: 0, wetness: 0, night: 0 }) - FROST.base) < 1e-9, 'sea level on a clear day is the base temperature');
  assert.ok(glassTemperature({ altitude: 620, wetness: 0, night: 0 }) > 10, 'the valley floor by day is mild');
  assert.ok(glassTemperature({ altitude: 3650, wetness: 0, night: 0 }) < 0, '12,000 ft on a clear day is below freezing');
  assert.ok(glassTemperature({ altitude: 1930, wetness: 1, night: 1 }) < -5, 'a mountain strip on an overcast night is well below freezing');
  assert.ok(glassTemperature({ altitude: 620, wetness: 1, night: 1 }) > glassTemperature({ altitude: 1930, wetness: 1, night: 1 }));
  assert.equal(frostTarget(10), 0); assert.equal(frostTarget(0), 0); assert.ok(frostTarget(-6) > 0.4 && frostTarget(-6) < 0.6); assert.equal(frostTarget(-30), 1);
});

test('every deck frosts its glass in the cold, snaps to the cold it starts in, and thaws as it descends', () => {
  const cold = { sky: { night: 1, sunUp: 0 }, wetness: 1, time: 0 }, warm = { sky: { night: 0, sunUp: 1 }, wetness: 0, time: 0 };
  for (const id of ['trainer', 'jet', 'helicopter', 'fighter', 'ultralight', 'airship']) {
    const deck = createCockpit(id), glass = deck.userData.glass, pane = named(deck, 'frost pane')[0];
    assert.ok(pane, `${id} has a frost pane`);
    const high = { position: { x: 0, y: 2200, z: 0 }, quaternion: new Quaternion(), flightTime: 0 };
    deck.userData.update(high, {}, cold);
    assert.ok(glass.frost > 0.6, `${id}: starting high on a cold night the glass is already frosted (${glass.frost.toFixed(2)})`);
    assert.ok(pane.material.opacity > 0.5 && pane.visible, `${id}: the frost shows`);
    const low = { position: { x: 0, y: 600, z: 0 }, quaternion: new Quaternion(), flightTime: 0 };
    for (let i = 0; i < 20; i++) { low.flightTime += 1; deck.userData.update(low, {}, { ...warm, time: low.flightTime }); }
    assert.ok(glass.frost < 0.5, `${id}: twenty warm seconds thaw it (${glass.frost.toFixed(2)})`);
    for (let i = 0; i < 200; i++) { low.flightTime += 1; deck.userData.update(low, {}, { ...warm, time: low.flightTime }); }
    assert.ok(glass.frost < 0.01 && !pane.visible, `${id}: in the warm valley it is gone`);
    disposeObject(deck);
  }
});

test('frost grows slowly in flight rather than appearing at once', () => {
  const deck = createCockpit('jet'), glass = deck.userData.glass;
  const state = { position: { x: 0, y: 600, z: 0 }, quaternion: new Quaternion(), flightTime: 0 };
  deck.userData.update(state, {}, { sky: { night: 0 }, wetness: 0, time: 0 }); assert.equal(glass.frost, 0);
  state.position.y = 4000; state.flightTime = 1; deck.userData.update(state, {}, { sky: { night: 0 }, wetness: 0, time: 1 });
  assert.ok(glass.frost > 0 && glass.frost < 0.1, 'a second at altitude is a trace');
  for (let i = 2; i < 120; i++) { state.flightTime = i; deck.userData.update(state, {}, { sky: { night: 0 }, wetness: 0, time: i }); }
  assert.ok(glass.frost > 0.3, 'two minutes at 13,000 ft and the edges have iced');
  disposeObject(deck);
});
