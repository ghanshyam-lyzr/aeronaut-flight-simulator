import test from 'node:test';
import assert from 'node:assert/strict';
import { hangarSize } from '../src/menu-hangar.js';

// The menu camera swings across the front quarter (desktop and portrait framings below),
// 0.32 r + 1.2 m above the aircraft: it must stay inside the arch and short of the door for every aircraft size.
test('the hangar holds the menu camera for small and large aircraft', () => {
  for (const r of [4, 6, 10, 18, 25, 32, 44]) {
    const s = hangarSize(r);
    // Desktop: 2.1 r, 0.22–0.62 rad off the nose. Portrait: 2.6 r, 0.13–0.37 rad.
    for (const [d, off] of [[2.1 * r, .62], [2.1 * r, .22], [2.6 * r, .37], [2.6 * r, .13]]) {
      const side = Math.abs(Math.sin(off)) * d, ahead = Math.cos(off) * d, up = r * .32 + 1.2 + r * .1;
      assert.ok(ahead < -s.door - 1, `r ${r}: camera ${ahead.toFixed(1)} m ahead stays inside the door at ${(-s.door).toFixed(1)}`);
      assert.ok(Math.hypot(side, up) < s.radius - .5, `r ${r}: camera ${side.toFixed(1)} m aside, ${up.toFixed(1)} m up stays under the ${s.radius.toFixed(1)} m arch`);
    }
    assert.ok(s.back > r, 'the back wall clears the tail');
    assert.ok(s.radius >= 13 && s.radius <= 64);
  }
});
