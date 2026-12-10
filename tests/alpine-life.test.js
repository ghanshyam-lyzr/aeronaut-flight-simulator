import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFE, paragliders, paragliderPose, balloons, balloonPose, skiers, skierPose } from '../src/alpine-life.js';
import { groundHeight } from '../src/terrain.js';
import { drawnHeight } from '../src/rivers.js';

test('paragliders circle out over the valley from each launch site, well clear of the ground', () => {
  const wings = paragliders();
  assert.equal(wings.length, LIFE.paragliding.reduce((s, p) => s + p.wings, 0));
  assert.deepEqual(wings, paragliders());
  for (const w of wings) for (let t = 0; t < 600; t += 37) {
    const p = paragliderPose(w, t);
    assert.ok(p.y - groundHeight(p.x, p.z) > 60, `${w.site} at ${t}: ${(p.y - groundHeight(p.x, p.z)).toFixed(0)} m up`);
    // Circling at a paraglider's pace.
    const q = paragliderPose(w, t + 1), v = Math.hypot(q.x - p.x, q.z - p.z);
    assert.ok(v > 6 && v < 16, `${v}`);
  }
});

test('a dozen hot-air balloons drift down Val Verdance together, high over its floor', () => {
  const list = balloons();
  assert.equal(list.length, LIFE.balloons.count);
  for (const time of [0, 900, 3600]) {
    const poses = list.map(b => balloonPose(b, time));
    for (const p of poses) assert.ok(p.y - groundHeight(p.x, p.z) > 200, `${time}: ${p.y - groundHeight(p.x, p.z)}`);
    // Together: within a few kilometres of one another (except across the wrap at the track's end).
    const zs = poses.map(p => p.z).sort((a, b) => a - b), span = zs.at(-1) - zs[0];
    assert.ok(span < 3200 || span > 15000, `${span}`);
  }
  const a = balloonPose(list[0], 0), b = balloonPose(list[0], 100);
  assert.ok(b.z - a.z > 150 && b.z - a.z < 300, 'drifting south on the breeze');
});

test('skiers come down the pistes, on the snow', () => {
  const { pistes, list } = skiers(), cache = new Map();
  assert.equal(list.length, LIFE.skiers.count);
  for (const s of list.slice(0, 40)) for (let t = 0; t < 300; t += 23) {
    const p = skierPose(s, pistes, t, cache);
    assert.ok(Math.abs(p.y - .25 - drawnHeight(p.x, p.z, cache)) < 1e-6);
    // Never far off its piste's line.
    const path = pistes[s.piste].path;
    assert.ok(Math.min(...path.map(q => Math.hypot(q.x - p.x, q.z - p.z))) < 40);
  }
});
