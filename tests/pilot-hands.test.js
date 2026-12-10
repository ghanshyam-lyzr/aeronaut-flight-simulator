import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Quaternion, Vector3 } from 'three';
import { createCockpit, DIAL_DECK_TYPES, GLASS_DECK_TYPES, ROTORCRAFT_DECK_TYPES } from '../src/aircraft.js';
import { ARM } from '../src/pilot-hands.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const state = { throttle: 0.5, gearDown: true, rotorSpeed: 1, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion(), flightTime: 1 };
const worldPos = (root, o) => { root.updateWorldMatrix(true, true); return root.worldToLocal(new Vector3().setFromMatrixPosition(o.matrixWorld)); };

test('every deck seats a pilot whose hands ride the controls and whose forearms reach them from below the view', () => {
  const ids = [...DIAL_DECK_TYPES, ...GLASS_DECK_TYPES, ...ROTORCRAFT_DECK_TYPES, 'fighter', 'interceptor', 'ultralight', 'gyro', 'airship'];
  const box = new Box3();
  for (const id of ids) {
    const deck = createCockpit(id), pilot = deck.userData.pilot;
    assert.ok(pilot && pilot.hands.length === 2, `${id} has two hands`); assert.equal(named(deck, 'pilot forearm').length, 2);
    deck.userData.update(state, { pitch: 0, roll: 0, yaw: 0 }, {}); const rest = pilot.hands.map(h => worldPos(deck, h));
    deck.userData.update(state, { pitch: 1, roll: 1, yaw: 1 }, {}); const moved = pilot.hands.map(h => worldPos(deck, h));
    assert.ok(rest.some((p, i) => p.distanceTo(moved[i]) > 0.01), `${id}: a hand moves with the controls`);
    for (const a of pilot.arms) {
      assert.ok(a.elbow.z >= ARM.elbowBehind - 1e-9 && a.elbow.z < -1, `${id}: the elbow sits just past the near plane`);
      const hand = worldPos(deck, a.hand), mid = worldPos(deck, a.mesh);
      assert.ok(mid.distanceTo(a.elbow.clone().add(hand).multiplyScalar(0.5)) < 0.02, `${id}: the forearm spans elbow to hand`);
      assert.ok(Math.abs(a.mesh.scale.y - a.elbow.distanceTo(hand)) < 0.02, `${id}: the forearm is as long as the reach`);
    }
    deck.updateMatrixWorld(true);
    deck.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); assert.ok(box.max.z < -1, `${id}: ${o.name} at z=${box.max.z.toFixed(2)}`); } });
    deck.userData.update(state, {}, { hands: false }); assert.ok(pilot.hands.every(h => !h.visible) && pilot.arms.every(a => !a.mesh.visible), `${id}: hands hide on request`);
    deck.userData.update(state, {}, { hands: true }); assert.ok(pilot.hands.every(h => h.visible));
    disposeObject(deck);
  }
});
