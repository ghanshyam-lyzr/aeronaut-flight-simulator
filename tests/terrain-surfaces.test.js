import test from 'node:test';
import assert from 'node:assert/strict';
import { synthesiseSurfaces, surfaceShader, SURFACES, SURFACE_TILE, SURFACE_SCALES } from '../src/terrain-surfaces.js';

const surfaces = synthesiseSurfaces(64);

test('six ground surfaces are synthesised into albedo and normal texture arrays', () => {
  assert.deepEqual([...SURFACES], ['grass', 'dry', 'rock', 'scree', 'snow', 'sand']);
  for (const t of [surfaces.albedo, surfaces.normal]) {
    assert.equal(t.image.depth, SURFACES.length);
    assert.equal(t.image.data.length, 64 * 64 * 4 * SURFACES.length);
  }
});

test('each surface has its own character: snow brightest, grass greenest, sand warmest', () => {
  const m = surfaces.mean, lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
  for (const name of SURFACES) assert.ok(name === 'snow' || lum(m.snow) > lum(m[name]), `snow brighter than ${name}`);
  assert.ok(m.grass[1] > m.grass[0] && m.grass[1] > m.grass[2], 'grass is green');
  assert.ok(m.sand[0] > m.sand[2] && m.dry[0] > m.dry[2], 'sand and dry grass are warm');
  assert.ok(Math.abs(m.rock[0] - m.rock[2]) < .06, 'rock is near grey');
});

test('the textures tile: opposite edges match as closely as neighbouring texels do', () => {
  const data = surfaces.albedo.image.data, size = 64;
  for (let layer = 0; layer < SURFACES.length; layer++) {
    const at = (x, y) => data[(layer * size * size + y * size + x) * 4 + 1];
    let edge = 0, inner = 0;
    for (let y = 0; y < size; y++) { edge += Math.abs(at(size - 1, y) - at(0, y)); inner += Math.abs(at(size / 2, y) - at(size / 2 - 1, y)); }
    assert.ok(edge < inner * 2.5 + size * 2, `${SURFACES[layer]} wraps`);
  }
});

test('normal maps point out of the ground', () => {
  const data = surfaces.normal.image.data;
  for (let i = 0; i < data.length; i += 4 * 97) assert.ok(data[i + 2] > 127, 'z component positive');
});

test('the same seed gives the same textures', () => {
  assert.deepEqual(synthesiseSurfaces(32).albedo.image.data, synthesiseSurfaces(32).albedo.image.data);
});

test('the shader samples by distance: fine tiles near, coarser far, and rock from three sides', () => {
  const glsl = surfaceShader(surfaces.mean);
  assert.match(glsl, /sampler2DArray terrainAlbedo/);
  assert.match(glsl, /rockAlbedo\(vec3 p, vec3 w\)/);
  assert.ok(SURFACE_SCALES.far > SURFACE_SCALES.mid && SURFACE_SCALES.mid > 1);
  assert.ok(SURFACE_TILE.rock > SURFACE_TILE.grass);
});
