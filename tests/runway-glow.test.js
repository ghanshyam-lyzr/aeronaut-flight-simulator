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
