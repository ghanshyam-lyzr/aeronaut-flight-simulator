import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LINES, STEAMERS, lineRoute, steamerPose, paddleSteamerGeometry, ferryGeometry, wakeGeometry } from '../src/steamers.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';

test('every line runs over open water, at least 4 m deep, from pier to pier', () => {
  for (const line of LINES) {
    const route = lineRoute(line);
    assert.equal(route.piers.length, line.legs.length + 1, line.name);
    for (let d = 0; d <= route.length; d += 20) {
      const q = route.points;
      let i = 1;
      while (i < route.along.length - 1 && route.along[i] < d) i++;
      const a = q[i - 1], b = q[i], t = (d - route.along[i - 1]) / (route.along[i] - route.along[i - 1] || 1), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      assert.ok(groundHeight(x, z) < WATER_LEVEL - 4, `${line.name} at ${d.toFixed(0)} m: ${groundHeight(x, z).toFixed(1)}`);
    }
  }
});

test('the vessels keep their timetables: under way at service speed, standing at the piers, spread along the line', () => {
  for (const line of LINES) {
    const route = lineRoute(line);
    let moving = 0, standing = 0, top = 0;
    for (let t = 0; t < 4000; t += 5) {
      const p = steamerPose(line, route, 0, t), q = steamerPose(line, route, 0, t + 1), v = Math.hypot(q.x - p.x, q.z - p.z);
      top = Math.max(top, v);
      if (p.speed === 0) standing++; else moving++;
      assert.ok(v <= line.speed * 1.02, `${line.name}: ${v} m/s`);
    }
    assert.ok(moving > standing && standing > 0, line.name);
    assert.ok(top > line.speed * .95, line.name);
    if (line.boats > 1) {
      // They meet and pass mid-line, but are well apart on average.
      let apart = 0, n = 0;
      for (let t = 0; t < 6000; t += 50) { const a = steamerPose(line, route, 0, t), b = steamerPose(line, route, 1, t); apart += Math.hypot(a.x - b.x, a.z - b.z); n++; }
      assert.ok(apart / n > route.length * .25, `${line.name}: ${(apart / n).toFixed(0)} m apart on average`);
    }
  }
  assert.ok(STEAMERS.dwell > 0);
});

test('the steamers float with their bows forward, the ferries bigger; wakes fade astern', () => {
  const size = g => { g.computeBoundingBox(); return g.boundingBox; };
  const paddle = size(paddleSteamerGeometry()), ferry = size(ferryGeometry());
  for (const b of [paddle, ferry]) { assert.ok(b.min.y < 0 && b.min.y > -4, 'a draught below the waterline'); assert.ok(b.max.z - b.min.z > b.max.x - b.min.x); }
  assert.ok(ferry.max.z - ferry.min.z > paddle.max.z - paddle.min.z);
  const w = wakeGeometry(), c = w.attributes.color, p = w.attributes.position;
  let near = 0, far = 0;
  for (let i = 0; i < c.count; i++) (p.getZ(i) > -.2 ? (near = Math.max(near, c.getW(i))) : p.getZ(i) < -.9 && (far = Math.max(far, c.getW(i))));
  assert.ok(near > .5 && far < .1);
  void THREE;
});
