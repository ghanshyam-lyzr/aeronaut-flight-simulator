import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, WATER_LEVEL, inWorld } from '../src/regions.js';
import { AIRPORTS, airportById, localCoordinates } from '../src/airports.js';
import { reliefColour, paintRelief, reliefGrid, hillshade, WORLD_BOUNDS, MIN_MPP, project, unproject, fitBounds, clampView, zoomAbout,
  blendView, maxMpp, mapAirports, mapRegions, regionBounds, previewBounds, airportDiagram, KIND_LABELS } from '../src/world-map.js';

const W = 1280, H = 720, INSET = { left: 250, right: 430 };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('relief tints water by depth, land by height, and shades slopes facing away from the light', () => {
  const shallow = reliefColour(WATER_LEVEL - 2, 0, 0), deep = reliefColour(WATER_LEVEL - 150, 0, 0);
  assert.ok(deep[2] > deep[0] && shallow[1] > deep[1], 'deep water is darker and bluer than the shallows');
  const meadow = reliefColour(200, 0, 0), snow = reliefColour(4300, 0, 0);
  assert.ok(meadow[1] > meadow[0] && meadow[1] > meadow[2], 'low ground is green');
  assert.ok(snow.every(c => c > 230), 'high peaks are snow white');
  // Light from the north-west: a slope rising to the south-east faces it; one rising to the north-west turns away.
  assert.ok(hillshade(.3, .3) > hillshade(0, 0) && hillshade(-.3, -.3) < hillshade(0, 0));
  const lit = reliefColour(1200, .4, .4), shade = reliefColour(1200, -.4, -.4);
  assert.ok(lit[0] + lit[1] + lit[2] > shade[0] + shade[1] + shade[2], 'the lit face is brighter');
});

test('paintRelief draws a shoreline where water meets land, and contours when asked', () => {
  const cols = 8, rows = 4, heights = new Float64Array(cols * rows).map((_, i) => (i % cols) < 4 ? 0 : 30 + (i % cols) * 10);
  const data = paintRelief(heights, cols, rows, 100);
  assert.equal(data.length, cols * rows * 4);
  const px = i => [...data.slice(i * 4, i * 4 + 3)];
  assert.ok(px(3)[0] > px(1)[0] + 40, 'the last water pixel before the shore is lighter');
  assert.ok(data.every((v, i) => i % 4 !== 3 || v === 255), 'opaque');
  const contoured = paintRelief(heights, cols, rows, 100, 100, { contour: 20 }), plain = paintRelief(heights, cols, rows, 100);
  assert.ok(contoured.some((v, i) => v < plain[i]), 'contour lines darken some pixels');
  const g = reliefGrid([0, 0, 800, 400], cols, rows);
  assert.deepEqual([g.x, g.z, g.dx, g.dz], [50, 50, 100, 100], 'samples sit at pixel centres');
});

test('the map view projects and unprojects, zooms about the cursor and never leaves the world', () => {
  const view = { x: 1200, z: -3400, mpp: 40 };
  const [px, py] = project(view, W, H, 5000, 2000), [x, z] = unproject(view, W, H, px, py);
  near(x, 5000, 1e-6, 'x round trip'); near(z, 2000, 1e-6, 'z round trip');
  // Zooming keeps the world point under the cursor where it was.
  const before = unproject(view, W, H, 300, 200), zoomed = zoomAbout(view, W, H, 300, 200, 2), after = unproject(zoomed, W, H, 300, 200);
  near(zoomed.mpp, 20, 1e-9, 'twice as close'); near(after[0], before[0], 1e-6, 'x stays'); near(after[1], before[1], 1e-6, 'z stays');
  assert.equal(zoomAbout(view, W, H, 0, 0, 1e6).mpp, MIN_MPP, 'closest zoom');
  assert.equal(zoomAbout(view, W, H, 0, 0, 1e-6, INSET).mpp, maxMpp(W, H, INSET), 'widest zoom');
  // Close in, the world fills the usable area: no edge of it shows inside.
  const corner = clampView({ x: WORLD.minX - 9000, z: WORLD.minZ - 9000, mpp: 30 }, W, H, INSET);
  const [ex, ez] = project(corner, W, H, WORLD.minX, WORLD.minZ);
  assert.ok(ex <= INSET.left + 1e-6 && ez <= 1e-6, 'the north-west corner stays at or beyond the usable area');
  // The widest view shows the whole world inside the usable area.
  const whole = fitBounds(WORLD_BOUNDS, W, H, INSET, 10), [x0, y0] = project(whole, W, H, WORLD.minX, WORLD.minZ), [x1, y1] = project(whole, W, H, WORLD.maxX, WORLD.maxZ);
  assert.ok(x0 >= INSET.left - 1 && x1 <= W - INSET.right + 1 && y0 >= -1 && y1 <= H + 1, 'whole world fits beside the panels');
  const mid = blendView({ x: 0, z: 0, mpp: 100 }, { x: 1000, z: 1000, mpp: 1 }, .5);
  near(mid.mpp, 10, 1e-9, 'zoom blends on a log scale'); near(mid.x, 500, 1e-9, 'pans halfway');
});

