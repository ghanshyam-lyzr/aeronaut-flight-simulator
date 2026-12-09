import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, WATER_LEVEL } from '../src/regions.js';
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
