import test from 'node:test';
import assert from 'node:assert/strict';
import { tileGeometry, markWet, waterGeometry, CELLS, SEGMENTS, COARSE_STEP } from '../src/world.js';
import { WORLD, WATER_LEVEL } from '../src/regions.js';

const cellSize = WORLD.tileSize / CELLS;
const cellOf = (x, z) => [Math.floor((x - WORLD.minX) / cellSize), Math.floor((z - WORLD.minZ) / cellSize)];

// Every quad of a tile's drawn mesh with a corner at or below the water, as the
// world cell (column, row) holding its centre.
function sunkenQuads(geometry, step) {
  const segments = SEGMENTS / step, row = segments + 1, p = geometry.attributes.position.array, cells = [];
  for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
    const corners = [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1];
    if (corners.every(v => p[v * 3 + 1] > WATER_LEVEL)) continue;
    cells.push(cellOf((p[corners[0] * 3] + p[corners[3] * 3]) / 2, (p[corners[0] * 3 + 2] + p[corners[3] * 3 + 2]) / 2));
  }
  return cells;
}

test('water covers every quad of the drawn terrain that dips below it, coarse or full', () => {
  const coarseTiles = [], fullTiles = [];
  let sunkenFull = 0;
  for (let tz = 0; tz < WORLD.tiles; tz++) for (let tx = 0; tx < WORLD.tiles; tx++) {
    const coarse = tileGeometry(tx, tz, COARSE_STEP), full = tileGeometry(tx, tz, 1);
    const coarseWet = markWet(new Uint8Array(CELLS * CELLS), coarse, COARSE_STEP), fullWet = markWet(coarseWet.slice(), full, 1);
    // A tile's full vertices include its coarse ones: sharpening only ever adds water.
    assert.deepEqual(markWet(new Uint8Array(CELLS * CELLS), full, 1), fullWet, `tile ${tx}, ${tz}`);
    coarseTiles.push({ tx, tz, wet: coarseWet }); fullTiles.push({ tx, tz, wet: fullWet });
    for (const [tiles, geometry, step] of [[coarseTiles, coarse, COARSE_STEP], [fullTiles, full, 1]]) {
      const wet = tiles.at(-1).wet;
      for (const [c, r] of sunkenQuads(geometry, step)) {
        assert.equal(wet[(r - tz * CELLS) * CELLS + c - tx * CELLS], 1, `step ${step} quad in cell ${c}, ${r} is dry`);
        if (step === 1) sunkenFull++;
      }
    }
  }
  assert.ok(sunkenFull > 100000, `${sunkenFull} sunken full-detail quads`);
  // The drawn water holds exactly the wet cells, one flat, upward-facing quad each.
  for (const tiles of [coarseTiles, fullTiles]) {
    const geometry = waterGeometry(tiles), p = geometry.attributes.position.array, index = geometry.index.array;
    const wet = tiles.reduce((n, t) => n + t.wet.reduce((a, b) => a + b, 0), 0), drawn = new Set();
    assert.equal(index.length, wet * 6);
    for (let k = 1; k < p.length; k += 3) assert.equal(p[k], WATER_LEVEL);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]].map(v => [p[v * 3], p[v * 3 + 2]]);
      // y of (b - a) x (c - a), the front face's normal: positive faces up.
      assert.ok((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0, 'water faces up');
      drawn.add(cellOf((Math.min(a[0], b[0], c[0]) + Math.max(a[0], b[0], c[0])) / 2, (Math.min(a[1], b[1], c[1]) + Math.max(a[1], b[1], c[1])) / 2).join());
    }
    assert.equal(drawn.size, wet);
    // Most of the world is dry land: the water is a small part of the old world-wide plane
    // (an eighth or so, with the Mer d'Aurin, the Îles de Kervenn and the Mille Lacs).
    assert.ok(wet / (WORLD.tiles * CELLS) ** 2 < .13, `${wet} wet cells`);
  }
});
