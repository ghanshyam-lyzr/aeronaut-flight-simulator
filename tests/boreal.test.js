import test from 'node:test';
import assert from 'node:assert/strict';
import { BOREAL, borealAt, graniteAt, borealBirch, borealMaskShader, graniteShader } from '../src/boreal.js';
import { canopyAt } from '../src/canopy.js';
import { fieldAt } from '../src/farmland.js';
import { outerTrees, groundHeight, OUTER_CELL } from '../src/world.js';
import { SHAPES, WATER_LEVEL, WORLD } from '../src/regions.js';

const M = SHAPES.lakes;
// Land of the district: ground samples well inside it, above the water.
function districtLand() {
  const land = [];
  for (let z = M.z - M.rz * .7; z < M.z + M.rz * .7; z += 410) for (let x = M.x - M.rx * .7; x < M.x + M.rx * .7; x += 410) {
    if (borealAt(x, z) < 1) continue;
    const h = groundHeight(x, z);
    if (h > WATER_LEVEL) land.push([x, z, h]);
  }
  return land;
}

test('the Mille Lacs are boreal; the rest of the world is not', () => {
  assert.equal(borealAt(M.x, M.z), 1);
  for (const [x, z] of [[0, 0], [-49000, 56000], [-40000, -30000], [52000, 12000], [M.x - M.rx * 1.1, M.z]]) assert.equal(borealAt(x, z), 0, `${x}, ${z}`);
});

test('its land is closed forest down to the water, but for bare granite on the shores and knolls', () => {
  const land = districtLand();
  assert.ok(land.length > 200, `${land.length} samples`);
  let wooded = 0, bare = 0;
  for (const [x, z, h] of land) {
    if (canopyAt(x, z, h) > .5) wooded++;
    if (graniteAt(x, z, h) > .5) bare++;
  }
  assert.ok(wooded / land.length > .6, `${(wooded / land.length).toFixed(2)} wooded`);
  assert.ok(bare / land.length > .03 && bare / land.length < .3, `${(bare / land.length).toFixed(2)} bare granite`);
  // Low ground the regions leave open (below 30 m) is wooded here, and every shore has its lip of rock.
  assert.ok(land.some(([x, z, h]) => h < 30 && canopyAt(x, z, h) > .5));
  assert.ok(graniteAt(M.x, M.z, WATER_LEVEL + 1) > .5);
  assert.equal(graniteAt(0, 0, WATER_LEVEL + 1), 0);
});

test('no fields are farmed in it', () => {
  let farmed = 0;
  for (const [x, z] of districtLand()) if (fieldAt(x, z).farmed && borealAt(fieldAt(x, z).x, fieldAt(x, z).z) >= .5) farmed++;
  assert.equal(farmed, 0);
});

test('its forest cells are denser and nearly all spruce and pine, kept off the granite', () => {
  const i = Math.floor((M.x - WORLD.minX) / WORLD.tileSize), j = Math.floor((M.z - WORLD.minZ) / WORLD.tileSize), trees = outerTrees(i, j);
  assert.ok(trees.length > OUTER_CELL.trees, `${trees.length} trees`);
  const inside = trees.filter(([x, , z]) => borealAt(x, z) > .5);
  assert.ok(inside.length > 1000);
  const birches = inside.filter(t => t[5] === true).length;
  assert.ok(inside.every(t => typeof t[5] === 'boolean'));
  assert.ok(birches > 0 && birches / inside.length < .2, `${birches} of ${inside.length} birches`);
  assert.ok(inside.every(([x, y, z]) => graniteAt(x, z, y + 2) <= .45 && y + 2 >= BOREAL.floor));
  assert.equal(borealBirch(1234.5, 678.9), borealBirch(1234.5, 678.9));
});

test('the shader twins are generated from the same numbers', () => {
  for (const shader of [borealMaskShader, graniteShader]) {
    assert.doesNotMatch(shader, /undefined|NaN/);
    assert.equal(shader.split('{').length, shader.split('}').length);
  }
  for (const n of [M.x, M.z, M.rx, M.rz, BOREAL.inner]) assert.ok(borealMaskShader.includes(String(n)), `${n}`);
  for (const n of [...BOREAL.rim, ...BOREAL.knoll]) assert.ok(graniteShader.includes(String(n)), `${n}`);
});
