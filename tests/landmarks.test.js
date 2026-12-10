import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Box3, Vector3, Matrix4 } from 'three';
import { STRUCTURES, CHURCHES, CHURCH, LIGHT, lampLevel, churchGround, onLandmark, CABLEWAYS, CABLE, cabinPositions, gondolaPositions, RAIL, RAILWAYS, RAIL_ROUTES, trainDistance, timetable } from '../src/landmarks.js';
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

test('the Vauclair cable car climbs from the valley to its summit station, clear of the slope', () => {
  assert.equal(CABLEWAYS.length, 2);
  const way = CABLEWAYS.find(w => w.structure.type === 'cablecar'), s = way.structure, [bottom, top] = [way.supports[0], way.supports.at(-1)];
  assert.equal(regionAt(...s.to).id, s.region);
  assert.ok(clearOfFields(...s.to) && groundHeight(...s.to) > WATER_LEVEL + 1);
  assert.ok(top.ground - bottom.ground > 1000, `climbs ${(top.ground - bottom.ground).toFixed(0)} m`);
  assert.ok(way.plan > 2000 && way.plan < 4000);
  for (const p of [bottom, top]) assert.ok(Math.abs(p.y - p.ground - CABLE.station) < 1e-9);
  // Clear of the ground all the way, by the full margin once away from the stations.
  for (let u = 0; u <= 1; u += .001) {
    const p = way.at(u), clear = p.y - groundHeight(p.x, p.z), fromStation = Math.min(u, 1 - u) * way.plan;
    assert.ok(clear >= (fromStation > 150 ? CABLE.clearance : CABLE.station - 6), `${clear.toFixed(1)} m at u=${u.toFixed(3)}`);
  }
  // The cabins shuttle: one at each station at the start, passing halfway, swapped after half a period.
  assert.deepEqual(cabinPositions(0), [0, 1]);
  assert.ok(Math.abs(cabinPositions(CABLE.period / 4)[0] - .5) < 1e-9);
  assert.deepEqual(cabinPositions(CABLE.period / 2), [1, 0]);
  for (let t = 0; t < CABLE.period; t += 3.7) { const [a, b] = cabinPositions(t); assert.ok(a >= 0 && a <= 1 && Math.abs(a + b - 1) < 1e-9); }
  assert.deepEqual(cabinPositions(42), cabinPositions(42 + CABLE.period * 2));
});

test('the Mont Argent gondola climbs from Lake Azure on short spans, its cabins circling the loop', () => {
  const way = CABLEWAYS.find(w => w.structure.type === 'gondola'), s = way.structure, c = way.spec;
  assert.equal(s.region, 'central-valley');
  for (const [x, z] of [[s.x, s.z], s.to]) {
    assert.equal(regionAt(x, z).id, s.region);
    assert.ok(clearOfFields(x, z) && groundHeight(x, z) > WATER_LEVEL + 20);
  }
  const [bottom, top] = [way.supports[0], way.supports.at(-1)];
  assert.ok(top.ground - bottom.ground > 1200, `climbs ${(top.ground - bottom.ground).toFixed(0)} m`);
  // Pylons at most c.maxSpan apart, each c.pylon tall, and the cable at least c.clearance off the slope between stations.
  for (let k = 1; k < way.supports.length; k++) assert.ok((way.supports[k].u - way.supports[k - 1].u) * way.plan <= c.maxSpan + 1e-6);
  assert.ok(way.supports.slice(1, -1).every(p => Math.abs(p.y - p.ground - c.pylon) < 1e-9) && way.supports.length >= 10);
  for (let u = 0; u <= 1; u += .0005) {
    const p = way.at(u), clear = p.y - groundHeight(p.x, p.z), fromStation = Math.min(u, 1 - u) * way.plan;
    // The route checks clearance every few metres; between its samples the cable may pass half a metre closer.
    assert.ok(clear >= (fromStation > 60 ? c.clearance - .5 : c.station - 4), `${clear.toFixed(1)} m at u=${u.toFixed(4)}`);
  }
  // Trees keep off the corridor under the cables.
  for (let u = 0; u <= 1; u += .01) { const p = way.at(u); assert.ok(onLandmark(p.x + 6, p.z) && onLandmark(p.x - 6, p.z)); }
  // Cabins: evenly spaced round the loop, half going up and half coming down, moving at c.speed.
  const at = gondolaPositions(way, 0), later = gondolaPositions(way, 10);
  assert.equal(at.length, c.cabins);
  assert.equal(at.filter(p => p.side < 0).length, c.cabins / 2);
  for (const p of at) assert.ok(p.u >= 0 && p.u <= 1);
  const moved = (later[3].u - at[3].u) * way.plan * (at[3].side < 0 ? 1 : -1);
  assert.ok(Math.abs(moved - c.speed * 10) < 1e-6, `moved ${moved} m in 10 s`);
});

