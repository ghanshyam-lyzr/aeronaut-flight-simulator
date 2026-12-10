import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TERRAIN_SHADOW, marchReach, sunVisibility, createTerrainShadows } from '../src/terrain-shadows.js';

// A single rounded ridge 1,000 m high along z at x = 0, flat ground either side.
const ridge = (x) => 1000 * Math.exp(-((x / 900) ** 2));
const heightAt = (x, z) => ridge(x);

test('the march looks far enough for a low sun, in steps no longer than a height-map texel or two', () => {
  assert.ok(marchReach() > 18000, `${marchReach()} m`);
  assert.ok(TERRAIN_SHADOW.longest <= 300);
});

test('the ground behind a ridge from a low sun is in shadow; in front of it, and under a high sun, it is lit', () => {
  const low = new THREE.Vector3(-1, Math.tan(THREE.MathUtils.degToRad(10)), 0).normalize();   // the sun low in the west (-x)
  assert.equal(sunVisibility(heightAt, 2000, 0, low), 0, 'east of the ridge, 2 km away: the ridge hides a 10° sun');
  assert.ok(sunVisibility(heightAt, -2000, 0, low) > .99, 'west of the ridge, facing the sun');
  assert.ok(sunVisibility(heightAt, 9000, 0, low) > .5, 'far beyond the shadow\'s end (1000 m / tan 10° ≈ 5.7 km)');
  const high = new THREE.Vector3(-1, 3, 0).normalize();
  assert.ok(sunVisibility(heightAt, 2000, 0, high) > .99, 'a high sun clears the ridge');
});

test('the shadow\'s edge is soft, not a step', () => {
  const sun = new THREE.Vector3(-1, Math.tan(THREE.MathUtils.degToRad(10)), 0).normalize();
  const samples = [4500, 5200, 5800, 6400, 7200].map(x => sunVisibility(heightAt, x, 0, sun));
  for (let i = 1; i < samples.length; i++) assert.ok(samples[i] >= samples[i - 1] - 1e-9, 'brightens away from the ridge');
  assert.ok(samples.some(v => v > .05 && v < .95), `a penumbra: ${samples.map(v => v.toFixed(2))}`);
  assert.equal(sunVisibility(heightAt, 0, 0, new THREE.Vector3(0, -1, 0)), 0, 'no sun below the horizon');
});

test('the materials see no shadow until there is ground to march, or when switched off', () => {
  const calls = [];
  const renderer = { getRenderTarget: () => null, setRenderTarget: t => calls.push(t), render: () => calls.push('render'), autoClear: false };
  const shadows = createTerrainShadows(renderer, { resolution: 8 });
  const sun = new THREE.Vector3(0, 1, 0);
  assert.equal(shadows.update(sun, null, null), false); assert.equal(shadows.active, false);
  const ground = new THREE.DataTexture(new Float32Array(4), 2, 2), bounds = { minX: -100, minZ: -100, size: 200 };
  assert.equal(shadows.update(sun, ground, bounds), true); assert.equal(shadows.active, true);
  assert.ok(calls.includes('render'));
  assert.equal(shadows.update(sun, ground, bounds), false, 'the same sun: nothing to redo');
  assert.equal(shadows.update(new THREE.Vector3(.2, 1, 0).normalize(), ground, bounds), true, 'the sun moved');
  shadows.setEnabled(false); assert.equal(shadows.active, false);
  assert.equal(shadows.update(sun, ground, bounds), false);
});
