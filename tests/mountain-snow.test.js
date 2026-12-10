import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tileGeometry, SEGMENTS } from '../src/world.js';
import { groundHeight } from '../src/terrain.js';
import { WORLD } from '../src/regions.js';

test('every terrain tile carries its relief: how far each vertex lies below its neighbours, per 100 m', () => {
  for (const step of [1, 2, 4]) {
    const g = tileGeometry(60, 40, step), relief = g.attributes.relief, position = g.attributes.position;
    assert.equal(relief.count, position.count, `step ${step}`);
    const spacing = WORLD.tileSize / SEGMENTS * step, row = SEGMENTS / step + 1;
    for (const [i, j] of [[3, 5], [20, 11], [row - 2, row - 3]]) {
      const v = j * row + i, x = position.getX(v), z = position.getZ(v), h = groundHeight(x, z);
      const mean = (groundHeight(x + spacing, z) + groundHeight(x - spacing, z) + groundHeight(x, z + spacing) + groundHeight(x, z - spacing)) / 4;
      assert.ok(Math.abs(relief.getX(v) - (mean - h) / spacing * 100) < .05, `step ${step} at ${i}, ${j}`);
    }
    // The skirts copy their edge vertex's relief.
    assert.equal(relief.getX(row * row), relief.getX(0));
  }
});

test('hollows read positive and ridges negative', () => {
  // On the alpine ranges, where the ground's own relief makes both.
  const g = tileGeometry(70, 60, 1), r = g.attributes.relief.array;
  assert.ok(r.some(v => v > 20) && r.some(v => v < -20));
});

test('the terrain shader lays the snow by relief and by aspect to the sun', () => {
  const src = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
  for (const part of ['attribute float relief', 'vAlpineRelief=relief', 'varying float vAlpineRelief', 'hollow*170.', 'sunny*190.', 'couloir']) assert.ok(src.includes(part), part);
  const worker = readFileSync(new URL('../src/terrain-worker.js', import.meta.url), 'utf8');
  assert.ok(worker.includes('relief'), 'the worker sends the relief too');
});

test('cirque glaciers and scree fans are in the terrain shader, and their GLSL is well formed', async () => {
  const { cirqueShader, CIRQUES } = await import('../src/cirques.js');
  for (const fn of ['float cirqueIce(vec3 p, float slope, float hollow)', 'vec3 cirqueGlacier(vec3 ground, vec3 p, float slope, float hollow, float grain, float detail)', 'float cirqueScree(vec3 p, float slope, float hollow)']) assert.ok(cirqueShader.includes(fn), fn);
  assert.doesNotMatch(cirqueShader, /undefined|NaN/);
  assert.equal(cirqueShader.split('{').length, cirqueShader.split('}').length);
  const words = new Set(cirqueShader.replace(/\/\/.*$/gm, '').match(/[A-Za-z_]\w*/g));
  for (const reserved of ['patch', 'half', 'sample', 'filter', 'input', 'output', 'active']) assert.ok(!words.has(reserved), reserved);
  assert.ok(CIRQUES.height[0] < CIRQUES.height[1] && CIRQUES.firn[0] > CIRQUES.height[0]);
  const src = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
  for (const part of ['cirqueShader', 'cirqueGlacier(ground,p,slope,hollow,grain,detail)', 'cirqueScree(p,slope']) assert.ok(src.includes(part), part);
});

test('the high ranges carry rock relief finer than the mesh, lit by an analytic slope, on Balanced and High', async () => {
  const { cirqueShader } = await import('../src/cirques.js');
  assert.ok(cirqueShader.includes('float mountainRelief(vec2 q, float buttressNear, float knobNear)'));
  const src = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
  for (const part of ['buttressNear', 'knobNear', 'facetRock', 'mountainRelief(p.xz + vec2(1.5, 0.)', 'viewMatrix * vec4(facetSlope.x, 0., facetSlope.y, 0.)']) assert.ok(src.includes(part), part);
  // Gated off on Performance.
  const at = src.indexOf('float facetAmount'), gate = src.indexOf('#ifndef FARMLAND_DETAIL', at);
  assert.ok(at > 0 && gate > at && gate - at < 200);
});
