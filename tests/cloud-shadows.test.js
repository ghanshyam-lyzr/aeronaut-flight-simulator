import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudShadowPuffs, CLOUD_SHADOW } from '../src/world.js';
import { WORLD } from '../src/regions.js';

const toPixel = v => (v - WORLD.minX) / WORLD.size * CLOUD_SHADOW.resolution;

test('a cloud shadow is drawn around the cloud it belongs to', () => {
  for (const [x, z, size, index] of [[0, 0, 4000, 0], [-30000, 22000, 5600, 51], [64000, -61000, 6800, 109]]) {
    const puffs = cloudShadowPuffs(x, z, size, index), cx = toPixel(x), cy = toPixel(z), reach = size * .5 / WORLD.size * CLOUD_SHADOW.resolution;
    assert.equal(puffs.length, 7);
    for (const [px, py, r, a] of puffs) {
      assert.ok(Math.hypot(px - cx, py - cy) + r <= reach, `puff of cloud ${index} stays within its footprint`);
      assert.ok(r > 0 && a > 0 && a < 1);
    }
  }
});

test('cloud shadows are the same every time and differ between clouds', () => {
  assert.deepEqual(cloudShadowPuffs(1200, -800, 4200, 7), cloudShadowPuffs(1200, -800, 4200, 7));
  assert.notDeepEqual(cloudShadowPuffs(1200, -800, 4200, 7), cloudShadowPuffs(1200, -800, 4200, 8));
});

test('cloud shadows are lighter in diffuse overcast light than under clear skies', () => {
  const { clear, golden, overcast } = CLOUD_SHADOW.strength;
  assert.ok(overcast < golden && golden <= clear && clear < 1);
});
