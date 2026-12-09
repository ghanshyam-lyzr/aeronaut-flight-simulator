import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CITY, SPARSE, cityPlan, cornersOf, district, urban, inCity, stationFrame } from '../src/city.js';
import { buildCity } from '../src/city-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { RAIL_ROUTES, CHURCHES } from '../src/landmarks.js';
import { VILLAGES } from '../src/regions.js';

const plan = cityPlan(), { buildings, streets } = plan;
const kinds = Object.fromEntries(['tower', 'office', 'flat', 'terrace', 'house', 'old', 'shed', 'chimney', 'tank'].map(k => [k, buildings.filter(b => b.kind === k)]));
const where = b => `${b.kind} at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`;

test('a city of thousands of buildings, the same every time', () => {
  assert.ok(buildings.length > 15000, `${buildings.length} buildings`);
  assert.ok(kinds.tower.length >= 30, `${kinds.tower.length} towers`);
  assert.ok(kinds.tower.filter(b => b.top - b.base >= 100).length >= 8, 'a skyline of 100 m towers');
  for (const [kind, min] of [['office', 150], ['flat', 2000], ['terrace', 3000], ['house', 2000], ['old', 600], ['shed', 60], ['chimney', 8], ['tank', 8]]) assert.ok(kinds[kind].length >= min, `${kinds[kind].length} ${kind}`);
  assert.ok(streets.length > 2000 && plan.trees.length > 1000 && plan.plazas.length === 2);
  const again = cityPlan();
  assert.equal(again.buildings.length, buildings.length);
  assert.deepEqual(again.buildings.slice(0, 200), buildings.slice(0, 200));
});

test('every building stands on dry, gentle ground, its footing under the lowest corner', () => {
  for (const b of buildings) {
    const g = groundHeight(b.x, b.z), corners = cornersOf(b).map(([x, z]) => groundHeight(x, z));
    assert.ok(g >= 30 && Math.min(...corners) >= 30, `${where(b)} by the water`);
    assert.ok(b.base <= Math.min(...corners) - 1 && b.base > Math.min(...corners) - 3, `${where(b)} floats or sinks`);
    assert.ok(Math.max(...corners) - Math.min(...corners) <= 5.01, `${where(b)} on a slope`);
    const height = b.top - g;
    assert.ok(height >= 6 && height <= 130, `${where(b)} is ${height.toFixed(0)} m tall`);
    assert.ok(b.w > 3 && b.d > 3 && b.floors >= 1 && b.bay > 0, `${where(b)} has no footprint`);
  }
});

test('the districts: towers in the core, flats about them, terraces beyond, houses thinning out, sheds on the estate', () => {
  const far = b => Math.hypot(b.x - CITY.x, b.z - CITY.z);
  for (const b of kinds.tower) assert.ok(far(b) < CITY.core * 1.3, `${where(b)} outside the core`);
  for (const b of kinds.flat) assert.ok(far(b) < CITY.dense * 1.3 && far(b) > CITY.core * .6, `${where(b)} outside the dense ring`);
  for (const b of kinds.house) assert.ok(far(b) > CITY.inner * .7 && far(b) < CITY.suburbs * 1.3, `${where(b)} outside the suburbs`);
  for (const b of kinds.old) assert.ok(Math.hypot(b.x - CITY.oldTown.x, b.z - CITY.oldTown.z) < CITY.oldTown.radius + 30, `${where(b)} outside the old town`);
  for (const b of [...kinds.shed, ...kinds.chimney, ...kinds.tank]) assert.equal(district(b.x, b.z), 'industry', `${where(b)} off the estate`);
  // The suburbs thin out: houses are densest nearest the inner ring.
  const near = kinds.house.filter(b => urban(b.x, b.z) > .7).length, edge = kinds.house.filter(b => urban(b.x, b.z) < .35).length;
  assert.ok(near > edge * 2, `${near} houses near the inner ring, ${edge} at the edge`);
  assert.equal(district(CITY.x, CITY.z), 'core'); assert.equal(district(CITY.oldTown.x, CITY.oldTown.z), 'oldtown');
  assert.equal(district(CITY.park.x, CITY.park.z), 'park'); assert.equal(district(CITY.stadium.x, CITY.stadium.z), 'stadium');
  assert.equal(district(40000, -6000), null);
});

test('the ground the city keeps for itself: the park, the squares, the station and the stadium stay open', () => {
  const c = CITY.cathedral, s = CITY.stadium, p = CITY.park;
  for (const b of buildings) {
    assert.ok(Math.abs(b.x - c.x) > CITY.oldTown.square[0] / 2 - 1 || Math.abs(b.z - c.z) > CITY.oldTown.square[1] / 2 - 1, `${where(b)} on the cathedral square`);
    assert.ok(Math.hypot(b.x - s.x, b.z - s.z) > s.rx + s.clear - 60, `${where(b)} in the stadium`);
    assert.ok(((b.x - p.x) / p.rx) ** 2 + ((b.z - p.z) / p.rz) ** 2 > .9, `${where(b)} in the park`);
    const [along, across] = stationFrame(b.x, b.z);
    assert.ok(!(along > -10 && along < 120 && across > 0 && across < 90), `${where(b)} in the station`);
  }
  for (const t of plan.trees) assert.ok(groundHeight(t[0], t[2]) >= 30 && t[5] === 1, 'park and boulevard trees are broadleaves on dry ground');
});

