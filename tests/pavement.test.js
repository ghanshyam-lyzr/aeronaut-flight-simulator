import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PAVEMENT, packRunway, unpackRunway, runwayUv, rubberShare, pavementTexels, makePaved } from '../src/pavement.js';

test('a runway frame packed into uv comes back whole', () => {
  for (const [along, across, length, width] of [[0, 0, 1100, 53], [-1599.5, 29.9, 3200, 45], [1299, -14.6, 2600, 45], [324.25, 8.1, 650, 18]]) {
    const back = unpackRunway(...packRunway(along, across, length, width));
    assert.equal(back.length, length); assert.equal(back.width, width);
    assert.ok(Math.abs(back.along - along) < .05, `along ${back.along} for ${along}`);
    assert.ok(Math.abs(back.across - across) < .05, `across ${back.across} for ${across}`);
  }
  // A plain 0–1 uv (a taxiway, an apron) is on no runway.
  for (const [u, v] of [[0, 0], [1, 1], [.5, .3]]) assert.equal(unpackRunway(u, v).length, 0);
});

test('only geometry lying wholly on a runway takes its frame', () => {
  const runway = { x: 0, z: 0, length: 1100, width: 53 };
  const stripe = new THREE.BoxGeometry(1.25, .1, 31).translate(0, .36, 300);
  assert.equal(runwayUv(stripe, runway), true);
  const { along, across, length } = unpackRunway(stripe.attributes.uv.getX(0), stripe.attributes.uv.getY(0));
  assert.equal(length, 1100);
  assert.ok(Math.abs(Math.abs(along) - 315.5) < .1 && Math.abs(Math.abs(across) - .625) < .05);
  // A taxiway that runs off the runway's edge keeps its own uv.
  const taxiway = new THREE.BoxGeometry(90, .3, 15).translate(65, 0, -115), before = [...taxiway.attributes.uv.array];
  assert.equal(runwayUv(taxiway, runway), false);
  assert.deepEqual([...taxiway.attributes.uv.array], before);
  // The parallel runway of a hub: its own frame, off the main centreline.
  const parallel = { x: -1000, z: 100, length: 2800, width: 45 };
  assert.equal(runwayUv(new THREE.BoxGeometry(45, .45, 2800).translate(-1000, 0, 100), parallel), true);
});

test('tyre rubber lies in the touchdown zones, down the middle, not at the thresholds or mid-runway', () => {
  const L = 2600, W = 45;
  assert.equal(rubberShare(10, 0, L, W), 0, 'none on the threshold');
  const zone = rubberShare(400, 0, L, W);
  assert.ok(zone > .5, `touchdown zone ${zone}`);
  assert.ok(rubberShare(L / 2, 0, L, W) < .01, 'none in the middle of a long runway');
  assert.ok(rubberShare(400, W / 2 - 1, L, W) < zone * .1, 'little at the edges');
  assert.ok(rubberShare(400, W * PAVEMENT.rubber.track, L, W) > rubberShare(400, W * .2, L, W), 'heavier on the main-gear tracks');
  // A short strip has its rubber closer in, never past its middle.
  assert.ok(rubberShare(325, 0, 650, 18) < .05);
  for (let d = 0; d < 1500; d += 50) for (let a = -25; a <= 25; a += 5) {
    const r = rubberShare(d, a, L, W, 1);
    assert.ok(r >= 0 && r <= 1);
  }
});

test('the pavement textures tile without seams and are balanced around their mean', () => {
  const { detail, normal, size } = pavementTexels(64);
  assert.equal(detail.length, 64 * 64 * 4); assert.equal(normal.length, 64 * 64 * 4); assert.equal(size, 64);
  const at = (data, x, y, c) => data[(y * size + x) * 4 + c];
  for (const c of [1, 3]) {
    // The smooth channels: the wrap from the last column to the first is no bigger a step than any other.
    let seam = 0, inside = 0;
    for (let y = 0; y < size; y++) { seam += Math.abs(at(detail, size - 1, y, c) - at(detail, 0, y, c)); inside += Math.abs(at(detail, size / 2, y, c) - at(detail, size / 2 - 1, y, c)); }
    assert.ok(seam < inside * 2.5 + size * 2, `channel ${c}: seam ${seam} vs ${inside}`);
  }
  let grain = 0, blotch = 0, cracks = 0;
  for (let i = 0; i < size * size; i++) { grain += detail[i * 4]; blotch += detail[i * 4 + 1]; cracks += detail[i * 4 + 2] > 128; }
  assert.ok(Math.abs(grain / size / size / 255 - .5) < .06, 'grain averages a half');
  assert.ok(Math.abs(blotch / size / size / 255 - .5) < .08, 'blotches average a half');
  assert.ok(cracks / size / size < .08, 'cracks are thin lines, not the surface');
  assert.deepEqual(pavementTexels(64).detail, detail, 'the same every time');
});

test('paved materials keep their kind in their defines and chain the hooks they had', () => {
  let called = 0;
  const material = new THREE.MeshStandardMaterial();
  material.onBeforeCompile = () => { called++; };
  makePaved(material, 'asphalt');
  assert.equal(material.defines.PAVE_ASPHALT, 1);
  assert.equal(material.userData.paved, 'asphalt');
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
  material.onBeforeCompile(shader);
  assert.equal(called, 1);
  assert.ok(shader.uniforms.paveDetail.value.isDataTexture && shader.uniforms.paveNormal.value.isDataTexture);
  assert.match(shader.fragmentShader, /paveRubber/);
  assert.match(shader.vertexShader, /vPaveRun = uv/);
  assert.notEqual(makePaved(new THREE.MeshStandardMaterial(), 'concrete').customProgramCacheKey(), material.customProgramCacheKey());
});
