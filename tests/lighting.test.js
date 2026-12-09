import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LIT, setLit, lampGlow, glowTexture, GLOW, WINDOW_GLOW } from '../src/lighting.js';
import { facadeMaterial } from '../src/city-scenery.js';
import { kitMaterials } from '../src/house-kit.js';
import { buildVillageCharacter } from '../src/village-scenery.js';
import { buildCity } from '../src/city-scenery.js';

/** The share of a tile's pixels (over the rows given) whose alpha marks a window pane. */
function paneShare(texture, fromRow = 0, rows = 1) {
  const { data, width } = texture.image, size = width * width;
  let panes = 0;
  for (let i = fromRow * size; i < (fromRow + rows) * size; i++) if (data[i * 4 + 3] === 0) panes++;
  return panes / (rows * size);
}

test('every facade tile marks its window panes in alpha, and only them: frames, walls and doors stay opaque', () => {
  for (const [kind, lo, hi] of [['punched', .18, .3], ['glass', .5, .9], ['timber', .06, .15], ['stone', .08, .2]]) {
    const share = paneShare(facadeMaterial(kind).map);
    assert.ok(share >= lo && share <= hi, `${kind}: ${(share * 100).toFixed(0)}% of the tile is pane`);
  }
  assert.equal(paneShare(facadeMaterial('shed').map), 0, 'a shed has no lit windows');
  const ground = facadeMaterial('punched', {}, true).map, shop = facadeMaterial('punched', {}, 'shop').map;
  assert.ok(paneShare(ground, 1) > .18 && paneShare(ground, 0) > .1 && paneShare(ground, 0) <= paneShare(ground, 1) + 1e-9, 'the ground floor has its window beside the door');
  assert.ok(paneShare(shop, 0) > .28, 'a shopfront is mostly glass');
  // The door's pixels are opaque.
  const { data, width } = ground.image;
  for (let y = 4; y < 36; y++) for (let x = 8; x < 20; x++) assert.equal(data[(y * width + x) * 4 + 3], 255, 'the door is not a pane');
});

test('the facade shader glows a share of the panes by the shared lit uniform', () => {
  const material = facadeMaterial('timber', {}, true), shader = { uniforms: {}, vertexShader: '#include <common>\n#include <uv_vertex>\n', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <emissivemap_fragment>\n' };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.lit, LIT, 'every facade material shares the one uniform');
  assert.ok(shader.fragmentShader.includes('uniform float lit;') && shader.fragmentShader.includes('pane = (1. - s.a)') && shader.fragmentShader.includes('totalEmissiveRadiance +='));
  assert.ok(shader.fragmentShader.includes(`step(${1 - WINDOW_GLOW.share}, win)`), 'a share of the windows stay dark');
  assert.ok(shader.vertexShader.includes('vLitSeed') && shader.fragmentShader.includes('vLitSeed'), 'each building seeds its own windows');
  for (const m of Object.values(kitMaterials())) if (m.map && m.map.image.height !== 192) { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <uv_vertex>\n', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <emissivemap_fragment>\n' }; m.onBeforeCompile(s); assert.equal(s.uniforms.lit, LIT); }
});

test('every lamp carries a point of light whose opacity follows the towns being lit', () => {
  setLit(0);
  const glow = lampGlow([[0, 10, 0], [5, 10, 5], [9, 12, 1]]);
  assert.ok(glow.isPoints && glow.geometry.attributes.position.count === 3 && glow.material.map.image.width === 32);
  assert.ok(Math.abs(glow.geometry.attributes.position.getY(0) - (10 + GLOW.lift)) < 1e-4);
  assert.equal(glow.material.opacity, 0); assert.equal(glow.material.visible, false);
  setLit(1);
  assert.equal(LIT.value, 1); assert.equal(glow.material.opacity, 1); assert.equal(glow.material.visible, true);
  setLit(.5);
  assert.equal(glow.material.opacity, .5);
  setLit(0);
  assert.ok(glow.material.blending === THREE.AdditiveBlending && glow.material.transparent && !glow.material.depthWrite);
  const centre = glowTexture(16).image.data, mid = (8 * 16 + 8) * 4 + 3, corner = 3;
  assert.ok(centre[mid] > 200 && centre[corner] === 0, 'the glow fades from its centre');
});

test('the villages and the city each draw their lamps\' lights in one points draw', () => {
  const scene = new THREE.Scene();
  const villages = buildVillageCharacter(scene), city = buildCity(scene).group;
  const glows = []; for (const g of [villages, city]) g.traverse(o => { if (o.isPoints && o.name === 'lamp glow') glows.push(o); });
  assert.equal(glows.length, 2);
  const lamps = []; for (const g of [villages, city]) g.traverse(o => { if (o.isInstancedMesh && /lamps$/.test(o.name)) lamps.push(o.count); });
  assert.deepEqual(glows.map(g => g.geometry.attributes.position.count), lamps, 'one light per lamp');
  assert.ok(lamps[0] > 50 && lamps[1] > 300);
});
