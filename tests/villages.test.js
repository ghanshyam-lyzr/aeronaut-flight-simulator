import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { villageSquares, onSquare, quays, villageCharacter, villageName, SQUARE, QUAY, CHARACTER } from '../src/villages.js';
import { buildVillageCharacter } from '../src/village-scenery.js';
import { shoreHamlets, nearestShore, SHORE } from '../src/shore-hamlets.js';
import { buildVillages, villageStreets, STREETS } from '../src/world.js';
import { groundHeight } from '../src/terrain.js';
import { VILLAGES, WATER_LEVEL } from '../src/regions.js';
import { CHURCHES, CHURCH } from '../src/landmarks.js';
import { inCity } from '../src/city.js';

const squares = villageSquares(), list = quays();

test('nearly every village has a square beside its church, on level dry ground, with trees and lamps', () => {
  const outside = VILLAGES.filter(([x, z]) => !inCity(x, z)).length;
  assert.ok(squares.length >= outside - 4, `${squares.length} squares for ${outside} villages`);
  assert.equal(new Set(squares.map(s => s.village)).size, squares.length);
  assert.ok(squares.some(s => s.kind === 'fountain') && squares.some(s => s.kind === 'memorial'));
  for (const s of squares) {
    assert.ok(!inCity(s.x, s.z) && s.radius >= 16 && s.radius <= SQUARE.radius);
    const heights = [groundHeight(s.x, s.z)];
    for (let a = 0; a < 8; a++) heights.push(groundHeight(s.x + Math.cos(a * Math.PI / 4) * s.radius, s.z + Math.sin(a * Math.PI / 4) * s.radius));
    assert.ok(Math.min(...heights) >= 28 && Math.max(...heights) - Math.min(...heights) <= SQUARE.flat * 2.5, `square ${s.village} on a slope or in the water`);
    assert.ok(Math.abs(s.y - heights.reduce((a, b) => a + b) / heights.length) < 1e-9);
    const church = CHURCHES.find(c => c.village === s.village);
    assert.equal(s.church, church ?? null);
    if (church) assert.ok(Math.hypot(church.x - s.x, church.z - s.z) >= s.radius + 20, `square ${s.village} over its church`);
    assert.equal(s.trees.length, SQUARE.trees); assert.equal(s.lamps.length, SQUARE.lamps);
    for (const [x, z] of s.trees) assert.ok(Math.hypot(x - s.x, z - s.z) > s.radius, 'trees stand off the paving');
    for (const [x, z] of s.lamps) assert.ok(Math.hypot(x - s.x, z - s.z) < s.radius, 'lamps stand on the paving');
  }
  assert.deepEqual(villageSquares(), squares);
});

test("Lake Azure's two villages have a quay on the shore, boats afloat off it, bollards and lamps on its deck", () => {
  assert.equal(list.length, QUAY.villages.length);
  for (const q of list) {
    const [dx, dz] = q.dir, [ax, az] = q.along;
    assert.ok(Math.abs(dx * ax + dz * az) < 1e-9 && Math.abs(Math.hypot(ax, az) - 1) < 1e-9);
    assert.ok(groundHeight(q.x, q.z) >= WATER_LEVEL + 1 && groundHeight(q.x, q.z) < WATER_LEVEL + 4, 'the wall stands at the water\'s edge');
    assert.ok(groundHeight(q.x - dx * 30, q.z - dz * 30) < WATER_LEVEL, 'open water off the quay');
    assert.ok(groundHeight(q.x + dx * 60, q.z + dz * 60) > WATER_LEVEL + 3, 'the village\'s land behind it');
    assert.ok(q.deck >= WATER_LEVEL + 1.5 && q.deck <= WATER_LEVEL + 5);
    assert.ok(q.boats.length >= 3 && q.bollards.length >= 10 && q.lamps.length >= 5 && q.trees.length >= 6, `quay ${q.village}: ${q.boats.length} boats, ${q.trees.length} trees`);
    for (const b of q.boats) assert.ok(groundHeight(b.x, b.z) < WATER_LEVEL - .5, `boat at ${b.x.toFixed(0)}, ${b.z.toFixed(0)} aground`);
    for (const [x, z] of [...q.bollards, ...q.lamps]) assert.ok(Math.abs((x - q.x) * dx + (z - q.z) * dz) < QUAY.width, 'on the quay');
    for (const [x, z] of q.trees) assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1, 'trees on dry ground');
    const [cx, cz] = VILLAGES[q.village];
    assert.ok(Math.hypot(cx - q.x, cz - q.z) < 400, 'the quay is the village\'s own');
  }
  assert.deepEqual(quays(), list);
});

