import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLOUD_VOLUME, VOLUME_SHAPE, VOLUME_LIGHT, CLOUD_DECK, NOISE_SIZE, cloudBox, deckBox, insideBox, deckThreshold, synthesiseCloudNoise, synthesiseCloudGround, createVolumetricClouds } from '../src/volumetric-clouds.js';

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
  const scene = new THREE.Scene(), clouds = [0, 20000, 5000, -9000].map((x, i) => sprite(x, 3000, 0, 4000, i, 'towering'));
  clouds[3].visible = false;
  const volumes = createVolumetricClouds(scene, clouds, { sunDirection: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), noise: tinyNoise });
  volumes.setWeather('clear'); volumes.setQuality('medium'); volumes.update(0);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1000, 0); camera.updateMatrixWorld();
  volumes.mesh.onBeforeRender({ getRenderTarget: () => null }, scene, camera);
  assert.equal(volumes.count, 4, 'the deck and three clouds');
  const xs = [1, 2, 3].map(i => volumes.mesh.geometry.attributes.cloudBase.getX(i));
  assert.deepEqual(xs, [20000, 5000, 0]);
  assert.equal(volumes.mesh.material.uniforms.steps.value, CLOUD_VOLUME.medium.steps);
  volumes.mesh.onBeforeRender({ getRenderTarget: () => ({}) }, scene, camera);
  assert.ok(volumes.mesh.material.uniforms.steps.value < CLOUD_VOLUME.medium.steps, 'the water\'s mirror marches fewer steps');
});

const sun = () => ({ sunDirection: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), noise: tinyNoise });
const kindsOf = mesh => Array.from({ length: mesh.geometry.instanceCount }, (_, i) => mesh.geometry.attributes.cloudBase.getW(i));

test('overcast spreads a thick deck the peaks rise through; golden hour a high thin one; clear a field of cumulus', () => {
  assert.ok(CLOUD_DECK.clear.cover < .45 && CLOUD_DECK.clear.scale < CLOUD_DECK.overcast.scale, 'scattered, smaller cells');
  assert.ok(CLOUD_DECK.clear.alone, 'the field stands in for the single cumulus');
  assert.ok(CLOUD_DECK.overcast.cover > .6 && CLOUD_DECK.overcast.base < 3500, 'a low, mostly closed deck');
  assert.ok(CLOUD_DECK.golden.base > 5000 && CLOUD_DECK.golden.height < CLOUD_DECK.overcast.height, 'a high, thin layer');
  const b = deckBox(new THREE.Vector3(1234, 900, -5678), CLOUD_DECK.overcast);
  assert.equal(b.x, 1000); assert.equal(b.z, -5500); assert.equal(b.y, CLOUD_DECK.overcast.base);
  assert.ok(b.width >= 60000, 'it fills the sky to the haze');
});

test('the deck covers its share of the sky: the coverage threshold follows the noise', () => {
  const noise = synthesiseCloudNoise(16);
  const t = deckThreshold(noise, .8), loose = deckThreshold(noise, .3);
  assert.ok(t < loose, 'more cover, lower threshold');
  let above = 0, n = 0;
  for (let i = 0; i < noise.length; i += 2) { n++; if (noise[i] / 255 >= t) above++; }
  assert.ok(Math.abs(above / n - .8) < .08, `about 80% of the noise is cloud (${(above / n).toFixed(2)})`);
});

test('on overcast the deck draws first and takes over all but the towering clouds', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0), sprite(9000, 3100, 0, 5000, 1, 'towering')];
  const volumes = createVolumetricClouds(scene, clouds, sun());
  volumes.setWeather('overcast'); volumes.setQuality('high'); volumes.update(0);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1000, 0); camera.updateMatrixWorld();
  volumes.mesh.onBeforeRender({ getRenderTarget: () => null }, scene, camera);
  assert.deepEqual(kindsOf(volumes.mesh), [3, 1]);
  volumes.setWeather('golden');
  volumes.mesh.onBeforeRender({ getRenderTarget: () => null }, scene, camera);
  assert.deepEqual(kindsOf(volumes.mesh), [3, 1, 0], 'the high layer leaves the single clouds be');
});