test('every region with airports frames all of them beside the panels', () => {
  const regions = mapRegions();
  assert.equal(regions.reduce((n, r) => n + r.airports.length, 0), AIRPORTS.length, 'every airport is in one listed region');
  assert.ok(!regions.some(r => r.id === 'outer-ranges'));
  for (const r of regions) {
    const view = fitBounds(regionBounds(r), W, H, INSET, 30);
    for (const id of r.airports) {
      const a = airportById(id), [x, y] = project(view, W, H, a.x, a.z);
      assert.ok(x > INSET.left && x < W - INSET.right && y > 0 && y < H, `${a.name} visible in ${r.name}`);
    }
  }
});

test('map airports carry what the card shows, and how they suit the aircraft', () => {
  const list = mapAirports('widebody');
  assert.equal(list.length, AIRPORTS.length);
  for (const a of list) {
    assert.ok(a.name && a.ident && a.regionName && a.summary, `${a.id} has its texts`);
    assert.ok(Object.values(KIND_LABELS).includes(a.kind), `${a.id} kind label`);
    assert.ok(['major', 'field', 'strip'].includes(a.pin));
  }
  assert.equal(list.find(a => a.id === 'calmeterre-international').fit, 'recommended');
  assert.equal(list.find(a => a.id === 'verdance-meadow').fit, 'unsuitable', 'no widebody on a grass strip');
  assert.equal(list.find(a => a.id === 'calmeterre-international').pin, 'major');
  assert.equal(mapAirports('helicopter').every(a => a.fit === 'recommended'), true, 'a helicopter lands anywhere');
});

test('each field preview takes in its runways and apron, and the diagram lies on the runway', () => {
  for (const airport of AIRPORTS) {
    const d = airportDiagram(airport), b = previewBounds(airport, 2);
    near((b[2] - b[0]) / (b[3] - b[1]), 2, 1e-9, `${airport.name} preview aspect`);
    for (const [x, z] of [...d.apron, ...d.runways.flatMap(r => r.polygon)]) assert.ok(x > b[0] && x < b[2] && z > b[1] && z < b[3], `${airport.name} diagram inside its preview`);
    // The runway's corners are its ends, half its width either side of the centreline.
    for (const [x, z] of d.runways[0].polygon) {
      const l = localCoordinates(airport, x, z);
      near(Math.abs(l.cross), airport.runwayWidth / 2, 1e-6, `${airport.name} runway edge`);
      assert.ok(Math.abs(l.along) < 1e-6 || Math.abs(l.along - airport.runwayLength) < 1e-6, `${airport.name} runway end`);
    }
    // Designators sit at their own thresholds, pointing outward.
    const [first, second] = d.runways[0].labels;
    assert.equal(first.text, airport.runway); assert.equal(second.text, airport.reciprocal);
    near(localCoordinates(airport, first.x + first.ux * 100, first.z + first.uz * 100).along, -100, 1e-6, `${airport.name} first designator outward`);
    near(localCoordinates(airport, second.x + second.ux * 100, second.z + second.uz * 100).along, airport.runwayLength + 100, 1e-6, `${airport.name} second designator outward`);
  }
  assert.equal(airportDiagram(airportById('calmeterre-international')).runways.length, 2, 'the hub draws its parallel runway');
});

import { AIR_START_HEIGHTS, airStartHeight, headingToward, nearestPlace, compassWord, headingText, missionRoutes, searchMap, cloudField, MAP_WEATHER } from '../src/world-map.js';
import { MISSIONS } from '../src/mission-catalog.js';
import { surfaceHeight } from '../src/terrain.js';