test('no house stands on a square, and each village\'s main street is wider and fronted by shops', () => {
  for (const s of squares) assert.ok(onSquare(s.x, s.z) && !onSquare(s.x + s.radius + 40, s.z + s.radius + 40));
  const streets = villageStreets(squares.map(s => ({ x: s.x, z: s.z, w: s.radius * 2 + 10, d: s.radius * 2 + 10 })));
  for (const street of streets) for (const o of street.houses) assert.ok(!onSquare(o.x, o.z, 2), `street house on a square at ${o.x.toFixed(0)}, ${o.z.toFixed(0)}`);
  const mains = streets.filter(s => s.main);
  assert.ok(mains.length >= VILLAGES.length - 2, 'one main street per village');
  const shops = mains.flatMap(s => s.houses.filter(h => h.shop)), others = streets.flatMap(s => s.houses.filter(h => !h.shop));
  assert.ok(shops.length > 100 && others.length > shops.length, `${shops.length} shops`);
  for (const h of shops) assert.ok(h.top - groundHeight(h.x, h.z) > 9, 'shops are three storeys');
  assert.ok(STREETS.main > STREETS.width);
  // Built, the squares keep the villages' own houses off as well.
  const scene = new THREE.Scene();
  try {
    buildVillages(scene);
    const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
    for (const name of ['villages', 'village streets']) scene.children.find(o => o.name === name).traverse(m => {
      if (!m.isInstancedMesh || !m.geometry.getAttribute('facade')) return;
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix); for (const s of squares) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > s.radius + 1, `${name} house on square ${s.village}`); }
    });
  } finally { scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
});

test('the squares and quays are a dozen draws, the boats and lamps instanced', () => {
  const scene = new THREE.Scene(), group = buildVillageCharacter(scene), meshes = [];
  group.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length <= 20, `${meshes.length} draws`);
  const by = name => meshes.find(m => m.name === name);
  assert.equal(by('village squares').count, squares.length);
  assert.equal(by('moored boats').count, list.reduce((n, q) => n + q.boats.length, 0) + shoreHamlets().reduce((n, h) => n + h.boats.length, 0));
  assert.equal(by('quay bollards').count, list.reduce((n, q) => n + q.bollards.length, 0));
  assert.equal(by('village lamps').count, squares.length * SQUARE.lamps + list.reduce((n, q) => n + q.lamps.length, 0));
  assert.ok(meshes.filter(m => m.name === 'village landmarks').length >= 3, 'fountains, memorials and quays merged by material');
});

