import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BELLARIVE, bellarivePlan, inBellarive, offLac, offRives, lacTo, lakefrontPath } from '../src/bellarive.js';
import { buildBellarive } from '../src/bellarive-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { nearChurch, onLandmark } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { shoreHamlets, SHORE } from '../src/shore-hamlets.js';
import { cornersOf } from '../src/city.js';

const plan = bellarivePlan((x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z));
const village = villageSquares().find(s => s.village === 8), hotels = plan.houses.filter(h => h.kind === 'hotel'), [sx, sz] = BELLARIVE.lakefront.scan;
const [lac, rives] = plan.streets.filter(s => s.kind === 'avenue');

test('the Avenue du Lac runs from the village square down to the shore and the Boulevard des Rives crosses it along the shore, both lined with blocks, shops, trees, lamps and cars', () => {
  const [ax, az] = BELLARIVE.lac.from, [tx, tz] = lacTo();
  assert.ok(Math.hypot(ax - village.x, az - village.z) < 40 && Math.hypot(lac.points.at(-1)[0] - tx, lac.points.at(-1)[1] - tz) < 1);
  const [ux, uz] = [(tx - ax), (tz - az)].map((v, i, a) => v / Math.hypot(a[0], a[1]));
  assert.ok(groundHeight(tx, tz) > WATER_LEVEL + 1.5 && groundHeight(tx + ux * 60, tz + uz * 60) <= WATER_LEVEL + 1.5, 'the avenue ends at the shore');
  assert.ok(rives.points[0][0] === BELLARIVE.rives.from[0] && rives.points.at(-1)[1] === BELLARIVE.rives.to[1]);
  const onLac = plan.houses.filter(h => offLac(h.x, h.z) < 28 && h.kind !== 'hotel'), onRives = plan.houses.filter(h => offRives(h.x, h.z) < 28 && h.kind !== 'hotel');
  assert.ok(onLac.length >= 60 && onLac.filter(h => h.kind === 'shop').length >= 25, `${onLac.length} blocks along the avenue`);
  assert.ok(onRives.length >= 120 && onRives.filter(h => h.kind === 'shop').length >= 25, `${onRives.length} blocks along the boulevard`);
  for (const h of onLac) assert.ok(h.top - groundHeight(h.x, h.z) > 13 && offRives(h.x, h.z) > 32, 'four storeys and more, clear of the crossing');
  for (const h of onRives) assert.ok(offLac(h.x, h.z) > 32);
  assert.ok(plan.cars.length >= 250 && plan.trees.length >= 300 && plan.lamps.length >= 120 && plan.streets.filter(s => s.kind === 'lane').length >= 30);
});

test('the promenade follows the shore with the lake within 40 m of every point, a balustrade, benches facing the water and hotels facing the lake across it; the shore hamlet gives way', () => {
  const [run] = plan.streets.filter(s => s.kind === 'promenade'), path = lakefrontPath();
  assert.ok(run.points === path && path.length >= 150);
  for (const [x, z] of path) {
    assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.2, `promenade in the lake at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(groundHeight(x + sx * 40, z + sz * 40) <= WATER_LEVEL + 1.5, `the lake within 40 m of the promenade at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  assert.ok(hotels.length >= 40 && plan.posts.length > 150, `${hotels.length} hotels on the lakefront`);
  for (const h of hotels) assert.ok(path.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 40) && groundHeight(h.x + sx * 70, h.z + sz * 70) <= WATER_LEVEL + 1.5 && offLac(h.x, h.z) > 44 && offRives(h.x, h.z) > 44, 'hotels face the lake across the promenade, clear of the avenues');
  for (const b of plan.benches) assert.ok(b.y > groundHeight(b.x, b.z));
  assert.ok(SHORE.villages.length === 0 && shoreHamlets().length === 0, 'no shore hamlet stands on the lakefront');
});

test('every house on dry ground off the church, the village square and the landmarks, inside the ground the town keeps for itself; the scenery is a handful of draws', () => {
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(g >= WATER_LEVEL + 1.8 && h.base < g && h.base > g - 4, `${h.kind} at ${h.x.toFixed(0)}, ${h.z.toFixed(0)} floats, sinks or stands in the lake`);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.6);
    assert.ok(!nearChurch(h.x, h.z) && !onSquare(h.x, h.z) && !onLandmark(h.x, h.z) && inBellarive(h.x, h.z));
  }
  for (const t of plan.trees) assert.ok(groundHeight(t[0], t[2]) >= WATER_LEVEL + 1.5 && t[5] === 1);
  assert.ok(!inBellarive(11900, 21800) && !inBellarive(13000, 22300) && !inBellarive(10200, 21500), 'the fields beyond stay as they are');
  const scene = new THREE.Scene(), group = buildBellarive(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 12, `${draws.length} draws`);
  for (const name of ['bellarive lanes', 'bellarive promenade', 'bellarive avenues', 'bellarive pavements', 'bellarive cars', 'bellarive balustrade', 'bellarive lamps', 'lamp glow', 'bellarive benches']) assert.ok(draws.includes(name), name);
  assert.equal(bellarivePlan((x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z)).houses.length, plan.houses.length, 'the same every time');
});
