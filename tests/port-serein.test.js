import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PORT_SEREIN, portSereinPlan, inPortSerein, onStationSquare, offGare, offLac, lacTo, lakefrontPath } from '../src/port-serein.js';
import { buildPortSerein } from '../src/port-serein-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { RAIL_ROUTES, nearChurch, onLandmark } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { shoreHamlets, SHORE } from '../src/shore-hamlets.js';
import { cornersOf } from '../src/city.js';

const plan = portSereinPlan((x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z));
const village = villageSquares().find(s => s.village === 7), route = RAIL_ROUTES.find(r => r.line.name === 'Ligne de Verdance'), terminus = route.at(route.length);
const hotels = plan.houses.filter(h => h.kind === 'hotel'), [sx, sz] = PORT_SEREIN.lakefront.scan;

test('a station square at the terminus, and the Avenue de la Gare from it to the village square, lined with blocks of flats and cross lanes', () => {
  assert.ok(Math.hypot(plan.station.x - terminus.x, plan.station.z - terminus.z) < 60, 'the square beside the end of the line');
  const gare = plan.streets.filter(s => s.kind === 'avenue')[0], [ax, az] = PORT_SEREIN.gare.from, [bx, bz] = PORT_SEREIN.gare.to;
  assert.ok(onStationSquare(ax, az, 4) && Math.hypot(bx - village.x, bz - village.z) < village.radius + 12 && Math.hypot(gare.points.at(-1)[0] - bx, gare.points.at(-1)[1] - bz) < 1);
  const along = plan.houses.filter(h => offGare(h.x, h.z) < 28 && h.kind !== 'hotel'), shops = along.filter(h => h.kind === 'shop');
  assert.ok(along.length >= 120 && shops.length >= 30, `${along.length} blocks along the Avenue de la Gare, ${shops.length} with shops`);
  for (const h of shops) assert.ok(h.x > -9750, 'shops on the village half');
  const station = plan.houses.find(h => h.kind === 'hotel' && Math.abs(h.x - plan.station.x) < 1);
  assert.ok(station && station.z < plan.station.z - plan.station.d / 2 && station.top - groundHeight(station.x, station.z) > 15, 'the Hôtel de la Gare on the square\'s north side');
  assert.ok(plan.cars.filter(c => onStationSquare(c.x, c.z)).length === 5 && plan.cars.length >= 300, 'a taxi rank and the kerbs parked up');
  assert.ok(Math.abs(plan.station.tilt) < .05 && Math.abs(plan.station.roll) < .05);
});

test('the Avenue du Lac runs from the village square down to the lakefront, and the promenade follows the shore round the point with hotels facing the lake', () => {
  const lac = plan.streets.filter(s => s.kind === 'avenue')[1], [ax, az] = PORT_SEREIN.lac.from, [tx, tz] = lacTo();
  assert.ok(Math.hypot(ax - village.x, az - village.z) < 110 && Math.hypot(lac.points.at(-1)[0] - tx, lac.points.at(-1)[1] - tz) < 1);
  const [ux, uz] = [(tx - ax), (tz - az)].map((v, i, a) => v / Math.hypot(a[0], a[1]));
  assert.ok(groundHeight(tx, tz) > WATER_LEVEL + 1.5 && groundHeight(tx + ux * 60, tz + uz * 60) <= WATER_LEVEL + 1.5, 'the avenue ends at the shore');
  const along = plan.houses.filter(h => offLac(h.x, h.z) < 28 && h.kind !== 'hotel');
  assert.ok(along.length >= 90 && along.filter(h => h.kind === 'shop').length >= 30, `${along.length} blocks along the Avenue du Lac`);
  const [run] = plan.streets.filter(s => s.kind === 'promenade'), path = lakefrontPath();
  assert.ok(run.points === path && path.length >= 120);
  for (const [x, z] of path) {
    assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.2, `promenade in the lake at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(groundHeight(x + sx * 40, z + sz * 40) <= WATER_LEVEL + 1.5, `the lake within 40 m of the promenade at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  const lakefront = hotels.filter(h => Math.abs(h.x - plan.station.x) > 1);
  assert.ok(lakefront.length >= 40 && plan.posts.length > 120, `${lakefront.length} hotels on the lakefront`);
  for (const h of lakefront) assert.ok(path.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 40) && groundHeight(h.x + sx * 70, h.z + sz * 70) <= WATER_LEVEL + 1.5 && offLac(h.x, h.z) > 44, 'hotels face the lake across the promenade, clear of the avenue');
  for (const b of plan.benches) assert.ok(b.y > groundHeight(b.x, b.z));
  assert.ok(!SHORE.villages.includes(7) && shoreHamlets().every(h => Math.hypot(h.x - PORT_SEREIN.x, h.z - PORT_SEREIN.z) > 2500), 'Port Serein\'s shore hamlet gives way to the lakefront');
});

test('every house on dry ground off the church, the village square and the landmarks, inside the ground the town keeps for itself; the scenery is a handful of draws', () => {
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(g >= WATER_LEVEL + 1.8 && h.base < g && h.base > g - 4, `${h.kind} at ${h.x.toFixed(0)}, ${h.z.toFixed(0)} floats, sinks or stands in the lake`);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.6);
    assert.ok(!nearChurch(h.x, h.z) && !onSquare(h.x, h.z) && !onLandmark(h.x, h.z) && !onStationSquare(h.x, h.z), 'off what is taken');
    assert.ok(inPortSerein(h.x, h.z), 'inside the ground the town keeps for itself');
  }
  for (const t of plan.trees) assert.ok(groundHeight(t[0], t[2]) >= WATER_LEVEL + 1.5 && t[5] === 1);
  assert.ok(!inPortSerein(-9200, 19400) && !inPortSerein(-11500, 21300) && !inPortSerein(-6000, 19000), 'the fields beyond stay as they are');
  const scene = new THREE.Scene(), group = buildPortSerein(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 16, `${draws.length} draws`);
  for (const name of ['port serein lanes', 'port serein promenade', 'port serein avenues', 'port serein pavements', 'port serein cars', 'port serein station', 'port serein kiosk', 'port serein balustrade', 'port serein lamps', 'lamp glow', 'port serein benches']) assert.ok(draws.includes(name), name);
  assert.equal(portSereinPlan().houses.length, portSereinPlan().houses.length);
});