test('buildings keep off the railway, the ground named as taken, and each other', () => {
  const rail = RAIL_ROUTES[0].samples.filter(p => Math.hypot(p.x - CITY.x, p.z - CITY.z) < 5000);
  const cell = (x, z) => Math.floor(x / 100) * 100003 + Math.floor(z / 100), grid = new Map();
  for (const p of rail) { const key = cell(p.x, p.z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(p); }
  const onRail = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const p of grid.get(cell(x + dx * 100, z + dz * 100)) ?? []) if (Math.hypot(p.x - x, p.z - z) < 11) return true; return false; };
  const taken = (x, z) => onRail(x, z) || Math.hypot(x - 52000, z + 7000) < 80;
  const kept = cityPlan(taken);
  assert.ok(kept.buildings.length < buildings.length && kept.buildings.length > buildings.length * .97);
  for (const b of kept.buildings) {
    assert.ok(!taken(b.x, b.z), `${where(b)} on taken ground`);
    for (const [x, z] of cornersOf(b)) assert.ok(!taken(x, z), `${where(b)} reaches onto taken ground`);
  }
  // No two buildings share a centre, and no building's centre lies inside another's footprint (a tower rises from its podium).
  const centres = new Map();
  for (const b of buildings) { const key = cell(b.x, b.z); if (!centres.has(key)) centres.set(key, []); centres.get(key).push(b); }
  const inside = (p, b) => { const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = p.x - b.x, dz = p.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < b.w / 2 - .5 && Math.abs(lz) < b.d / 2 - .5; };
  for (const b of buildings) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const o of centres.get(cell(b.x + dx * 100, b.z + dz * 100)) ?? []) {
    if (o === b || b.kind === 'tower' || o.kind === 'tower') continue;
    assert.ok(Math.hypot(o.x - b.x, o.z - b.z) > 3, `${where(b)} and ${where(o)} share a spot`);
    assert.ok(!inside(o, b), `${where(o)} stands inside ${where(b)}`);
  }
});

test('streets stay on dry land and the city keeps the countryside out', () => {
  for (const { points, width } of streets) {
    assert.ok(width >= 6 && points.length >= 2);
    for (const [x, z] of points) assert.ok(groundHeight(x, z) >= 28, `street in the gorge at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (const b of buildings) assert.ok(inCity(b.x, b.z), `${where(b)} outside the city's ground`);
  assert.ok(inCity(CITY.x, CITY.z) && inCity(CITY.oldTown.x, CITY.oldTown.z) && inCity(CITY.industry.x, CITY.industry.z));
  assert.ok(!inCity(44000, -6000) && !inCity(CITY.x, CITY.z + 6000) && urban(CITY.x + 20000, CITY.z) === 0);
  assert.ok(SPARSE > 0 && SPARSE < .5);
  // Calmeterre's village has become the city: its church gave way to the cathedral.
  const village = VILLAGES.findIndex(([x, z]) => Math.hypot(x - CITY.x, z - CITY.z) < 2000);
  assert.ok(village >= 0 && !CHURCHES.some(c => c.village === village));
});

test('the scenery draws the whole city in about twenty draws, every building instanced', () => {
  const scene = new THREE.Scene(), { group } = buildCity(scene);
  const meshes = []; group.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length <= 24, `${meshes.length} draws`);
  const instanced = Object.fromEntries(meshes.filter(m => m.isInstancedMesh).map(m => [m.name, m.count]));
  assert.equal(instanced['city walls'] + instanced['city towers'] + instanced['city sheds'] + instanced['city stacks'], buildings.length);
  assert.ok(instanced['city towers'] >= kinds.tower.length * .3 && instanced['city towers'] <= kinds.tower.length * .7, `${instanced['city towers']} glass towers of ${kinds.tower.length}`);
  assert.equal(instanced['city roofs'], buildings.filter(b => b.roof === 'gable').length);
  assert.equal(instanced['city slabs'], buildings.filter(b => b.roof === 'flat').length);
  assert.equal(instanced['city squares'], 2);
  for (const name of ['city streets', 'city pavements', 'city lanes']) assert.ok(meshes.find(m => m.name === name).geometry.attributes.position.count > 100, name);
  // The facade attribute scales each wall's window tile by its bays and floors.
  const walls = meshes.find(m => m.name === 'city walls'), facade = walls.geometry.getAttribute('facade');
  assert.equal(facade.itemSize, 3);
  for (let i = 0; i < walls.count; i++) assert.ok(facade.getX(i) >= 1 && facade.getY(i) >= 1 && facade.getZ(i) >= 1);
  assert.ok(walls.material.map && walls.material.map.image.width === 64);
  assert.ok(meshes.filter(m => m.name === 'city landmarks').length >= 6, 'the cathedral, station and stadium merged by material');
});
