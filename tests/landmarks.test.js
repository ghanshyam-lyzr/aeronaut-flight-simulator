import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Box3, Vector3, Matrix4 } from 'three';
import { STRUCTURES, CHURCHES, CHURCH, LIGHT, lampLevel, churchGround, onLandmark } from '../src/landmarks.js';
import { buildLandmarks, HARBOUR } from '../src/landmark-scenery.js';
import { buildVillages, groundHeight, outerTrees } from '../src/world.js';
import { WORLD } from '../src/regions.js';
import { VILLAGES, WATER_LEVEL, AIRPORT_SITES, regionAt } from '../src/regions.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';
import { mapPlaces } from '../src/navigation.js';

const clearOfFields = (x, z) => [...AIRPORTS, ...AIRPORT_SITES].every(a => !inProtectedArea(a, x, z));

test('every lighthouse and the castle stands on dry ground in its region, clear of runways and approaches', () => {
  for (const s of STRUCTURES) {
    assert.equal(regionAt(s.x, s.z).id, s.region, s.name);
    assert.ok(groundHeight(s.x, s.z) > WATER_LEVEL + 1, `${s.name} is on land`);
    assert.ok(clearOfFields(s.x, s.z), `${s.name} is clear of every field`);
    assert.ok(s.height < 45, `${s.name} stays low`);
  }
  assert.equal(new Set(STRUCTURES.map(s => s.name)).size, STRUCTURES.length);
});

test('a lighthouse stands by open water', () => {
  for (const s of STRUCTURES.filter(s => s.type === 'lighthouse')) {
    let water = false;
    for (let a = 0; a < 32 && !water; a++) for (const r of [100, 200, 300, 400]) water ||= groundHeight(s.x + Math.cos(a / 5.1) * r, s.z + Math.sin(a / 5.1) * r) < WATER_LEVEL;
    assert.ok(water, `${s.name} looks over water within 400 m`);
  }
});

test("Aurin's harbour: quay on the shore, basin and moorings afloat", () => {
  const s = STRUCTURES.find(s => s.type === 'harbour');
  // Runway-style local frame: `out` along the heading, `across` to its right.
  const at = (across, out) => [s.x + Math.sin(s.heading) * out + Math.cos(s.heading) * across, s.z - Math.cos(s.heading) * out + Math.sin(s.heading) * across];
  assert.ok(groundHeight(...at(0, HARBOUR.quay[0])) > WATER_LEVEL, 'the quay backs onto dry land');
  assert.ok(groundHeight(...at(0, HARBOUR.quay[1] + 20)) < WATER_LEVEL, 'and fronts the water');
  for (const x of HARBOUR.pontoons) for (let o = HARBOUR.moorings[0]; o <= HARBOUR.moorings[1]; o += 16) for (const side of [-1, 1])
    // A hull draws 0.1 m below the waterline; the bed lies at least half a metre under it.
    assert.ok(groundHeight(...at(x + side * 9, o)) < WATER_LEVEL - .6, `boat at ${x + side * 9}, ${o} floats`);
  for (const [across, out] of [[-HARBOUR.half, HARBOUR.reach[0]], [HARBOUR.half, HARBOUR.reach[1]]]) assert.ok(groundHeight(...at(across, out)) < WATER_LEVEL - 5, 'breakwater heads stand in open water');
});

test('nearly every village has one church, near its centre on flat dry ground', () => {
  assert.ok(CHURCHES.length >= VILLAGES.length - 3, `${CHURCHES.length} of ${VILLAGES.length}`);
  assert.equal(new Set(CHURCHES.map(c => c.village)).size, CHURCHES.length);
  for (const c of CHURCHES) {
    const [x, z, spread] = VILLAGES[c.village];
    assert.ok(Math.hypot(c.x - x, c.z - z) <= spread * .4 + 1e-6, `church ${c.village} is in its village`);
    assert.ok(churchGround(c.x, c.z), `church ${c.village} ground`);
    assert.ok(clearOfFields(c.x, c.z), `church ${c.village} is clear of every field`);
  }
});