test('each railway runs between its stations on dry ground, at a gentle grade, over one viaduct', () => {
  assert.equal(RAIL_ROUTES.length, RAILWAYS.length);
  assert.deepEqual(RAILWAYS.map(r => r.name), ['Ligne de la Calme', 'Ligne de la Côte', 'Ligne de Verdance']);
  for (const route of RAIL_ROUTES) {
    const { samples, line } = route;
    assert.ok(route.length > 20000, `${line.name}: ${(route.length / 1000).toFixed(1)} km`);
    assert.ok((line.grade ?? RAIL.grade) <= .07, `${line.name}: no steeper than an Alpine adhesion line`);
    let viaducts = 0, viaduct = 0, bank = 0, onViaduct = false;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      assert.ok([line.region].flat().includes(regionAt(p.x, p.z).id), `${line.name} in its region at ${p.d.toFixed(0)} m`);
      assert.ok(clearOfFields(p.x, p.z), `${line.name} clear of every field at ${p.d.toFixed(0)} m`);
      assert.ok(p.y >= p.ground + RAIL.bed - 1e-9 && p.y >= WATER_LEVEL + RAIL.flood, 'never under the ground or the water');
      if (i) assert.ok(Math.abs(p.y - samples[i - 1].y) <= (line.grade ?? RAIL.grade) * (p.d - samples[i - 1].d) + 1e-9, `${line.name} grade at ${p.d.toFixed(0)} m`);
      const high = p.y - p.ground >= RAIL.bridge;
      if (high) viaduct += RAIL.step; else bank = Math.max(bank, p.y - p.ground);
      if (high && !onViaduct) viaducts++;
      onViaduct = high;
    }
    // One viaduct each: over the Calme's gorge, over the mouth of the Gorges d'Aurin, and on the Lower Verdance.
    assert.equal(viaducts, 1, `${line.name}: ${viaducts} viaducts`);
    assert.ok(viaduct > 300 && viaduct < 2500, `${line.name}: ${viaduct} m of viaduct`);
    assert.ok(bank < RAIL.bridge, 'embankments stay lower than a viaduct');
    // No village house stands on the track, and no tree grows on it.
    for (const p of samples.filter((_, i) => i % 7 === 0)) {
      assert.ok(!VILLAGES.some(([x, z, spread]) => Math.hypot(p.x - x, p.z - z) < spread / 2), `${line.name} outside the villages`);
      assert.ok(onLandmark(p.x + 4, p.z) && onLandmark(p.x, p.z - 4));
    }
    // The train runs a timetable: waiting at the first station, stopping at every halt
    // on the way out and back, waiting at the last, and home again each period.
    assert.equal(route.stops.length, 2 + line.halts.length);
    assert.ok(route.stops.every((d, i) => i === 0 || d > route.stops[i - 1] + 1000), 'stops in order, well apart');
    // The train stands centred on each halt, and whole on the line at each end.
    for (const h of line.halts) { const p = route.at(route.stops[1] - RAIL.train / 2); assert.ok(Math.hypot(p.x - h.at[0], p.z - h.at[1]) < RAIL.step, `${h.name} on the line`); }
    assert.equal(route.stops[0], RAIL.train); assert.equal(route.stops.at(-1), route.length);
    const { legs, period } = timetable(route);
    assert.equal(trainDistance(route, 0), route.stops[0]);
    assert.equal(trainDistance(route, RAIL.dwell - 1), route.stops[0]);
    assert.ok(Math.abs(trainDistance(route, period) - route.stops[0]) < 1e-9);
    const standing = legs.filter(l => l.from === l.to);
    assert.equal(standing.length, 2 * route.stops.length - 2, 'a stand at every stop each way, ends once each');
    for (const l of standing) for (const f of [.1, .5, .9]) assert.ok(Math.abs(trainDistance(route, l.start + (l.end - l.start) * f) - l.from) < 1e-9, 'standing still at a stop');
    for (const l of legs.filter(l => l.from !== l.to)) {
      assert.ok(Math.abs(trainDistance(route, l.end - 1e-9) - l.to) < 1e-3 && Math.abs(trainDistance(route, l.start) - l.from) < 1e-9, 'each run goes stop to stop');
      const mid = trainDistance(route, (l.start + l.end) / 2);
      assert.ok(Math.abs(mid - (l.from + l.to) / 2) < 1e-6, 'halfway at half time');
      assert.ok(Math.abs(l.to - l.from) / (l.end - l.start) <= RAIL.speed, 'no faster than the line speed on average');
    }
    assert.ok(legs.some(l => l.from === route.length && l.to === route.length), 'reaches the last station');
  }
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
    // The village houses are the kit's instanced walls, plinths, roofs and balconies in the group named 'villages'.
    const meshes = [], matrix = new Matrix4(), p = new Vector3();
    scene.children.find(o => o.name === 'villages').traverse(m => { if (m.isInstancedMesh && m.geometry.getAttribute('facade')) meshes.push(m); });
    assert.ok(meshes.reduce((n, m) => n + m.count, 0) > 500);
    for (const bodies of meshes) for (let i = 0; i < bodies.count; i++) {
      bodies.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
      for (const c of CHURCHES) assert.ok(Math.hypot(p.x - c.x, p.z - c.z) >= CHURCH.clear - 1, `${bodies.name} part ${i} by church ${c.village}`);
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
    // Static parts merge by material; lamps, cabins, the gondola fleet and the trains each add one.
    // (Four of them are the freight trains: a locomotive and three kinds of wagon, one instanced draw each.)
    assert.ok(meshes.length <= 27, `${meshes.length} draws`);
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
      assert.ok(box.max.y - ground > (s.type === 'gondola' ? 8 : 20), `${s.name} rises`);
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
    // The gondola's cabins ride its cables, clear of the slope away from the stations.
    const [fleet] = built.gondolas, gondola = CABLEWAYS.find(w => w.structure.type === 'gondola');
    assert.equal(fleet.count, gondola.spec.cabins);
    for (const t of [0, 37, 400]) {
      built.update(t);
      const m = new Matrix4(), p = new Vector3();
      gondolaPositions(gondola, t).forEach(({ u }, i) => {
        fleet.getMatrixAt(i, m); p.setFromMatrixPosition(m);
        assert.ok(Math.abs(p.y - gondola.at(u).y) < 1e-3);
        if (Math.min(u, 1 - u) * gondola.plan > 60) assert.ok(p.y - gondola.spec.hang - 2.3 > groundHeight(p.x, p.z) + 4, `gondola cabin ${i} at t=${t}`);
      });
    }
    // The train's cars ride the track.
    const cars = built.trains;
    assert.equal(cars.count, 5 * RAIL_ROUTES.length);
    for (const t of [0, 300, 700]) {
      built.update(t);
      const mat = new Matrix4(), q = new Vector3();
      for (let k = 0; k < cars.count; k++) {
        const route = RAIL_ROUTES[Math.floor(k / 5)];
        cars.getMatrixAt(k, mat); q.setFromMatrixPosition(mat);
        const near = route.samples.reduce((best, p) => Math.hypot(p.x - q.x, p.z - q.z) < Math.hypot(best.x - q.x, best.z - q.z) ? p : best);
        assert.ok(Math.hypot(near.x - q.x, near.z - q.z) < RAIL.step && Math.abs(near.y - q.y) < 1, `car ${k} on the track at t=${t}`);
        assert.ok(mat.elements.every(Number.isFinite), `car ${k} has a finite transform at t=${t}`);
        if (k % 5) { const prev = new Matrix4(), r = new Vector3(); cars.getMatrixAt(k - 1, prev); r.setFromMatrixPosition(prev); assert.ok(Math.hypot(r.x - q.x, r.z - q.z) > 19, `cars ${k - 1} and ${k} apart at t=${t}`); }
      }
    }
    // The cabins ride their cables and their floors stay well above the slope.
    assert.equal(built.cabins.length, 2);
    for (let t = 0; t < CABLE.period; t += 11) {
      built.update(t);
      const [up, down] = cabinPositions(t);
      built.cabins.forEach((cabin, i) => {
        const p = CABLEWAYS.find(w => w.structure.type === 'cablecar').at(i ? down : up);
        assert.ok(Math.abs(cabin.position.y - p.y) < 1e-6);
        assert.ok(cabin.position.y - CABLE.hang - 3.4 > groundHeight(cabin.position.x, cabin.position.z) + 4, `cabin ${i} at t=${t}`);
      });
    }
  } finally { scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
});

test('the map names the lighthouses and the castle', () => {
  const names = mapPlaces().map(p => p.name);
  for (const s of STRUCTURES) assert.ok(names.includes(s.name), s.name);
});
