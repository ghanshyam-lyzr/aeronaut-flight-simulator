import test from 'node:test';
import assert from 'node:assert/strict';
import { broadleaf, outerTrees } from '../src/world.js';

const share = (y, n = 4000) => {
  let b = 0;
  for (let i = 0; i < n; i++) if (broadleaf(-30000 + (i % 63) * 977.3, y, -30000 + Math.floor(i / 63) * 911.7)) b++;
  return b / n;
};

test('broadleaf woods fill the low ground and give way to conifers up the slopes', () => {
  const low = share(200), mid = share(800), high = share(1200);
  assert.ok(low > .35 && low < .78, `low ${low.toFixed(2)}`);
  assert.ok(mid < low && mid > .05, `mid ${mid.toFixed(2)}`);
  assert.equal(high, 0);
});

test('the pick is fixed by the tree\'s own position', () => {
  assert.equal(broadleaf(1234.5, 300, -876.25), broadleaf(1234.5, 300, -876.25));
  // Trees beyond the Divide are a mix, not one kind.
  let b = 0, n = 0;
  for (const [i, j] of [[13, 8], [2, 9], [6, 14], [0, 0]]) for (const [x, y, z] of outerTrees(i, j)) { n++; if (broadleaf(x, y + 2, z)) b++; }
  assert.ok(b / n > .2 && b / n < .7, `${b} of ${n}`);
});
