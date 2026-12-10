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
