import test from 'node:test';
import assert from 'node:assert/strict';
import { BIRDS, tileFlocks, birdPose } from '../src/birds.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';

const tiles = [[5, 8], [7, 9], [8, 11], [10, 7], [13, 8], [2, 9]], flocks = tiles.flatMap(([i, j]) => tileFlocks(i, j));

test('every tile has its flocks of buzzards, gulls and starlings, the same every visit', () => {
  assert.deepEqual(tileFlocks(7, 9), tileFlocks(7, 9));
  for (const [i, j] of tiles) assert.ok(tileFlocks(i, j).length > 3, `tile ${i}, ${j}`);
  const kinds = new Set(flocks.map(f => f.kind));
  for (const kind of Object.keys(BIRDS.kinds)) assert.ok(kinds.has(kind), `no ${kind}s`);
});

test('gulls keep over water, buzzards and starlings over land, and none flies into the ground', () => {
  for (const f of flocks) {
    const h = groundHeight(f.x, f.z);
    if (f.kind === 'gull') assert.ok(h < WATER_LEVEL, 'a gull flock over land'); else assert.ok(h >= WATER_LEVEL, `a ${f.kind} flock over water`);
    for (const b of f.birds) for (let t = 0; t < 120; t += 7) {
      const p = birdPose(f, b, t);
      assert.ok(p.y > Math.max(groundHeight(p.x, p.z), WATER_LEVEL) + 2, `a ${f.kind} in the ground at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    }
  }
});

test('birds fly round their circles at their speed, banking into the turn', () => {
  for (const f of flocks.filter(f => f.kind !== 'starling').slice(0, 30)) for (const b of f.birds) {
    const a = birdPose(f, b, 50), c = birdPose(f, b, 50.1), moved = Math.hypot(c.x - a.x, c.z - a.z) / .1;
    assert.ok(Math.abs(moved - b.speed) < b.speed * .1, `${moved.toFixed(1)} m/s at ${b.speed.toFixed(1)}`);
    assert.ok(Math.sign(a.bank) === f.turn && Math.abs(a.bank) < 1.2);
  }
});
