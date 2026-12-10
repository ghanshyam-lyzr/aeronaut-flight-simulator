import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TERRAIN_OCCLUSION, occlusionReach, skyOpenness, skyLightFor, createTerrainOcclusion } from '../src/terrain-occlusion.js';

// A valley 600 m deep between two rounded ridges 3 km apart, running along z.
const valley = (x) => 600 * (1 - Math.exp(-((x / 1300) ** 2)));
const heightAt = (x) => valley(x);

test('the look-out rings reach across a valley', () => {
  assert.ok(occlusionReach() > 5000, `${occlusionReach()} m`);
});

test('an open plain sees the whole sky; a valley floor sees less; a crest more than the floor', () => {
  assert.ok(Math.abs(skyOpenness(() => 0, 0, 0) - 1) < 1e-9);
  const floor = skyOpenness(heightAt, 0, 0), flank = skyOpenness(heightAt, 1300, 0), crest = skyOpenness(heightAt, 6000, 0);
  assert.ok(floor < .9, `floor ${floor}`);
  assert.ok(floor < flank && flank < crest, `${floor} < ${flank} < ${crest}`);
  assert.ok(crest > .95);
});

test('the sky light kept falls with the hidden sky, never below its floor', () => {
  assert.equal(skyLightFor(1), 1);
  assert.equal(skyLightFor(0), TERRAIN_OCCLUSION.floor);
  assert.ok(skyLightFor(.5) > TERRAIN_OCCLUSION.floor && skyLightFor(.5) < .5);
  assert.equal(skyLightFor(-1), TERRAIN_OCCLUSION.floor);
});

test('worked out once when the ground arrives; off on Performance', () => {
  const calls = [];
  const renderer = { autoClear: false, getRenderTarget: () => null, setRenderTarget: t => calls.push(t), render: () => calls.push('render') };
  const occlusion = createTerrainOcclusion(renderer, { resolution: 8 });
  assert.equal(occlusion.update(null, null), false); assert.equal(occlusion.active, false);
  const ground = new THREE.DataTexture(new Float32Array(4), 2, 2), bounds = { minX: -100, minZ: -100, size: 200 };
  assert.equal(occlusion.update(ground, bounds), true); assert.equal(occlusion.active, true);
  assert.equal(occlusion.update(ground, bounds), false, 'once is enough: the terrain does not move');
  assert.equal(calls.filter(c => c === 'render').length, 1);
  occlusion.setEnabled(false); assert.equal(occlusion.active, false);
  occlusion.setEnabled(true); occlusion.update(ground, bounds); assert.equal(occlusion.active, true, 'back on without drawing again');
});