test('the deck casts shadows from the same cells, only while the volumes draw, and takes over the single clouds\' own', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0), sprite(9000, 3100, 0, 5000, 1, 'towering')];
  const volumes = createVolumetricClouds(scene, clouds, sun());
  volumes.setWeather('clear'); volumes.setQuality('high');
  assert.equal(volumes.shadow.cloudDeck.value.w, 0, 'no noise yet, no deck shadow');
  volumes.update(0);
  const deck = volumes.shadow.cloudDeck.value;
  assert.equal(deck.w, 1);
  assert.ok(deck.x > CLOUD_DECK.clear.base && deck.x < CLOUD_DECK.clear.base + CLOUD_DECK.clear.height);
  assert.equal(deck.z, 1 / CLOUD_DECK.clear.scale);
  assert.equal(deck.y, volumes.mesh.material.uniforms.deckThreshold.value, 'the shadow thresholds the noise as the cloud does');
  assert.equal(volumes.shadow.cloudDeckNoise, volumes.mesh.material.uniforms.cloudNoise, 'one noise for both');
  assert.equal(volumes.takesOver(clouds[0]), true); assert.equal(volumes.takesOver(clouds[1]), false);
  volumes.setQuality('low');
  assert.equal(volumes.shadow.cloudDeck.value.w, 0); assert.equal(volumes.takesOver(clouds[0]), false);
});

test('the cloud the eye is in goes to the inside draw, which keeps nearby things in front', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0), sprite(9000, 3100, 0, 5000, 1)];
  const volumes = createVolumetricClouds(scene, clouds, sun());
  volumes.setWeather('overcast'); volumes.setQuality('high'); volumes.update(0);
  assert.ok(volumes.inside.material.defines.CLOUD_INSIDE && volumes.inside.material.side === THREE.BackSide);
  assert.ok(volumes.inside.renderOrder > volumes.mesh.renderOrder, 'drawn after the clouds outside');
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, CLOUD_DECK.overcast.base + 300, 0); camera.updateMatrixWorld();
  volumes.mesh.onBeforeRender({ getRenderTarget: () => null }, scene, camera);
  assert.equal(volumes.insideCount, 1); assert.deepEqual(kindsOf(volumes.inside), [3]);
  const box = cloudBox(clouds[0], 'cumulus');
  assert.ok(insideBox(new THREE.Vector3(0, box.y + 10, 0), box));
  assert.ok(!insideBox(new THREE.Vector3(0, box.y - 50, 0), box));
});

test('the clouds learn where the ground is, row by row along z', () => {
  const bounds = { minX: -1000, minZ: -1000, size: 2000 };
  const heights = synthesiseCloudGround((x, z) => x + 2 * z, bounds, 4);
  assert.equal(heights.length, 16);
  assert.equal(heights[0], -750 + 2 * -750);
  assert.equal(heights[1], -250 + 2 * -750, 'x first');
  assert.equal(heights[4], -750 + 2 * -250, 'then z');
  const scene = new THREE.Scene(), volumes = createVolumetricClouds(scene, [sprite(0, 3000, 0, 4000, 0)], { ...sun(), bounds, ground: () => heights });
  assert.equal(volumes.grounded, false);
  volumes.setQuality('high'); volumes.update(0);
  assert.equal(volumes.grounded, true);
});

test('the clouds are marched at half resolution and laid over the frame by one composite at their depth', () => {
  const scene = new THREE.Scene(), clouds = [sprite(0, 3000, 0, 4000, 0)];
  const volumes = createVolumetricClouds(scene, clouds, { sunDirection: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), noise: tinyNoise });
  // The world's scene holds only the composite; the cloud boxes are drawn into the half-resolution target.
  assert.ok(scene.children.includes(volumes.composite));
  assert.ok(!scene.children.includes(volumes.mesh) && !scene.children.includes(volumes.inside));
  assert.ok(volumes.composite.material.fragmentShader.includes('gl_FragDepth'), 'at the depth where the nearest cloud begins');
  assert.equal(volumes.composite.renderOrder, volumes.mesh.renderOrder, 'where the clouds were drawn');
  // In that target the boxes blend over one another without the frame's depth, as premultiplied colour.
  assert.equal(volumes.mesh.material.depthTest, false);
  assert.equal(volumes.mesh.material.blending, THREE.CustomBlending);
  volumes.setWeather('clear'); volumes.setQuality('high'); volumes.update(0);
  assert.ok(volumes.composite.visible && volumes.enabled);
  volumes.setQuality('low');
  assert.equal(volumes.composite.visible, false, 'Performance keeps the sprites');
});
