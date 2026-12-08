import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Scene } from 'three';
import { buildVillages, tileGeometry, tileIndices, SEGMENTS, COARSE_STEP } from '../src/world.js';
import { WORLD } from '../src/regions.js';
import { numerics } from '../src/wasm/runtime.js';

const point = (positions, i) => [positions.getX(i), positions.getY(i), positions.getZ(i)];
const side = (a, b, p) => (b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]);
const area = polygon => Math.abs(polygon.slice(1, -1).reduce((sum, p, i) => sum + side(polygon[0], p, polygon[i + 2]), 0)) / 2;

function height(triangle, p) {
  const [a, b, c] = triangle, determinant = side(a, b, c);
  const u = ((p[0] - a[0]) * (c[2] - a[2]) - (p[2] - a[2]) * (c[0] - a[0])) / determinant;
  const v = side(a, b, p) / determinant;
  return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
}

function clip(subject, triangle) {
  let output = subject;
  const direction = Math.sign(side(triangle[0], triangle[1], triangle[2]));
  for (let i = 0; i < 3 && output.length; i++) {
    const input = output; output = [];
    const a = triangle[i], b = triangle[(i + 1) % 3];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const dp = direction * side(a, b, p), dq = direction * side(a, b, q);
      if (dp >= 0) output.push(p);
      if ((dp >= 0) !== (dq >= 0)) {
        const t = dp / (dp - dq);
        output.push([p[0] + t * (q[0] - p[0]), 0, p[2] + t * (q[2] - p[2])]);
      }
    }
  }
  return output;
}

/** Signed road-minus-terrain height over the horizontal triangle intersection.
 * Both surfaces are affine within their triangles. Their height difference is
 * affine too, so its extrema occur at the clipped polygon's vertices, including
 * edge crossings that a road-vertex-only or fixed-interval sampler would miss.
 * null means no positive-area overlap, rather than a passing clearance check.
 */
export function measureTriangleClearance(road, terrain) {
  for (const triangle of [road, terrain]) {
    if (!Array.isArray(triangle) || triangle.length !== 3 || Array.from(triangle).some(p => !Array.isArray(p) || p.length !== 3 || !Array.from(p).every(Number.isFinite))
      || Math.abs(side(...triangle)) < 1e-12) throw new Error('Expected a finite, nondegenerate XZ triangle');
  }
  const polygon = clip(road, terrain), overlapArea = area(polygon);
  if (overlapArea < 1e-10) return null;
  let minimumClearance = Infinity, maximumClearance = -Infinity, worst;
  for (const p of polygon) {
    const roadY = height(road, p), terrainY = height(terrain, p), clearance = roadY - terrainY;
    if (clearance < minimumClearance) { minimumClearance = clearance; worst = {x: p[0], z: p[2], roadY, terrainY}; }
    maximumClearance = Math.max(maximumClearance, clearance);
  }
  return {area: overlapArea, minimumClearance, maximumClearance, worst};
}

