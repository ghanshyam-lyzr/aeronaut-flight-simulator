import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLOUD_VOLUME, VOLUME_SHAPE, VOLUME_LIGHT, NOISE_SIZE, cloudBox, synthesiseCloudNoise, createVolumetricClouds } from '../src/volumetric-clouds.js';

const sprite = (x, y, z, size, index, kind = 'cumulus') => {
  const cloud = new THREE.Sprite(new THREE.SpriteMaterial());
  cloud.position.set(x, y, z); cloud.scale.set(size, size * .4, 1);
  Object.assign(cloud.userData, { size, index, kind, enabled: true, baseX: x });
  return cloud;
};
const tinyNoise = () => new Uint8Array(NOISE_SIZE ** 3 * 2);

test('Performance keeps the sprites; High marches more steps than Balanced', () => {
  assert.equal(CLOUD_VOLUME.low, null);
  assert.ok(CLOUD_VOLUME.high.steps > CLOUD_VOLUME.medium.steps && CLOUD_VOLUME.medium.steps >= 16);
  assert.ok(CLOUD_VOLUME.high.steps <= 64 && CLOUD_VOLUME.high.light <= 6, 'within the shader loops');
});

test('every weather lights the volumes, overcast with the weakest sun', () => {
  for (const weather of ['clear', 'golden', 'overcast']) assert.ok(VOLUME_LIGHT[weather].extinction > 0);
  assert.ok(VOLUME_LIGHT.overcast.sun < VOLUME_LIGHT.clear.sun);
});

test('a cloud\'s box sits on a flat base below its sprite, shaped by its kind', () => {
  const cloud = sprite(1000, 3200, -500, 4000, 3);
  const b = cloudBox(cloud, 'cumulus');
  assert.equal(b.x, 1000); assert.equal(b.z, -500);
  assert.ok(b.y < 3200 && b.y > 2700, 'the base is a little below the sprite centre');
  assert.equal(b.width, 4000 * VOLUME_SHAPE.cumulus.width);
  assert.ok(cloudBox(cloud, 'towering').height > b.height && cloudBox(cloud, 'stratus').height < b.height / 2);
  assert.ok(cloudBox(cloud, 'stratus').width >= b.width, 'sheets spread wider');
});

test('the noise is deterministic, two channels, and spans light and dense', () => {
  const a = synthesiseCloudNoise(16), b = synthesiseCloudNoise(16);
  assert.equal(a.length, 16 ** 3 * 2);
  assert.deepEqual(a, b);
  let low = 0, high = 0;
  for (let i = 0; i < a.length; i += 2) { if (a[i] < 40) low++; if (a[i] > 120) high++; }
  assert.ok(low > 0 && high > 0, 'shape has gaps and cores');
});

test('the noise tiles: opposite faces continue into each other', () => {
  const size = 16, data = synthesiseCloudNoise(size), at = (x, y, z) => data[((z * size + y) * size + x) * 2];
  let seam = 0, inner = 0;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) { seam += Math.abs(at(size - 1, y, z) - at(0, y, z)); inner += Math.abs(at(1, y, z) - at(0, y, z)); }
  assert.ok(seam < inner * 2, `the wrap-around step (${seam}) is like any other (${inner})`);
});

test('the volumes replace the sprites only once the noise is there, and never on Performance', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0), sprite(9000, 3100, 0, 5000, 1, 'towering')];
  const volumes = createVolumetricClouds(scene, clouds, { sunDirection: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), noise: tinyNoise });
  volumes.setWeather('clear'); volumes.setQuality('high');
  assert.equal(volumes.enabled, false, 'no noise yet');
  assert.ok(clouds.every(c => c.material.visible));
  volumes.update(0);
  assert.equal(volumes.enabled, true);
  assert.ok(clouds.every(c => !c.material.visible), 'the sprites hide behind the volumes');
  volumes.setQuality('low');
  assert.equal(volumes.enabled, false);
  assert.ok(clouds.every(c => c.material.visible));
});

test('the boxes are drawn farthest first, and only for the clouds in range', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0), sprite(20000, 3000, 0, 4000, 1), sprite(5000, 3000, 0, 4000, 2), sprite(-9000, 3000, 0, 4000, 3)];
  clouds[3].visible = false;
  const volumes = createVolumetricClouds(scene, clouds, { sunDirection: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), noise: tinyNoise });
  volumes.setWeather('golden'); volumes.setQuality('medium'); volumes.update(0);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1000, 0); camera.updateMatrixWorld();
  volumes.mesh.onBeforeRender({ getRenderTarget: () => null }, scene, camera);
  assert.equal(volumes.count, 3);
  const xs = [0, 1, 2].map(i => volumes.mesh.geometry.attributes.cloudBase.getX(i));
  assert.deepEqual(xs, [20000, 5000, 0]);
  assert.equal(volumes.mesh.material.uniforms.steps.value, CLOUD_VOLUME.medium.steps);
  volumes.mesh.onBeforeRender({ getRenderTarget: () => ({}) }, scene, camera);
  assert.ok(volumes.mesh.material.uniforms.steps.value < CLOUD_VOLUME.medium.steps, 'the water\'s mirror marches fewer steps');
});
