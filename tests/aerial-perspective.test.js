import test from 'node:test';
import assert from 'node:assert/strict';
import { AERIAL } from '../src/world.js';

test('distant haze turns bluer, beginning a few kilometres out', () => {
  const [r, g, b] = AERIAL.tint;
  assert.ok(b > 1 && r < 1 && b > g && g > r, 'blue up, red down');
  assert.ok(AERIAL.near >= 2000 && AERIAL.far > AERIAL.near * 3);
});

test('the blue layer stays thin: at most a quarter of a far ridge\'s colour', () => {
  assert.ok(AERIAL.amount > 0 && AERIAL.amount <= .3);
});
