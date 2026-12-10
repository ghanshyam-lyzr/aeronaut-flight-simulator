import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EXPOSURE, exposureFor, adapt, createAutoExposure } from '../src/exposure.js';

test('a daylight scene keeps its exposure; night is lifted, within limits; bright scenes step down', () => {
  assert.ok(Math.abs(exposureFor(EXPOSURE.reference) - 1) < 1e-9);
  assert.equal(exposureFor(EXPOSURE.reference / 1e4), EXPOSURE.max, 'deep night: as far as it goes');
  assert.ok(exposureFor(EXPOSURE.reference / 10) > 2 && exposureFor(EXPOSURE.reference / 10) < 10 ** EXPOSURE.strength + 1e-9, 'partly: night stays night');
  assert.ok(exposureFor(EXPOSURE.reference * 3) < 1, 'snow and cloud tops step down');
  assert.equal(exposureFor(1e6), EXPOSURE.min);
});

test('the eye eases towards the scene, faster into the light than into the dark', () => {
  assert.equal(adapt(0, -4, 0), 0, 'no time, no change');
  const toDark = adapt(0, -4, .5), toLight = adapt(-4, 0, .5);
  assert.ok(toDark < 0 && toDark > -4);
  assert.ok(Math.abs(toLight + 4) > Math.abs(toDark), 'glare is met faster than the dark');
  assert.ok(Math.abs(adapt(0, -4, 60) + 4) < 1e-6, 'given time it settles');
});

test('metering runs on the GPU: four steps down to one texel, then the eye; nothing is read back', () => {
  const calls = [];
  const renderer = { target: null, getRenderTarget: () => renderer.target, setRenderTarget: t => { renderer.target = t; calls.push(t); }, render: () => {}, readRenderTargetPixels: () => { throw new Error('no read-back in a frame'); } };
  const exposure = createAutoExposure(renderer);
  assert.equal(exposure.uniforms.autoExposure.value, 0, 'off until it has measured');
  exposure.measure(new THREE.Texture(), 1 / 60);
  assert.deepEqual(calls.map(t => t.width), [EXPOSURE.meter, 16, 4, 1, 1]);
  assert.equal(exposure.uniforms.autoExposure.value, 1);
  const first = exposure.uniforms.adaptedLuminance.value;
  exposure.measure(new THREE.Texture(), 1 / 60);
  assert.notEqual(exposure.uniforms.adaptedLuminance.value, first, 'ping-pongs between two eyes');
  exposure.disable(); assert.equal(exposure.uniforms.autoExposure.value, 0);
});
