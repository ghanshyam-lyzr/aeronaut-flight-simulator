import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildHouses, houseLook, regionStyle, kitMaterials } from '../src/house-kit.js';
import { hamlets, farmsteads, villageStreets } from '../src/world.js';
import { groundHeight } from '../src/terrain.js';

const street = villageStreets().flatMap(s => s.houses).map(o => ({ x: o.x, z: o.z, base: o.base, top: o.top, w: o.w, d: o.d, rot: Math.PI / 2 - o.angle, kind: 'house', look: o.look }));
const hamlet = hamlets().flatMap(h => h.houses).map(o => ({ x: o.x, z: o.z, base: o.base, top: o.top, w: o.d, d: o.w, rot: -o.angle, kind: 'house', look: o.look }));
const farm = farmsteads().flatMap(f => f.parts.filter(p => p.kind !== 'silo').map(p => ({ x: p.x, z: p.z, base: p.base, top: p.top, w: p.w, d: p.d, rot: Math.PI / 2 - f.angle, kind: p.kind, look: .3 })));

test('each region builds its own way: chalets in the alpine valleys, stone on the plateau and highlands, render in the lowlands', () => {
  assert.equal(regionStyle(-22400, 2600), 'alpine'); assert.equal(regionStyle(1650, -1500), 'alpine'); assert.equal(regionStyle(14000, -46800), 'alpine');
  assert.equal(regionStyle(23800, 3800), 'stone'); assert.equal(regionStyle(-47000, -15500), 'stone');
  assert.equal(regionStyle(51200, -6000), 'render'); assert.equal(regionStyle(4000, 44200), 'render'); assert.equal(regionStyle(-9200, 19800), 'render');
  const chalet = houseLook({ x: -22400, z: 2600, kind: 'house', look: .5 }), stone = houseLook({ x: 23800, z: 3800, kind: 'house', look: .5 }), render = houseLook({ x: 51200, z: -6000, kind: 'house', look: .5 });
  assert.equal(chalet.kit, 'timber'); assert.ok(chalet.plinth && chalet.balcony && chalet.eaves > 1.25 && chalet.pitch < .45, 'a chalet: timber on a plinth, a balcony, deep low eaves');
  assert.equal(stone.kit, 'stone'); assert.ok(!stone.balcony && stone.pitch > .55, 'a stone farmhouse under a steep slate roof');
  assert.equal(render.kit, 'render'); assert.ok(!render.plinth && !render.balcony);
  assert.equal(houseLook({ x: 0, z: 0, kind: 'barn', look: .2 }).kit, 'timber'); assert.equal(houseLook({ x: 0, z: 0, kind: 'shed', look: .2 }).kit, 'shed');
  // The same house looks the same every time, and its neighbours differ.
  assert.deepEqual(houseLook(street[0]).wall.toArray(), houseLook(street[0]).wall.toArray());
  assert.ok(new Set(street.slice(0, 200).map(h => houseLook(h).wall.getHex())).size > 20, 'walls vary from house to house');
});

test('a thousand houses are a handful of instanced draws, every wall with its window repeats', () => {
  const materials = kitMaterials();
  for (const [name, list] of [['village streets', street], ['hamlets', hamlet], ['farmsteads', farm]]) {
    const group = buildHouses(name, list, materials), meshes = []; group.traverse(m => { if (m.isInstancedMesh) meshes.push(m); });
    assert.ok(meshes.length >= 4 && meshes.length <= 8, `${name}: ${meshes.length} draws`);
    const part = p => meshes.filter(m => m.userData.part === p), walls = part('walls'), count = p => part(p).reduce((n, m) => n + m.count, 0);
    assert.equal(count('walls'), list.length, `${name}: every house has walls`);
    assert.equal(count('roof'), list.length, `${name}: every house has a roof, gable or hipped`);
    if (name !== 'farmsteads') assert.ok(part('roof').length === 2, `${name}: some roofs are hipped`);
    assert.equal(count('chimney'), list.filter(h => h.kind === 'house').length, `${name}: every house (not barn or shed) has a chimney`);
    for (const m of walls) { const f = m.geometry.getAttribute('facade'); for (let i = 0; i < m.count; i++) assert.ok(f.getX(i) >= 1 && f.getY(i) >= 1 && f.getZ(i) >= 1); }
    // Roofs carry the covering atlas (three tiles high) with their own repeats per instance.
    for (const m of part('roof')) { assert.ok(m.material.map && m.material.map.image.height === 192, `${name}: roofs textured`); const f = m.geometry.getAttribute('facade'); assert.ok(f && f.itemSize === 3); for (let i = 0; i < m.count; i++) assert.ok(f.getX(i) >= 1 && f.getY(i) >= 1 && f.getZ(i) >= 0 && f.getZ(i) <= 2); }
    // The houses' tiles are two high: a door on the ground floor, shutters above; a shed's is one.
    for (const m of walls) assert.ok(m.material.map && m.material.map.image.width === 64 && m.material.map.image.height === (m.material === materials.shed ? 64 : 128), `${name}: ${m.name} textured`);
  }
  // Chalets alone carry balconies and plinths: the alpine hamlets have them, a lowland village street has none.
  const alpine = hamlet.filter(h => regionStyle(h.x, h.z) === 'alpine'), lowland = street.filter(h => regionStyle(h.x, h.z) === 'render');
  assert.ok(alpine.length > 50 && lowland.length > 50);
  const count = (list, geometryTest) => { const g = buildHouses('x', list, materials), out = []; g.traverse(m => { if (m.isInstancedMesh && geometryTest(m)) out.push(m.count); }); return out.reduce((a, b) => a + b, 0); };
  const plinths = m => !m.geometry.getAttribute('facade') && m.material === materials.plinth;
  assert.equal(count(alpine, plinths), alpine.length); assert.equal(count(lowland, plinths), 0);
});

test('every kit house stands on its ground, roof over walls', () => {
  const materials = kitMaterials(), group = buildHouses('hamlets', hamlet, materials), matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  group.traverse(m => {
    if (!m.isInstancedMesh || m.userData.part !== 'walls') return;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix); matrix.decompose(p, q, s);
      const g = groundHeight(p.x, p.z);
      assert.ok(p.y < g && p.y > g - 4 && s.y > 4 && s.y < 20 && p.y + s.y > g + 4, `house ${i} floats or sinks`);
    }
  });
});
