import test from 'node:test';
import assert from 'node:assert/strict';
import { parkAircraft, impostorCards, PARKED_DETAIL } from '../src/parked-aircraft.js';

test('parked aircraft are full models marked for near view; without a renderer there are no impostors', () => {
  const spots = [[0, .2, 0, 0], [30, .2, 0, Math.PI / 2], [60, .2, 0, Math.PI]];
  const meshes = parkAircraft('trainer', spots);
  assert.ok(meshes.length >= 1);
  for (const mesh of meshes) {
    assert.equal(mesh.userData.lod, 'near', 'the far cards come only with a renderer to draw them');
    assert.equal(mesh.count, spots.length);
    assert.equal(mesh.name, 'parked trainer');
  }
  assert.equal(impostorCards('trainer'), null);
  // Within PARKED_DETAIL of a field the models show; a 35 m airliner beyond it is under ~15 pixels.
  assert.ok(PARKED_DETAIL >= 2000 && PARKED_DETAIL <= 5000);
});