test('no house is built on a church', () => {
  const scene = new Scene();
  try {
    buildVillages(scene);
    const bodies = scene.children.find(m => m.isInstancedMesh), matrix = new Matrix4(), p = new Vector3();
    assert.ok(bodies.count > 500);
    for (let i = 0; i < bodies.count; i++) {
      bodies.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
      for (const c of CHURCHES) assert.ok(Math.hypot(p.x - c.x, p.z - c.z) >= CHURCH.clear, `house ${i} by church ${c.village}`);
    }
  } finally { scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
});

test('no tree grows through a church or a lighthouse beyond the Divide', () => {
  const cell = v => Math.floor((v - WORLD.minX) / WORLD.tileSize);
  const outer = [...CHURCHES.filter(c => c.outer), ...STRUCTURES.filter(s => Math.max(Math.abs(s.x), Math.abs(s.z)) > 35200)];
  const cells = new Set(outer.map(p => `${cell(p.x)},${cell(p.z)}`));
  for (const key of cells) {
    const [i, j] = key.split(',').map(Number);
    for (const [x, , z] of outerTrees(i, j)) assert.ok(!onLandmark(x, z), `tree at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (const s of STRUCTURES) assert.ok(onLandmark(s.x, s.z));
  for (const c of CHURCHES) assert.ok(onLandmark(c.x + 10, c.z - 10));
});

test('lighthouse lamps flash in groups, then stay dark until the next period', () => {
  let flashes = 0, lit = false, dark = 0;
  for (let t = 0; t < LIGHT.period; t += .01) {
    const level = lampLevel(t);
    assert.ok(level >= 0 && level <= 1);
    if (level > .05 && !lit) flashes++;
    lit = level > .05; if (!level) dark += .01;
  }
  assert.equal(flashes, LIGHT.flashes);
  assert.ok(dark > LIGHT.period / 2, 'mostly dark between groups');
  assert.equal(lampLevel(1.2, 0), lampLevel(1.2 + LIGHT.period * 3, 0));
  assert.notEqual(lampLevel(.17, 0), lampLevel(.17, 1.37), 'neighbouring lighthouses keep their own rhythm');
});

test('the scenery stands on its ground, stays low, and costs a handful of draws', () => {
  const scene = new Scene(), built = buildLandmarks(scene);
  try {
    const meshes = []; built.group.traverse(m => { if (m.isMesh) meshes.push(m); });
    assert.ok(meshes.length <= 20, `${meshes.length} draws`);
    assert.equal(built.lamps.length, STRUCTURES.filter(s => s.type === 'lighthouse').length);
    // Each lamp sits atop its tower.
    for (const [i, s] of STRUCTURES.filter(s => s.type === 'lighthouse').entries()) {
      const lamp = built.lamps[i], ground = groundHeight(s.x, s.z);
      assert.ok(lamp.y - ground > 18 && lamp.y - ground < s.height + 6, `${s.name} lamp ${(lamp.y - ground).toFixed(1)} m up`);
    }
    // Every static part's extent near each structure lies between its footing and its height.
    const merged = meshes.filter(m => !m.isInstancedMesh && m.geometry.attributes.position.count > 200);
    for (const s of STRUCTURES) {
      const box = new Box3(), p = new Vector3();
      for (const m of merged) {
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); if (Math.hypot(p.x - s.x, p.z - s.z) < 60) box.expandByPoint(p); }
      }
      const ground = groundHeight(s.x, s.z);
      assert.ok(box.max.y - ground < 45, `${s.name} top ${(box.max.y - ground).toFixed(1)} m`);
      assert.ok(box.max.y - ground > 20, `${s.name} rises`);
    }
    // Churches: every nave and tower reaches down into the ground and spires stay low.
    const towers = meshes.filter(m => m.isInstancedMesh)[2], spires = meshes.filter(m => m.isInstancedMesh)[4], matrix = new Matrix4(), p = new Vector3();
    assert.equal(towers.count, CHURCHES.length);
    CHURCHES.forEach((c, i) => {
      towers.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
      assert.ok(p.y < groundHeight(p.x, p.z) - 1, `church ${c.village} tower is footed`);
      spires.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
      assert.ok(p.y + 15 - c.y < CHURCH.height, `church ${c.village} spire`);
    });
    built.update(.1);
    assert.ok(built.group.children.some(m => m.material?.opacity > 0), 'a lamp flashes');
  } finally { scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
});

test('the map names the lighthouses and the castle', () => {
  const names = mapPlaces().map(p => p.name);
  for (const s of STRUCTURES) assert.ok(names.includes(s.name), s.name);
});