test('each village has a character of its own: a market hall, a walled churchyard with yews, or a boathouse and jetty by the lake', () => {
  const list = villageCharacter(), kinds = Object.fromEntries(['market', 'churchyard', 'lakeside', 'plain'].map(k => [k, list.filter(v => v.kind === k)]));
  assert.ok(list.length >= VILLAGES.length - 1 && new Set(list.map(v => v.village)).size === list.length);
  assert.ok(kinds.market.length >= 5 && kinds.churchyard.length >= 3 && kinds.lakeside.length === QUAY.villages.length, JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k, l]) => [k, l.length]))));
  for (const v of list) {
    assert.ok(v.name.length > 2 && v.name === villageName(v.village));
    assert.ok(!inCity(...VILLAGES[v.village]));
    const square = squares.find(s => s.village === v.village);
    if (square) {
      assert.equal(v.benches.length, CHARACTER.benches);
      for (const b of v.benches) assert.ok(Math.hypot(b.x - square.x, b.z - square.z) < square.radius - 2, 'benches on the square');
      if (v.shelter) assert.ok(Math.hypot(v.shelter.x - square.x, v.shelter.z - square.z) > square.radius && Math.hypot(v.shelter.x - square.x, v.shelter.z - square.z) < square.radius + 8, 'the shelter at the rim');
    } else assert.ok(!v.hall && !v.benches.length && !v.shelter);
    if (v.hall) {
      assert.equal(v.kind, 'market');
      assert.ok(Math.hypot(v.hall.x - square.x, v.hall.z - square.z) > square.radius + 5, 'the hall beside the square, not on it');
      const spread = [0, 1, 2, 3].map(i => groundHeight(v.hall.x + Math.cos(i * Math.PI / 2) * 9, v.hall.z + Math.sin(i * Math.PI / 2) * 9));
      assert.ok(Math.max(...spread) - Math.min(...spread) <= 3.5 && Math.min(...spread) >= 28, 'the hall on level dry ground');
    }
    if (v.yard) {
      assert.equal(v.kind, 'churchyard');
      const church = CHURCHES.find(c => c.village === v.village);
      assert.ok(church && v.yard.x === church.x && v.yard.z === church.z && v.yard.radius === CHARACTER.yard);
      assert.equal(v.yard.yews.length, CHARACTER.yews);
      for (const [x, z] of v.yard.yews) assert.ok(Math.hypot(x - church.x, z - church.z) < v.yard.radius - 3, 'yews inside the wall');
      if (square) assert.ok(Math.hypot(square.x - church.x, square.z - church.z) > v.yard.radius + square.radius - 4, 'the wall clear of the square');
    }
    if (v.kind === 'lakeside') {
      const quay = list && quays().find(q => q.village === v.village);
      assert.ok(v.boathouse && quay && Math.hypot(v.boathouse.x - quay.x, v.boathouse.z - quay.z) > quay.length / 2, 'the boathouse past the quay\'s end');
      assert.ok(groundHeight(v.boathouse.x, v.boathouse.z) < quay.deck + 1 && groundHeight(v.boathouse.x, v.boathouse.z) > WATER_LEVEL - 1, 'the boathouse on the shore');
      if (v.jetty) {
        const [dx, dz] = v.jetty.dir, far = [v.jetty.x + dx * v.jetty.length, v.jetty.z + dz * v.jetty.length];
        assert.ok(groundHeight(v.jetty.x, v.jetty.z) < WATER_LEVEL + 2 && groundHeight(...far) < WATER_LEVEL, 'the jetty runs from the shore out over the water');
      }
    }
  }
  assert.deepEqual(villageCharacter(), list);
});

test('Port Serein and Bellarive have a shore hamlet on their nearest shore, with a jetty out to deep water', () => {
  const hamlets = shoreHamlets();
  assert.equal(hamlets.length, SHORE.villages.length);
  for (const h of hamlets) {
    const [cx, cz] = VILLAGES[h.village], [lx, lz] = h.dir, [dx, dz] = h.jetty.dir;
    assert.ok(groundHeight(h.x, h.z) <= WATER_LEVEL + 1.5 && groundHeight(h.x - lx * 60, h.z - lz * 60) <= WATER_LEVEL, 'the shore, with open water off it');
    assert.ok(Math.hypot(h.x - cx, h.z - cz) < SHORE.reach, 'the shore nearest the village');
    assert.ok(h.houses.length >= 5, `${h.houses.length} houses`);
    for (const o of h.houses) {
      assert.ok(groundHeight(o.x, o.z) >= WATER_LEVEL + 2 && o.base < groundHeight(o.x, o.z) && o.top - groundHeight(o.x, o.z) > 5, 'houses on dry ground');
      assert.ok((o.x - h.x) * lx + (o.z - h.z) * lz > 20, 'houses stand back from the shore');
    }
    assert.ok(Math.abs(dx + lx) < 1e-9 && Math.abs(dz + lz) < 1e-9, 'the jetty runs out from the shore');
    assert.ok(h.jetty.length >= SHORE.jetty[0] && h.jetty.length <= SHORE.jetty[1] + 2);
    const end = [h.jetty.x + dx * h.jetty.length, h.jetty.z + dz * h.jetty.length];
    assert.ok(groundHeight(...end) < WATER_LEVEL, 'the jetty ends over water');
    for (const b of h.boats) assert.ok(groundHeight(b.x, b.z) < WATER_LEVEL - 1, 'boats afloat');
  }
  assert.ok(hamlets.some(h => h.boats.length === 2), 'boats at the deeper jetty');
  const near = nearestShore(-1800, -3100);
  assert.ok(near && near.s < 200, 'the shore finder finds a lakeside village\'s own shore');
  assert.deepEqual(shoreHamlets(), hamlets);
});