test('air starts point where asked and never face a wall', () => {
  near(headingToward({ x: 0, z: 0 }, { x: 0, z: -10 }), 0, 1e-9, 'north');
  near(headingToward({ x: 0, z: 0 }, { x: 10, z: 0 }), Math.PI / 2, 1e-9, 'east');
  near(headingToward({ x: 0, z: 0 }, { x: -10, z: 0 }), Math.PI * 1.5, 1e-9, 'west');
  assert.equal(compassWord(Math.PI / 4), 'north-east'); assert.equal(compassWord(Math.PI * 2 - .1), 'north');
  assert.equal(headingText(Math.PI / 2), '090'); assert.equal(headingText(0), '360');
  // A flat valley: the start is the chosen height above the ground.
  const flat = () => 100;
  assert.equal(airStartHeight(flat, 0, 0, 0, 300), 400);
  // A ridge 1 km ahead: the start clears it by half the chosen height.
  const ridge = (x, z) => z < -900 && z > -1100 ? 2000 : 100;
  assert.equal(airStartHeight(ridge, 0, 0, 0, 300), 2150);
  assert.equal(airStartHeight(ridge, 0, 0, Math.PI, 300), 400, 'flying away from it');
  // Real terrain: every start height clears the ground ahead in the Alpine Valley, heading for the mountains.
  for (const { agl } of AIR_START_HEIGHTS) {
    const y = airStartHeight(surfaceHeight, 0, 9000, Math.PI / 2, agl);
    for (let d = 0; d <= 3000; d += 250) assert.ok(y - surfaceHeight(d, 9000) >= agl / 2 - .5, `${agl} m start clears ${d} m ahead`);
  }
  const n = nearestPlace([{ name: 'A', x: 0, z: 0 }, { name: 'B', x: 5000, z: 0 }], 4000, 0);
  assert.equal(n.place.name, 'B'); near(n.distance, 1000, 1e-9, 'distance'); near(n.bearing, Math.PI * 1.5, 1e-9, 'the point lies west of B');
});

