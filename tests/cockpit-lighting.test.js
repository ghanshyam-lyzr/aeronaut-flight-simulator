import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion } from 'three';
import { createCockpit } from '../src/aircraft.js';
import { screenBrightness, NIGHT_LIGHT } from '../src/cockpit-lighting.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const state = { throttle: 0.5, gearDown: true, rotorSpeed: 1, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion(), flightTime: 1 };

test('screens stay full by day and dim to a backlit glow at night', () => {
  assert.equal(screenBrightness(0), 1); assert.ok(Math.abs(screenBrightness(1) - (1 - NIGHT_LIGHT.screenDim)) < 1e-9); assert.ok(screenBrightness(0.5) > screenBrightness(1));
});

test('after dark every deck floods its panel, dims its instruments and lights its post lights; lamps, HUD and glass are left alone', t => {
  const original = globalThis.document;
  const gradient = { addColorStop() {} }, ctx = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => gradient : () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  for (const id of ['trainer', 'jet', 'helicopter', 'fighter']) {
    const deck = createCockpit(id), lighting = deck.userData.lighting;
    assert.ok(lighting, `${id} has night lighting`); assert.ok(named(deck, 'post light').length >= 2, `${id} has post lights`);
    deck.userData.update(state, {}, { sky: { night: 0, sunUp: 1 } });
    assert.ok(lighting.floods.length > 3 && lighting.screens.length > 0, `${id}: ${lighting.floods.length} flooded materials, ${lighting.screens.length} screens`);
    assert.ok(lighting.floods.every(f => f.material.emissive.getHex() === 0), `${id}: no flood by day`);
    assert.ok(lighting.screens.every(s => s.material.color.getHex() === 0xffffff), `${id}: screens full by day`);
    assert.equal(named(deck, 'post light')[0].material.emissiveIntensity, 0);
    deck.userData.update(state, {}, { sky: { night: 1, sunUp: 0 } });
    assert.ok(lighting.floods.every(f => f.material.emissive.r > 0.01 && f.material.emissive.r > f.material.emissive.b), `${id}: a warm flood at night`);
    assert.ok(lighting.screens.every(s => s.material.color.r < 0.7 && s.material.color.r > s.material.color.b), `${id}: screens dimmed and warmed`);
    assert.equal(named(deck, 'post light')[0].material.emissiveIntensity, 1, `${id}: post lights on`);
    const pane = named(deck, 'windscreen pane')[0]; assert.ok(!lighting.screens.some(s => s.material === pane.material), `${id}: the canopy pane is not dimmed`);
    if (id === 'fighter') {
      const hud = named(deck, 'hud screen')[0]; assert.equal(hud.material.color.getHex(), 0xffffff, 'the HUD symbology keeps its brightness');
      deck.userData.update({ ...state, afterburner: true }, {}, { sky: { night: 1 } });
      assert.equal(deck.userData.lamps.AB.emissiveIntensity, 1, 'annunciators keep their own light');
    }
    deck.userData.update(state, {}, undefined);
    assert.ok(lighting.floods.every(f => f.material.emissive.getHex() === 0), `${id}: no sky, no flood`);
    disposeObject(deck);
  }
});
