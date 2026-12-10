import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NIGHT_LIGHTS, buildingLights, streetLights, litPlaces, createNightLights } from '../src/night-lights.js';
import { LIT, setLit } from '../src/lighting.js';

/** An instanced wall mesh like house-kit.js's: a unit box on its base, each instance scaled to its building. */
function walls(buildings) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial(), buildings.length), d = new THREE.Object3D();
  buildings.forEach(([x, z, w, h, depth, rot = 0], i) => { d.position.set(x, 100, z); d.rotation.set(0, rot, 0); d.scale.set(w, h, depth); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); });
  return mesh;
}

test('a share of the buildings light their windows, just outside their long faces', () => {
  const list = Array.from({ length: 400 }, (_, i) => [i * 37.3 % 900, Math.floor(i / 20) * 41.7, 12, 7, 9]);
  const { positions, tints, sizes } = buildingLights([walls(list)]);
  assert.equal(positions.length, tints.length); assert.equal(sizes.length, positions.length / 3);
  const lit = new Set();
  for (let k = 0; k < positions.length; k += 3) {
    const [x, y, z] = positions.slice(k, k + 3);
    const b = list.find(([bx, bz]) => Math.abs(x - bx) <= 6 && Math.abs(Math.abs(z - bz) - 4.75) < .01);
    assert.ok(b, `light ${x},${z} sits on a long face`);
    assert.ok(y > 100 && y < 107, 'at window height');
    lit.add(b);
  }
  const share = lit.size / list.length;
  assert.ok(share > NIGHT_LIGHTS.lit - .15 && share < NIGHT_LIGHTS.lit + .15, `share ${share}`);
});

test('taller and wider buildings carry more lights; a turned building keeps them on its faces', () => {
  const small = buildingLights([walls([[0, 0, 8, 6, 8]])], { lit: 1 }).positions.length;
  const block = buildingLights([walls([[0, 0, 40, 24, 12]])], { lit: 1 }).positions.length;
  assert.ok(block > small * 4, `${block} vs ${small}`);
  const turned = buildingLights([walls([[0, 0, 10, 6, 6, Math.PI / 2]])], { lit: 1 }).positions;
  for (let k = 0; k < turned.length; k += 3) assert.ok(Math.abs(Math.abs(turned[k]) - 3.25) < .01 && Math.abs(turned[k + 2]) <= 5, 'faces turned with the house');
});

test('street lights line the roads near lit places, evenly spaced, above the ground', () => {
  const road = [[0, 0], [1000, 0], [1000, 1000]];
  const near = (x, z) => z < 1;
  const { positions } = streetLights([road], near, () => 50, { spacing: 40 });
  const xs = []; for (let k = 0; k < positions.length; k += 3) { xs.push(positions[k]); assert.equal(positions[k + 1], 50 + NIGHT_LIGHTS.streetHeight); assert.ok(positions[k + 2] < 1); }
  assert.equal(xs.length, 26, 'every 40 m along the lit stretch, 0 to 1000');
  for (let i = 1; i < xs.length; i++) assert.ok(Math.abs(xs[i] - xs[i - 1] - 40) < 1e-6);
  const near2 = litPlaces([500, 10, 500], 300);
  assert.ok(near2(500, 700) && !near2(500, 2000));
});

test('the lights show only while the towns are lit', () => {
  const scene = new THREE.Scene(), lights = createNightLights(scene, { positions: [0, 0, 0, 5, 0, 5], tints: [1, 1, 1, 1, 1, 1], sizes: [2, 2] }, LIT);
  assert.equal(lights.count, 2);
  setLit(0); lights.update(); assert.equal(lights.points.visible, false);
  setLit(1); lights.update(); assert.equal(lights.points.visible, true);
  assert.equal(lights.points.material.blending, THREE.AdditiveBlending);
  setLit(0);
});
