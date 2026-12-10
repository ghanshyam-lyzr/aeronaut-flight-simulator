import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BLOOM, bloomAmount, createBloom } from '../src/bloom.js';

const mockRenderer = () => {
  const r = { calls: [], autoClear: true, target: null,
    getDrawingBufferSize: v => v.set(320, 180), getRenderTarget: () => r.target,
    setRenderTarget: t => { r.target = t; }, render: (scene) => r.calls.push([scene.isScene && scene.children.length === 1 && scene.children[0].material?.isShaderMaterial ? 'pass' : 'scene', r.target]) };
  return r;
};

test('only light above the threshold blooms, easing in over the knee', () => {
  const t = 2;
  assert.equal(bloomAmount(t - BLOOM.knee - .1, { threshold: t }), 0);
  assert.ok(bloomAmount(t, { threshold: t }) > 0 && bloomAmount(t, { threshold: t }) < BLOOM.knee, 'soft at the threshold');
  assert.ok(Math.abs(bloomAmount(t + 5, { threshold: t }) - 5) < 1e-9, 'linear well above it');
  assert.ok(BLOOM.threshold.night < 1 && BLOOM.threshold.day > 3, 'lights glow at night; by day only what is far brighter than paint');
});

test('the scene draws into the HDR view, the chain runs down and up, and the screen gets the tone-mapped result', () => {
  const renderer = mockRenderer(), bloom = createBloom(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  bloom.setQuality('high');
  bloom.render(scene, camera);
  const [first, ...passes] = renderer.calls;
  assert.equal(first[0], 'scene'); assert.ok(first[1]?.mainView, 'into the HDR target, marked as the main view');
  assert.equal(passes.length, 5 + 1 + (BLOOM.levels - 1) * 2 + 1, 'the eye\'s meter (4) and adaptation (1), prefilter, downs, ups, composite');
  assert.equal(passes.at(-1)[1], null, 'the composite goes to the screen');
  assert.equal(renderer.target, null); assert.equal(renderer.autoClear, true, 'leaves the renderer as it found it');
  assert.equal(first[1].width, 320); assert.equal(first[1].samples, BLOOM.samples.high);
});

test('Performance draws straight to the screen; the threshold follows the daylight', () => {
  const renderer = mockRenderer(), bloom = createBloom(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  bloom.setQuality('low');
  bloom.render(scene, camera);
  assert.deepEqual(renderer.calls, [['scene', null]]);
  assert.equal(bloom.enabled, false);
  bloom.setDaylight(0); assert.equal(bloom.threshold, BLOOM.threshold.night);
  bloom.setDaylight(1); assert.equal(bloom.threshold, BLOOM.threshold.day);
  bloom.setDaylight(.5); assert.ok(bloom.threshold > BLOOM.threshold.night && bloom.threshold < BLOOM.threshold.day);
});