test('every mission has a route from its start through its stops, with a badge on it', () => {
  const routes = missionRoutes(MISSIONS);
  assert.equal(routes.length, MISSIONS.length);
  for (const r of routes) {
    assert.ok(r.points.length >= 1 && r.points.every(([x, z]) => inWorld(x, z)), `${r.id} route in the world`);
    for (let i = 1; i < r.points.length; i++) assert.notDeepEqual(r.points[i], r.points[i - 1], `${r.id} has no repeated stop`);
    const [a, b = a] = r.points;
    const t = Math.hypot(b[0] - a[0], b[1] - a[1]) ? ((r.badge.x - a[0]) * (b[0] - a[0]) + (r.badge.z - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) : 0;
    assert.ok(t >= 0 && t <= 1, `${r.id} badge on the first leg`);
  }
  const plateau = routes.find(r => r.id === 'cargo-plateau-freight'), orvane = airportById('orvane-regional');
  assert.deepEqual(plateau.points.at(-1), [orvane.x, orvane.z], 'a cargo run ends at its destination field');
});

test('search finds fields by name or ident, regions and places, accents ignored', () => {
  const sources = { airports: mapAirports('jet'), regions: mapRegions(), places: [{ name: 'Mont Argent', kind: 'peak', x: 1, z: 2 }, { name: 'Lac Serein', kind: 'lake', x: 3, z: 4 }] };
  assert.deepEqual(searchMap('', sources), []);
  assert.deepEqual(searchMap('QACV', sources).map(r => r.id), ['col-de-vauclair'], 'an ident finds its field');
  assert.deepEqual(searchMap('aurin', sources).map(r => r.type), ['airport', 'airport', 'region'], 'fields before regions');
  assert.equal(searchMap('cote', sources)[0].name, 'Aurin Côte', 'accents ignored');
  assert.equal(searchMap('serein', sources).at(-1).name, 'Lac Serein', 'a word inside a name matches');
  assert.deepEqual(searchMap('zzz', sources), []);
  assert.ok(searchMap('a', sources, 3).length <= 3);
});

test('cloud fields tile and cover what each weather asks', () => {
  for (const [id, w] of Object.entries(MAP_WEATHER)) {
    const size = 64, a = cloudField(w.cover, size), cloudy = a.filter(v => v >= 128).length / a.length;
    assert.ok(Math.abs(cloudy - w.cover) < .12, `${id}: ${cloudy.toFixed(2)} of the sky against ${w.cover}`);
    // Opposite edges meet, so the texture repeats without a seam.
    const across = (i0, i1) => { let sum = 0; for (let j = 0; j < size; j++) sum += Math.abs(a[j * size + i0] - a[j * size + i1]); return sum / size; };
    let inside = 0; for (let i = 0; i < size - 1; i++) inside += across(i, i + 1) / (size - 1);
    assert.ok(across(size - 1, 0) < inside * 2 + 1, `${id} wraps left to right as smoothly as it changes inside`);
  }
  assert.ok(MAP_WEATHER.overcast.cover > MAP_WEATHER.golden.cover && MAP_WEATHER.golden.cover > MAP_WEATHER.clear.cover);
});

import { dioramaMesh, orbitPose, orbitElevation, DIORAMA_SKY } from '../src/world-map-diorama.js';
import { fanOut } from '../src/world-map.js';

test('the 3D preview block: a top over its bounds, water held flat, skirts down to the base', () => {
  const n = 5, heights = Float32Array.from({ length: n * n }, (_, k) => k === 12 ? 900 : k === 0 ? -40 : 300), bounds = [0, 0, 4000, 4000];
  const m = dioramaMesh(heights, n, bounds, 0, 1.5);
  assert.equal(m.top, (n - 1) * (n - 1) * 6, 'two triangles per cell on top');
  assert.equal(m.positions.length / 3, n * n + 4 * n * 2, 'top vertices plus two per edge sample on each side');
  assert.equal(m.indices.length, m.top + 4 * (n - 1) * 6);
  near(m.positions[12 * 3 + 1], 1350, 1e-9, 'heights raised about the base');
  near(m.positions[1], WATER_LEVEL * 1.5, 1e-9, 'water held at its level');
  assert.deepEqual([m.positions[0], m.positions[2]], [0, 0]); assert.deepEqual([m.positions[(n * n - 1) * 3], m.positions[(n * n - 1) * 3 + 2]], [4000, 4000], 'corners on the bounds');
  assert.deepEqual([m.uvs[0], m.uvs[1]], [0, 1], 'north-west corner at the top of the texture');
  const skirtBottoms = []; for (let v = n * n; v < m.positions.length / 3; v += 2) skirtBottoms.push(m.positions[(v + 1) * 3 + 1]);
  assert.ok(skirtBottoms.every(y => y === 0), 'skirts reach the base');
  assert.ok(m.shade.slice(n * n).every(s => s < 1), 'skirts are shaded darker than the top');
  assert.ok(m.indices.every(i => i < m.positions.length / 3));
});

test('the 3D preview camera circles above its subject and looks down steeply enough over mountains', () => {
  const subject = { x: 100, y: 500, z: -200 };
  for (const t of [0, 15, 30, 45]) {
    const p = orbitPose(t, subject, 1000);
    near(Math.hypot(p.position.x - subject.x, p.position.y - subject.y, p.position.z - subject.z), 1000, 1e-6, `distance at ${t} s`);
    near(p.position.y - subject.y, 500, 1e-6, '30° above');
  }
  assert.deepEqual(orbitPose(0, subject, 1000, true), orbitPose(42, subject, 1000, true), 'reduced motion holds still');
  near(orbitElevation(0, 6000) * 180 / Math.PI, 30, 1e-9, 'flat country: 30°');
  // A ridge 2 km above a saddle in a 6 km block: the sight line clears it 45% of the block out.
  const e = orbitElevation(2000, 6000);
  assert.ok(Math.tan(e) * 6000 * .45 >= 2000 && e <= 70 * Math.PI / 180);
  for (const sky of Object.values(DIORAMA_SKY)) assert.match(sky.zenith + sky.horizon, /^#[0-9a-f]{6}#[0-9a-f]{6}$/);
});

test('crowded badges fan out in a ring around their centre; lone ones stay put', () => {
  const pts = [[100, 100], [102, 101], [99, 98], [101, 103], [300, 300]], out = fanOut(pts, 20, 30);
  assert.deepEqual(out[4], [300, 300], 'a lone badge stays');
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(Math.hypot(out[i][0] - out[j][0], out[i][1] - out[j][1]) >= 20, `${i} and ${j} apart`);
  for (let i = 0; i < 4; i++) assert.ok(Math.hypot(out[i][0] - 100.5, out[i][1] - 100.5) >= 29, `${i} clear of the centre`);
});
