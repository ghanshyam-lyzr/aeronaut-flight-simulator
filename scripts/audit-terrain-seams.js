import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tileGeometry, SEGMENTS, COARSE_STEP } from '../src/world.js';
import { WORLD } from '../src/regions.js';
import { numerics } from '../src/wasm/runtime.js';

// Extract the actual surface and curtain vertices. Step 2 draws every second
// vertex of a full tile; step 4 can draw either that grid or its coarse copy.
export function terrainEdges(geometry, segments) {
  const row = segments + 1, positions = geometry.attributes.position;
  const edge = [i => i, i => segments * row + i, i => i * row, i => i * row + segments];
  return edge.map((at, side) => Array.from({length: row}, (_, i) => ({
    coordinate: side < 2 ? positions.getX(at(i)) : positions.getZ(at(i)),
    surface: positions.getY(at(i)),
    top: positions.getY(row * row + side * row + i),
    bottom: positions.getY(row * row + (4 + side) * row + i),
  })));
}

/** Compare piecewise-linear vertical curtain intervals at every finer knot.
 * Interval separation is piecewise linear, so its maximum occurs at a knot.
 * A positive gap proves missing coverage on the shared boundary plane. It
 * does not prove that a particular camera can see through the surrounding mesh.
 */
export function measureSeam(fine, coarse, tolerance = .001) {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error('Invalid seam tolerance');
  if (fine.length < 2 || coarse.length < 2) throw new Error('A seam needs two edges');
  for (const edge of [fine, coarse]) for (const [i, point] of edge.entries()) {
    if (!['coordinate', 'surface', 'top', 'bottom'].every(key => Number.isFinite(point[key]))
      || point.bottom > point.top || (i && point.coordinate <= edge[i - 1].coordinate)) throw new Error('Invalid terrain edge');
  }
  if (fine[0].coordinate !== coarse[0].coordinate || fine.at(-1).coordinate !== coarse.at(-1).coordinate
    || coarse.some(p => !fine.some(q => q.coordinate === p.coordinate))) throw new Error('Terrain grids must share endpoints and coarse knots');
  let segment = 0, uncovered = 0, maximumGap = -Infinity, maximumDifference = 0, worst = null;
  for (const point of fine) {
    while (segment < coarse.length - 2 && point.coordinate > coarse[segment + 1].coordinate) segment++;
    const a = coarse[segment], b = coarse[segment + 1];
    const t = (point.coordinate - a.coordinate) / (b.coordinate - a.coordinate);
    const interpolate = key => a[key] + (b[key] - a[key]) * t;
    const top = interpolate('top'), bottom = interpolate('bottom'), surface = interpolate('surface');
    const gap = Math.max(point.bottom, bottom) - Math.min(point.top, top);
    maximumDifference = Math.max(maximumDifference, Math.abs(point.surface - surface));
    if (gap > tolerance) uncovered++;
    if (gap > maximumGap) {
      maximumGap = gap;
      worst = {coordinate: point.coordinate, fine: {...point}, coarse: {surface, top, bottom}};
    }
  }
  return {checked: fine.length, uncovered, maximumGap, maximumDifference, worst};
}

export function auditTerrainSeams() {
  const tiles = [];
  for (let z = 0; z < WORLD.tiles; z++) for (let x = 0; x < WORLD.tiles; x++) {
    const levels = {};
    for (const step of [1, COARSE_STEP]) {
      const geometry = tileGeometry(x, z, step);
      try { levels[step] = terrainEdges(geometry, SEGMENTS / step); }
      finally { geometry.setIndex(null); geometry.dispose(); } // Indices are shared by other tiles.
    }
    levels[2] = levels[1].map(edge => edge.filter((_, i) => i % 2 === 0));
    tiles.push(levels);
  }
  const pairs = [[1, 2], [2, 4]].map(([fine, coarse]) => ({fine, coarse, checked: 0, uncovered: 0, maximumGap: -Infinity, maximumDifference: 0, worst: null}));
  let boundaries = 0;
  for (const axis of ['x', 'z']) for (let boundary = 1; boundary < WORLD.tiles; boundary++) for (let tile = 0; tile < WORLD.tiles; tile++) {
    const x = axis === 'x' ? boundary : tile, z = axis === 'z' ? boundary : tile;
    const negative = tiles[(z - (axis === 'z' ? 1 : 0)) * WORLD.tiles + x - (axis === 'x' ? 1 : 0)];
    const positive = tiles[z * WORLD.tiles + x];
    const sides = axis === 'x' ? [3, 2] : [1, 0];
    for (const pair of pairs) for (const reversed of [false, true]) {
      const [a, b] = reversed ? [positive, negative] : [negative, positive];
      const [aSide, bSide] = reversed ? [...sides].reverse() : sides;
      const result = measureSeam(a[pair.fine][aSide], b[pair.coarse][bSide]);
      pair.checked += result.checked; pair.uncovered += result.uncovered;
      pair.maximumDifference = Math.max(pair.maximumDifference, result.maximumDifference);
      if (result.maximumGap > pair.maximumGap) {
        pair.maximumGap = result.maximumGap;
        pair.worst = {axis, boundary, tile, fineSide: reversed ? 'positive' : 'negative',
          x: axis === 'x' ? WORLD.minX + boundary * WORLD.tileSize : result.worst.coordinate,
          z: axis === 'z' ? WORLD.minZ + boundary * WORLD.tileSize : result.worst.coordinate, ...result.worst};
      }
    }
    boundaries++;
  }
  return {backend: numerics() ? 'webassembly' : 'javascript', passed: pairs.every(p => p.uncovered === 0), boundaries, toleranceMetres: .001, pairs};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = auditTerrainSeams();
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
}