export function auditRoadTerrain() {
  const scene = new Scene(), tiles = new Map();
  const indices = Object.fromEntries([1, 2, 4].map(step => [step, tileIndices(SEGMENTS, step)]));
  const toleranceMetres = .001;
  try {
    // Houses consume random values, but roads use no RNG. Running buildVillages
    // alone gives the actual road mesh without emulating canvas, PMREM or WebGL.
    buildVillages(scene);
    // Bridge decks are separate meshes over water; the audit is of the ribbons on the ground.
    const meshes = scene.children.filter(mesh => mesh.isMesh && !mesh.isInstancedMesh && mesh.name === 'roads');
    if (meshes.length !== 1) throw new Error('Expected exactly one road mesh');
    const roads = meshes[0].geometry, positions = roads.attributes.position;
    function tile(tx, tz) {
      const key = tz * WORLD.tiles + tx;
      if (!tiles.has(key)) {
        const full = tileGeometry(tx, tz, 1), coarse = tileGeometry(tx, tz, COARSE_STEP);
        tiles.set(key, full);
        try {
          // A distant tile can use a compact coarse mesh or the full mesh's
          // stride-4 indices. Check that both produce identical stored vertices.
          const a = full.attributes.position, b = coarse.attributes.position;
          for (let j = 0; j <= SEGMENTS / COARSE_STEP; j++) for (let i = 0; i <= SEGMENTS / COARSE_STEP; i++) {
            const x = point(a, j * COARSE_STEP * (SEGMENTS + 1) + i * COARSE_STEP);
            const y = point(b, j * (SEGMENTS / COARSE_STEP + 1) + i);
            if (x.some((v, k) => v !== y[k])) throw new Error('Compact and full stride-4 terrain differ');
          }
        } finally { coarse.setIndex(null); coarse.dispose(); }
      }
      return tiles.get(key);
    }
    const levels = [];
    for (const step of [1, 2, 4]) {
      const result = {step, triangles: 0, buriedTriangles: 0, overlapPolygons: 0,
        minimumClearance: Infinity, maximumClearance: -Infinity, maximumAreaError: 0, worst: null};
      for (let r = 0; r < roads.index.count; r += 3) {
        const road = [0, 1, 2].map(k => point(positions, roads.index.getX(r + k)));
        const minX = Math.min(...road.map(p => p[0])), maxX = Math.max(...road.map(p => p[0]));
        const minZ = Math.min(...road.map(p => p[2])), maxZ = Math.max(...road.map(p => p[2]));
        let coverage = 0, minimum = Infinity;
        const tx0 = Math.max(0, Math.floor((minX - WORLD.minX) / WORLD.tileSize)), tx1 = Math.min(WORLD.tiles - 1, Math.floor((maxX - WORLD.minX) / WORLD.tileSize));
        const tz0 = Math.max(0, Math.floor((minZ - WORLD.minZ) / WORLD.tileSize)), tz1 = Math.min(WORLD.tiles - 1, Math.floor((maxZ - WORLD.minZ) / WORLD.tileSize));
        for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) {
          const p = tile(tx, tz).attributes.position, index = indices[step], count = SEGMENTS / step, spacing = WORLD.tileSize / count;
          const left = WORLD.minX + tx * WORLD.tileSize, top = WORLD.minZ + tz * WORLD.tileSize;
          // Include a neighboring cell around the ideal-grid bounds to account
          // for Float32 rounding. Clip using the actual stored coordinates.
          const i0 = Math.max(0, Math.floor((minX - left) / spacing) - 1), i1 = Math.min(count - 1, Math.floor((maxX - left) / spacing) + 1);
          const j0 = Math.max(0, Math.floor((minZ - top) / spacing) - 1), j1 = Math.min(count - 1, Math.floor((maxZ - top) / spacing) + 1);
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = 0; k < 6; k += 3) {
            const offset = (j * count + i) * 6 + k, terrain = [0, 1, 2].map(n => point(p, index.getX(offset + n)));
            const overlap = measureTriangleClearance(road, terrain);
            if (!overlap) continue;
            coverage += overlap.area; result.overlapPolygons++;
            minimum = Math.min(minimum, overlap.minimumClearance);
            result.maximumClearance = Math.max(result.maximumClearance, overlap.maximumClearance);
            if (overlap.minimumClearance < result.minimumClearance) {
              result.minimumClearance = overlap.minimumClearance;
              result.worst = {roadTriangle: r / 3, tx, tz, terrainOffset: offset, ...overlap.worst, road, terrain};
            }
          }
        }
        const error = Math.abs(coverage - area(road));
        if (!Number.isFinite(minimum) || error > .001) throw new Error(`Incomplete terrain coverage of road triangle ${r / 3}: area error ${error}`);
        result.maximumAreaError = Math.max(result.maximumAreaError, error);
        result.triangles++;
        if (minimum < -toleranceMetres) result.buriedTriangles++;
      }
      if (!result.triangles) throw new Error('No road triangles checked');
      levels.push(result);
    }
    return {backend: numerics() ? 'webassembly' : 'javascript', passed: levels.every(r => r.buriedTriangles === 0),
      toleranceMetres, roadVertices: positions.count, roadTriangles: roads.index.count / 3, tilesBuilt: tiles.size, levels};
  } finally {
    for (const geometry of tiles.values()) { geometry.setIndex(null); geometry.dispose(); }
    scene.traverse(mesh => {
      mesh.geometry?.dispose(); mesh.material?.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
    });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = auditRoadTerrain();
  console.log(JSON.stringify(result, null, 2));
  // This is a diagnostic of existing scenery, not an unconditional CI gate.
  // Keep existing penetration explicit instead of treating execution as success.
  if (!result.passed) process.exitCode = 1;
}
