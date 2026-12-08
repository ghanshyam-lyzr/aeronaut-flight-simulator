import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3, Scene, Plane } from 'three';
import { measureTriangleClearance } from '../scripts/audit-road-terrain.js';
import { buildVillages, tileGeometry, tileIndices, SEGMENTS } from '../src/world.js';

const flat = [[0, 0, 0], [10, 0, 0], [0, 0, 10]];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('measures signed clearance on parallel flat and sloped surfaces in either winding', () => {
  for (const slope of [false, true]) for (const gap of [-2, 0, 1.1]) {
    const terrain = flat.map(([x, , z]) => [x, slope ? x * 2 - z * 3 : 0, z]);
    const road = terrain.map(([x, y, z]) => [x, y + gap, z]);
    for (const a of [road, [...road].reverse()]) for (const b of [terrain, [...terrain].reverse()]) {
      const result = measureTriangleClearance(a, b);
      close(result.area, 50); close(result.minimumClearance, gap); close(result.maximumClearance, gap);
    }
  }
});

test('finds an extremum at an edge crossing when no road vertex is inside the terrain triangle', () => {
  // Road height is x+z, terrain height is zero. Intersection vertices are
  // (1,0), (2,0), (3,1), (1,3); none is an original road vertex.
  const road = [[0, 0, 0], [4, 4, 0], [0, 4, 4]];
  const terrain = [[1, 0, -1], [5, 0, 3], [1, 0, 3]];
  const result = measureTriangleClearance(road, terrain);
  close(result.area, 3.5); close(result.minimumClearance, 1); close(result.maximumClearance, 4);
  close(result.worst.x, 1); close(result.worst.z, 0);
  const buried = measureTriangleClearance(road.map(([x, y, z]) => [x, y - 1.5, z]), terrain);
  close(buried.minimumClearance, -.5);
});

test('does not confuse disjoint or boundary-only contact with positive-area coverage', () => {
  assert.equal(measureTriangleClearance(flat, flat.map(([x, y, z]) => [x + 20, y, z])), null);
  assert.equal(measureTriangleClearance(flat, [[0, 0, 0], [-10, 0, 0], [0, 0, -10]]), null);
  assert.equal(measureTriangleClearance(flat, [[0, 0, 0], [10, 0, 0], [0, 0, -10]]), null);
});

test('retains clearance under large world translations and handles a narrow overlap', () => {
  const road = [[0, 1, 0], [10, 1, 0], [0, 1, 10]];
  const terrain = [[9.999, 0, -1], [11, 0, 0], [9.999, 0, 1]];
  for (const offset of [0, 60000]) {
    const translate = t => t.map(([x, y, z]) => [x + offset, y + 4000, z - offset]);
    const result = measureTriangleClearance(translate(road), translate(terrain));
    close(result.area, .0000005); close(result.minimumClearance, 1); close(result.maximumClearance, 1);
  }
});

test('rejects malformed, nonfinite and vertically degenerate triangles', () => {
  for (const invalid of [null, [], new Array(3), [[0, 0, 0]], [[0, 0, 0], [1, Infinity, 0], [0, 0, 1]],
    [[0, 0, 0], [1, NaN, 0], [0, 0, 1]], [[0, 0, 0], new Array(3), [0, 0, 1]],
    [[0, 0, 0], [0, 1, 0], [1, 2, 0]], [[0, 0], [1, 0, 0], [0, 0, 1]]]) {
    assert.throws(() => measureTriangleClearance(invalid, flat), /finite, nondegenerate/);
    assert.throws(() => measureTriangleClearance(flat, invalid), /finite, nondegenerate/);
  }
});

test('clipped clearance agrees with independent Three ray intersections', () => {
  const road = [[-2, 2, -1], [5, -1, 0], [0, 4, 6]], terrain = [[-1, 1, -2], [6, 3, 2], [-2, -2, 5]];
  const material = new MeshBasicMaterial({side: DoubleSide});
  const meshes = [road, terrain].map(t => new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(t.flat(), 3)), material));
  const result = measureTriangleClearance(road, terrain), ray = new Raycaster();
  let samples = 0, min = Infinity, max = -Infinity;
  try {
    for (let z = -2; z <= 6; z += .04) for (let x = -2; x <= 6; x += .04) {
      ray.set(new Vector3(x, 100, z), new Vector3(0, -1, 0));
      const hits = meshes.map(mesh => ray.intersectObject(mesh, false)[0]);
      if (hits.some(hit => !hit)) continue;
      const clearance = hits[0].point.y - hits[1].point.y;
      assert.ok(clearance >= result.minimumClearance - 1e-8 && clearance <= result.maximumClearance + 1e-8);
      min = Math.min(min, clearance); max = Math.max(max, clearance); samples++;
    }
    assert.ok(samples > 1000);
    assert.ok(min - result.minimumClearance < .05 && result.maximumClearance - max < .05);
  } finally { meshes.forEach(m => m.geometry.dispose()); material.dispose(); }
});

test('actual full-detail road/terrain clearance agrees with independent Three planes', () => {
  const scene = new Scene(), terrain = tileGeometry(7, 2, 1);
  try {
    buildVillages(scene);
    const roads = scene.children.find(m => !m.isInstancedMesh).geometry;
    const triangle = (geometry, offset) => [0, 1, 2].map(k => {
      const i = geometry.index.getX(offset + k), p = geometry.attributes.position;
      return [p.getX(i), p.getY(i), p.getZ(i)];
    });
    assert.deepEqual([...tileIndices(SEGMENTS, 1).array], [...terrain.index.array]);
    const roadTriangle = triangle(roads, 5775 * 3), terrainTriangle = triangle(terrain, 28527);
    const result = measureTriangleClearance(roadTriangle, terrainTriangle);
    const planeHeight = t => {
      const plane = new Plane().setFromCoplanarPoints(...t.map(p => new Vector3(...p)));
      return -(plane.normal.x * result.worst.x + plane.normal.z * result.worst.z + plane.constant) / plane.normal.y;
    };
    close(result.minimumClearance, planeHeight(roadTriangle) - planeHeight(terrainTriangle));
    assert.ok(result.area > 0);
  } finally {
    terrain.setIndex(null); terrain.dispose();
    scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); });
  }
});
