import test from 'node:test';
import assert from 'node:assert/strict';
import { ALPENGLOW } from '../src/world.js';

test('the snow glows only in the golden-hour light, on the high summits', () => {
  assert.equal(ALPENGLOW.clear, 0); assert.equal(ALPENGLOW.overcast, 0); assert.equal(ALPENGLOW.golden, 1);
  assert.ok(ALPENGLOW.from >= 1400 && ALPENGLOW.full > ALPENGLOW.from);
  const [r, g, b] = ALPENGLOW.color;
  assert.ok(r > b && b > g, 'a pink, not orange, glow');
});
