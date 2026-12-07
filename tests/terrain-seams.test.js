import test from 'node:test';
import assert from 'node:assert/strict';
import { tileGeometry } from '../src/world.js';
import { terrainEdges, measureSeam } from '../scripts/audit-terrain-seams.js';

const edge = heights => heights.map((surface, coordinate) => ({coordinate, surface, top: surface - 1, bottom: surface - 160}));
const sparse = points => points.filter((_, i) => i % 2 === 0);

test('flat and sloped shared edges have overlapping skirts at different detail levels', () => {
  for (const heights of [[0, 0, 0, 0, 0], [-500, -250, 0, 250, 500]]) {
    const fine = edge(heights), result = measureSeam(fine, sparse(fine));
    assert.equal(result.uncovered, 0); assert.equal(result.maximumDifference, 0);
    assert.equal(result.maximumGap, -159);
  }
});

test('detects a narrow peak and valley missed by a coarser edge', () => {
  for (const height of [320, -320]) {
    const fine = edge([0, height, 0, 0, 0]), result = measureSeam(fine, sparse(fine));
    assert.equal(result.uncovered, 1); assert.equal(result.maximumDifference, 320);
    assert.equal(result.maximumGap, 161); assert.equal(result.worst.coordinate, 1);
  }
});

test('checks coverage of the actual curtain intervals, including changed or asymmetric depths', () => {
  const fine = edge([0, 320, 0]);
  fine[1].bottom = -200; // A deeper skirt on the higher surface covers this boundary.
  assert.equal(measureSeam(fine, sparse(fine)).uncovered, 0);
  fine[1].bottom = .01;
  assert.ok(measureSeam(fine, sparse(fine)).maximumGap > 1);
  const valley = edge([0, -320, 0]), higher = sparse(valley).map(p => ({...p, bottom: -500}));
  assert.equal(measureSeam(valley, higher).uncovered, 0, 'the higher coarse edge can also supply the coverage');
});

test('interpolates at stored vertex coordinates rather than assuming uniform spacing', () => {
  const fine = edge([0, 10, 40]); fine[1].coordinate = .5;
  const result = measureSeam(fine, sparse(fine));
  assert.equal(result.maximumDifference, 0); assert.equal(result.maximumGap, -159);
});

test('uses an explicit millimetre tolerance at just-touching curtain boundaries', () => {
  for (const [height, uncovered] of [[159, 0], [159.0005, 0], [159.002, 1]]) {
    const fine = edge([0, height, 0]);
    assert.equal(measureSeam(fine, sparse(fine)).uncovered, uncovered);
  }
});

test('rejects incomplete, nonfinite, reversed or non-nested edge evidence', () => {
  for (const mutate of [
    e => { delete e[1].bottom; }, e => { e[1].surface = NaN; },
    e => { e[1].bottom = e[1].top + 1; }, e => { e[1].coordinate = 0; },
  ]) {
    const fine = edge([0, 10, 0]); mutate(fine);
    assert.throws(() => measureSeam(fine, edge([0, 0])), /Invalid terrain edge|share endpoints/);
  }
  assert.throws(() => measureSeam(edge([0, 0, 0]), edge([0, 0, 0, 0])), /share endpoints/);
  const fine = edge([0, 0, 0]); fine[1].coordinate = .5;
  assert.throws(() => measureSeam(fine, edge([0, 0, 0])), /coarse knots/);
  assert.throws(() => measureSeam(fine, sparse(fine), NaN), /tolerance/);
});

test('actual neighboring meshes expose the same shared knots through all four extracted edges', () => {
  const center = tileGeometry(7, 7, 1), geometries = [center], sides = terrainEdges(center, 104);
  try {
    for (const [side, x, z, opposite] of [[0, 7, 6, 1], [1, 7, 8, 0], [2, 6, 7, 3], [3, 8, 7, 2]]) {
      const neighbor = tileGeometry(x, z, 4); geometries.push(neighbor);
      const coarse = terrainEdges(neighbor, 26)[opposite], fine = sides[side];
      assert.equal(fine[0].coordinate, coarse[0].coordinate);
      assert.equal(fine.at(-1).coordinate, coarse.at(-1).coordinate);
      for (const point of coarse) {
        const shared = fine.find(p => p.coordinate === point.coordinate);
        assert.equal(shared?.surface, point.surface);
        assert.ok(shared.bottom < shared.top && shared.top < shared.surface);
        assert.ok(point.bottom < point.top && point.top < point.surface);
      }
      assert.ok(Number.isFinite(measureSeam(fine, coarse).maximumGap));
    }
  } finally { for (const g of geometries) { g.setIndex(null); g.dispose(); } }
});
