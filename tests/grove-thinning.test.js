import test from 'node:test';
import assert from 'node:assert/strict';
import { thinning, groveTrees, orchardTrees, GROVE_RANGE } from '../src/world.js';

test('groves and orchards thin out smoothly towards the edge of their range', () => {
  const range = GROVE_RANGE.high;
  assert.equal(thinning(0, range), 1);
  assert.equal(thinning(range * .4, range), 1);
  assert.ok(Math.abs(thinning(range, range) - .3) < 1e-9);
  let last = 1;
  for (let d = 0; d <= range; d += 100) { const t = thinning(d, range); assert.ok(t <= last + 1e-12 && t >= .3 - 1e-9); last = t; }
});

test('a thinned stand keeps trees spread over its whole cell', () => {
  for (const trees of [groveTrees(22, 30), orchardTrees(21, 32)]) {
    assert.ok(trees.length > 200);
    // The first third of a stand (what a far stand draws) covers the cell's extent as the whole does.
    const span = list => { const xs = list.map(t => t[0]), zs = list.map(t => t[2]); return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]; };
    const [wx, wz] = span(trees), [fx, fz] = span(trees.slice(0, Math.floor(trees.length / 3)));
    assert.ok(fx > wx * .8 && fz > wz * .8, `first third spans ${fx.toFixed(0)} x ${fz.toFixed(0)} of ${wx.toFixed(0)} x ${wz.toFixed(0)}`);
  }
  assert.deepEqual(groveTrees(22, 30), groveTrees(22, 30));
});
