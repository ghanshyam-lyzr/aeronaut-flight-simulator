import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildBirds, BIRD_RANGE, SMALLEST_DRAWN } from '../src/world.js';
import { BIRDS, tileFlocks, birdPose } from '../src/birds.js';
import { WORLD } from '../src/regions.js';

test('birds draw only those big enough to see, and every one that is', () => {
  // A starling flock, watched from near it and from beyond where a starling shrinks under half a pixel.
  const ti = Math.floor(WORLD.tiles / 2), tj = Math.floor(WORLD.tiles / 2);
  let flock = null;
  for (let d = 0; !flock && d < 6; d++) for (let j = tj - d; !flock && j <= tj + d; j++) for (let i = ti - d; !flock && i <= ti + d; i++) flock = tileFlocks(i, j).find(f => f.kind === 'starling');
  assert.ok(flock, 'a starling flock near the middle of the world');
  const starlingSeen = BIRDS.kinds.starling.span / SMALLEST_DRAWN;
  assert.ok(starlingSeen > 1000 && starlingSeen < BIRD_RANGE, `starlings shown to ${starlingSeen.toFixed(0)} m`);
  for (const away of [400, starlingSeen + 300]) {
    const birds = buildBirds(new THREE.Scene()), eye = new THREE.Vector3(flock.x + away, flock.y, flock.z), time = 50;
    for (let f = 0; f < 12; f++) birds.update(time, eye);
    // What the old rule (every bird within BIRD_RANGE) posed, keeping those under `seen` of the eye.
    const ex = Math.floor((eye.x - WORLD.minX) / WORLD.tileSize), ez = Math.floor((eye.z - WORLD.minZ) / WORLD.tileSize), expected = [];
    let near = 0;
    for (let j = ez - 1; j <= ez + 1; j++) for (let i = ex - 1; i <= ex + 1; i++) for (const f of tileFlocks(i, j)) {
      if (Math.hypot(f.x - eye.x, f.z - eye.z) > BIRD_RANGE + f.radius) continue;
      for (const b of f.birds) {
        const p = birdPose(f, b, time), d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
        if (f === flock || (f.x === flock.x && f.z === flock.z)) near += d <= starlingSeen;
        if (d <= BIRDS.kinds[f.kind].span / SMALLEST_DRAWN) expected.push([p.x, p.y, p.z].map(v => Math.fround(v).toFixed(2)).join());
      }
    }
    const drawn = [], m = birds.mesh.instanceMatrix.array;
    for (let k = 0; k < birds.mesh.count; k++) drawn.push([m[k * 16 + 12], m[k * 16 + 13], m[k * 16 + 14]].map(v => v.toFixed(2)).join());
    assert.deepEqual(drawn.sort(), expected.sort(), `${away.toFixed(0)} m away`);
    assert.equal(near > 0, away < starlingSeen, `the flock is drawn from ${away.toFixed(0)} m only when near`);
    // Only the drawn birds are sent to the GPU.
    assert.deepEqual(birds.mesh.instanceMatrix.updateRanges, drawn.length ? [{ start: 0, count: drawn.length * 16 }] : []);
  }
});
