import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CITY, SPARSE, cityPlan, cornersOf, district, urban, inCity, stationFrame, segmentDistance, cityShader } from '../src/city.js';
import { buildCity } from '../src/city-scenery.js';
import { cityFurniture, FURNITURE } from '../src/city-furniture.js';
import { groundHeight } from '../src/terrain.js';
import { RAIL_ROUTES, CHURCHES } from '../src/landmarks.js';
import { VILLAGES, AIRPORT_SITES, WATER_LEVEL } from '../src/regions.js';
import { AIRPORTS, inProtectedArea } from '../src/airports.js';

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

test('the Pont de la Calme spans the gorge from bank to bank, its ramps climbing to the streets', () => {
  const { bridge } = plan, b = CITY.bridge;
  for (const [x, z] of bridge.ends) assert.ok(groundHeight(x, z) >= 90 && groundHeight(x, z) < b.deck, `deck end at ${x.toFixed(0)}, ${z.toFixed(0)} on the bank under the deck`);
  assert.ok(bridge.water < 12, 'water under the span');
  for (const p of bridge.pylons) assert.ok(p.ground > 12 && p.ground < b.deck - 15, `pylon stands on the gorge slope, not in the river or on the deck (${p.ground.toFixed(0)} m)`);
  assert.equal(bridge.approaches.length, 2);
  for (const ramp of bridge.approaches) {
    assert.equal(ramp.points[0][2], b.deck, 'the ramp leaves the deck at its height');
    for (const [x, z, y] of ramp.points) assert.ok(y >= groundHeight(x, z) + .9 && y < groundHeight(x, z) + 60, `ramp over the ground at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    const [ex, ez, ey] = ramp.points.at(-1);
    assert.ok(Math.abs(ey - groundHeight(ex, ez) - .95) < 1.5, 'the ramp lands at street height');
    assert.ok(streets.some(s => s.kind !== 'lane' && s.kind !== 'ramp' && s.points.some(([x, z]) => Math.hypot(x - ex, z - ez) < 20)), 'the ramp meets a street');
  }
  // Nothing is built on the ramps.
  for (const bd of buildings) for (const ramp of bridge.approaches) assert.ok(segmentDistance(bd.x, bd.z, ramp.points[0], ramp.points.at(-1)) >= 14 + b.width / 2 - 1e-9, `${where(bd)} on the ramp`);
});

test('the promenade runs along the gorge rim by the old town, with its balustrade, trees and lanes', () => {
  const { promenade } = plan, p = CITY.promenade;
  assert.ok(promenade.points.length > 100 && promenade.posts.length > 100 && promenade.trees.length > 100 && promenade.lanes.length === p.lanes.length);
  for (const [x, z] of promenade.points) {
    assert.ok(groundHeight(x, z) >= p.rim, `paving in the gorge at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(groundHeight(x - p.setback - 30, z) < p.rim + 20, `the rim is not within reach of the paving at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  for (const [x, z] of promenade.posts) assert.ok(groundHeight(x, z) >= p.rim - 3, 'balustrade stands on the rim');
  for (const lane of promenade.lanes) assert.ok(lane.points.at(-1)[0] > lane.points[0][0], 'lanes lead east into the old town');
});

test('the mast stands on the eastern hill, clear of every runway, and the terrain shader greys the city', () => {
  const { mast } = plan;
  assert.ok(mast.ground > 150 && mast.height >= 150, `${mast.ground.toFixed(0)} m hill, ${mast.height} m mast`);
  assert.ok(!AIRPORTS.some(a => inProtectedArea(a, mast.x, mast.z)) && !AIRPORT_SITES.some(a => inProtectedArea(a, mast.x, mast.z)));
  assert.ok(cityShader.includes('vec3 cityGround(') && cityShader.includes('float cityCover(') && cityShader.includes(`${CITY.x}.`) && cityShader.includes('farmNoise('));
  assert.ok(!/[^.\d]\d+[^.\d]/.test(cityShader.replace(/vec[234]|\d+\.\d*|\.\d+|[a-zA-Z_]\w*\d*/g, '')), 'every number in the GLSL is a float literal');
});

test('the scenery draws the whole city in about twenty draws, every building instanced', () => {
  const scene = new THREE.Scene(), { group } = buildCity(scene);
  const meshes = []; group.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length <= 36, `${meshes.length} draws`);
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

test("the city's furniture: lamps along the boulevards, the bridge and the promenade, a fountain and benches on the cathedral square, a bus station on the station square", () => {
  const f = cityFurniture(plan), b = CITY.bridge, c = CITY.cathedral, q = plan.plazas[1];
  assert.ok(f.lamps.length > 300 && f.benches.length >= 10 && f.shelters.length === FURNITURE.shelters.length && f.kiosks.length === 1 && f.trees.length >= 4);
  for (const l of f.lamps) assert.ok(l.y > groundHeight(l.x, l.z) - 1 && l.y < Math.max(groundHeight(l.x, l.z), WATER_LEVEL) + 130, 'lamps stand on the ground, the deck or the paving');
  // Boulevard lamps sit on the kerbs; bridge lamps on the deck between its ends.
  const boulevards = plan.streets.filter(s => s.kind === 'boulevard');
  const onKerb = l => boulevards.some(s => s.points.some(([x, z]) => Math.abs(Math.hypot(x - l.x, z - l.z) - (s.width / 2 - 1.2)) < .01));
  const onBridge = l => { const [dx, dz] = b.dir, t = (l.x - b.x) * dx + (l.z - b.z) * dz, across = Math.abs(-(l.x - b.x) * dz + (l.z - b.z) * dx); return t > b.from && t < b.to && across < b.width / 2 && Math.abs(l.y - b.deck - .3) < 1e-9; };
  assert.ok(f.lamps.filter(onKerb).length > 200 && f.lamps.filter(onBridge).length >= 20, `${f.lamps.filter(onKerb).length} boulevard lamps, ${f.lamps.filter(onBridge).length} bridge lamps`);
  // The fountain stands before the cathedral's west front, on the square, with benches round it.
  assert.ok(f.fountain.x < c.x - 40 && Math.abs(f.fountain.x - c.x) < CITY.oldTown.square[0] / 2 - 4 && f.fountain.z === c.z);
  assert.equal(f.benches.filter(bn => Math.hypot(bn.x - f.fountain.x, bn.z - f.fountain.z) < 12).length, 4);
  // The station square: shelters, kiosk and benches all on the plaza.
  const onPlaza = p => { const [dx, dz] = CITY.station.dir, a = (p.x - q.x) * dx + (p.z - q.z) * dz, across = -(p.x - q.x) * dz + (p.z - q.z) * dx; return Math.abs(a) < q.w / 2 && Math.abs(across) < q.d / 2; };
  for (const p of [...f.shelters, ...f.kiosks, ...f.benches.filter(bn => Math.hypot(bn.x - q.x, bn.z - q.z) < 60)]) assert.ok(onPlaza(p), `station furniture off the plaza at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
  // Promenade benches face the gorge: their backs toward the town.
  const promenadeBenches = f.benches.filter(bn => plan.promenade.points.some(([x, z]) => Math.hypot(x - bn.x, z - bn.z) < 6));
  assert.ok(promenadeBenches.length >= 20, `${promenadeBenches.length} promenade benches`);
  for (const bn of promenadeBenches) assert.ok(groundHeight(bn.x - Math.sin(bn.rot) * 12, bn.z - Math.cos(bn.rot) * 12) >= groundHeight(bn.x, bn.z) - 3, 'the bench\'s back is toward the town, not the gorge');
  assert.deepEqual(cityFurniture(plan).lamps.length, f.lamps.length);
});
