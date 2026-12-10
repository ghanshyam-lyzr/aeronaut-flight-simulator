import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_ROUTES } from '../src/landmarks.js';

test('a train finds its place on the line by halving, exactly where the old scan put it', () => {
  for (const route of RAIL_ROUTES) {
    const { samples, length } = route;
    const scan = distance => {
      const t = Math.min(length, Math.max(0, distance)), i = Math.min(samples.length - 2, Math.max(0, samples.findIndex(p => p.d >= t) - 1)), a = samples[i], b = samples[i + 1];
      const f = (t - a.d) / (b.d - a.d || 1);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) };
    };
    for (let k = -20; k <= 4020; k++) {
      const distance = length * k / 4000 + (k % 7) * .37;
      assert.deepEqual(route.at(distance), scan(distance), `${route.line.name ?? 'line'} at ${distance}`);
    }
    for (const p of samples) assert.deepEqual(route.at(p.d), scan(p.d));
  }
});
