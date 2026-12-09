import test from 'node:test';
import assert from 'node:assert/strict';
import { glowPixels, GLOW, GLOW_INTENSITY } from '../src/runway-glow.js';

const fov = 54 * Math.PI / 180;

test('runway light halos shrink with distance but stay a few pixels across far out', () => {
  const near = glowPixels(200, fov, 800), mid = glowPixels(1000, fov, 800), far = glowPixels(14000, fov, 800);
  assert.equal(near, GLOW.maxPixels);
  assert.ok(mid < near && mid > far);
  assert.equal(far, GLOW.minPixels);
});

test('halos scale with the view height, so high-DPI screens match', () => {
  assert.equal(glowPixels(1500, fov, 1600), glowPixels(1500, fov, 800) * 2);
});

test('lights glow most in the low light of golden hour and under overcast', () => {
  assert.ok(GLOW_INTENSITY.golden > GLOW_INTENSITY.clear && GLOW_INTENSITY.overcast > GLOW_INTENSITY.clear);
});

test('each runway end has green lights facing the approach and red ones facing back down the runway', async () => {
  const { runwayLightLayout } = await import('../src/runway-glow.js');
  const lights = runwayLightLayout({ edges: [], half: 1300, width: 45, length: 2600 });
  for (const end of [1, -1]) {
    const atEnd = lights.filter(l => l.position[2] === end * 1303);
    const green = atEnd.filter(l => l.color === 'threshold'), red = atEnd.filter(l => l.color === 'end');
    assert.ok(green.length >= 5 && green.length === red.length);
    assert.ok(green.every(l => l.facing[2] === end) && red.every(l => l.facing[2] === -end));
  }
});

test('approach lights reach out before each threshold, with a flash running in towards it', async () => {
  const { runwayLightLayout, APPROACH } = await import('../src/runway-glow.js');
  for (const [length, reach] of [[2600, APPROACH.long], [1100, APPROACH.short]]) {
    const half = length / 2, lights = runwayLightLayout({ edges: [], half, width: 30, length }, () => 5);
    for (const end of [1, -1]) {
      const bars = lights.filter(l => l.color === 'approach' && Math.sign(l.position[2]) === end);
      const out = Math.max(...bars.map(l => Math.abs(l.position[2])));
      assert.equal(out, half + 3 + reach);
      assert.ok(bars.every(l => l.position[1] === 6.2), 'bars stand on the ground given');
      const flashes = lights.filter(l => l.color === 'flash' && Math.sign(l.position[2]) === end).sort((a, b) => a.flash - b.flash);
      assert.ok(flashes.length > 3);
      for (let i = 1; i < flashes.length; i++) assert.ok(Math.abs(flashes[i].position[2]) < Math.abs(flashes[i - 1].position[2]), 'farthest flashes first');
    }
  }
});
