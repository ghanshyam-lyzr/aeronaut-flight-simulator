import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAIL_ROUTES, FREIGHT, freightPosition } from '../src/landmarks.js';
import { freightGeometries } from '../src/landmark-scenery.js';

const length = FREIGHT.loco + FREIGHT.wagon * FREIGHT.wagons;

test('each railway runs a freight train end to end, the whole train always on the line', () => {
  RAIL_ROUTES.forEach((route, t) => {
    const signs = new Set();
    let moved = 0, last = null;
    for (let time = 0; time < 7200; time += 13) {
      const { head, sign } = freightPosition(route, t, time);
      signs.add(sign);
      // The train's far end, head - sign * length, stays on the route.
      const tail = head - sign * length;
      assert.ok(head >= -1e-6 && head <= route.length + 1e-6 && tail >= -1e-6 && tail <= route.length + 1e-6, `${route.line.name} at ${time}`);
      if (last !== null) { moved = Math.max(moved, Math.abs(head - last)); assert.ok(Math.abs(head - last) < FREIGHT.speed * 13 * 1.6 + 1); }
      last = head;
    }
    assert.ok(signs.has(1) && signs.has(-1) && moved > 0, route.line.name);
  });
});

test('the freight stock stands on the rails, nose to +z, wagons the length the train is made up of', () => {
  const kinds = freightGeometries();
  for (const [kind, g] of Object.entries(kinds)) {
    g.computeBoundingBox();
    const s = g.boundingBox.getSize(new THREE.Vector3()), len = kind === 'loco' ? FREIGHT.loco : FREIGHT.wagon;
    assert.ok(Math.abs(g.boundingBox.min.y - .1) < .1, `${kind} on the rails`);
    assert.ok(s.z <= len + .01 && s.z > len * .8, `${kind}: ${s.z}`);
    assert.ok(s.x < 3.2, `${kind} within the loading gauge`);
  }
});
