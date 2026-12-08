import test from 'node:test';
import assert from 'node:assert/strict';
import { DataUtils } from 'three';
import { tileGeometry, shoreHeights, GRID, COARSE_GRID, UNDRAWN, SEGMENTS, CELLS, COARSE_STEP } from '../src/world.js';
import { WORLD } from '../src/regions.js';

const half = DataUtils.fromHalfFloat;

test("the lake's height grids hold the drawn terrain's vertices", () => {
  const tiles = [];
  for (let tz = 0; tz < WORLD.tiles; tz++) for (let tx = 0; tx < WORLD.tiles; tx++) tiles.push({ tx, tz, coarse: tileGeometry(tx, tz, COARSE_STEP) });
  const shore = shoreHeights(tiles), coarse = shore.coarse.image.data, full = shore.full.image.data;
  assert.equal(coarse.length, COARSE_GRID * COARSE_GRID); assert.equal(full.length, GRID * GRID);
  // Every coarse vertex is known from the start, at its own texel; no full-detail one is.
  for (const { tx, tz, coarse: g } of tiles) {
    const y = g.attributes.position.array, row = CELLS + 1;
    for (const [i, j] of [[0, 0], [CELLS, 0], [7, 19], [CELLS, CELLS]])
      assert.equal(half(coarse[(tz * CELLS + j) * COARSE_GRID + tx * CELLS + i]), half(DataUtils.toHalfFloat(y[(j * row + i) * 3 + 1])));
  }
  assert.ok(coarse.every(v => half(v) < UNDRAWN));
  assert.ok(full.every(v => half(v) === UNDRAWN));

  // A tile's full mesh lands in its own block of the full grid, and once the
  // texture has gone up, only that block's rows are uploaded again.
  const write = (tx, tz) => { const g = tileGeometry(tx, tz, 1); shore.write(tx, tz, g); return g; };
  const first = write(8, 7);
  assert.equal(shore.full.updateRanges.length, 0, 'the first upload sends the whole texture');
  shore.full.onUpdate();
  const g = write(9, 7), y = g.attributes.position.array, row = SEGMENTS + 1;
  for (let j = 0; j < row; j += 13) for (let i = 0; i < row; i += 13)
    assert.equal(half(full[(7 * SEGMENTS + j) * GRID + 9 * SEGMENTS + i]), half(DataUtils.toHalfFloat(y[(j * row + i) * 3 + 1])));
  // Neighbouring tiles share their edge vertex for vertex.
  assert.equal(half(full[7 * SEGMENTS * GRID + 9 * SEGMENTS]), half(DataUtils.toHalfFloat(first.attributes.position.array[SEGMENTS * 3 + 1])));
  const ranges = shore.full.updateRanges;
  assert.equal(ranges.length, row);
  // three.js counts update ranges in RGBA components: four per one-channel texel.
  ranges.forEach(({ start, count }, j) => assert.deepEqual([start / 4, count / 4], [(7 * SEGMENTS + j) * GRID + 9 * SEGMENTS, row]));
  // Outside the two written tiles nothing changed.
  assert.equal(half(full[(3 * SEGMENTS + 5) * GRID + 2 * SEGMENTS + 5]), UNDRAWN);
});
