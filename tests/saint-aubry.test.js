import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SAINT_AUBRY, saintAubryPlan, inSaintAubry, onStationSquare, offGare, offPlateau, terracePaths } from '../src/saint-aubry.js';
import { buildSaintAubry } from '../src/saint-aubry-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { RAIL_ROUTES, nearChurch, onLandmark } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { cornersOf } from '../src/city.js';

const blocked = (x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z);
const plan = saintAubryPlan(blocked);
const route = RAIL_ROUTES.find(r => r.line.name === 'Ligne de la Calme'), terminus = route.at(route.length), village = villageSquares().find(s => s.village === 15);
const hotels = plan.houses.filter(h => h.kind === 'hotel'), [gare, plateau] = plan.streets.filter(s => s.kind === 'avenue'), [sx, sz] = SAINT_AUBRY.terrace.scan;

test('a station square at the end of the line with the Hôtel de la Gare, and the Avenue de la Gare from it to the village square', () => {
  const s = plan.station;
  assert.ok(Math.hypot(s.x - terminus.x, s.z - terminus.z) < 120, 'the square beside the end of the line');
  const hotel = hotels.find(h => Math.abs(h.x - s.x) < 1 && h.z < s.z - s.d / 2);
  assert.ok(hotel && hotel.top - groundHeight(hotel.x, hotel.z) > 15, 'five storeys along the square\'s north side');
  const [ax, az] = SAINT_AUBRY.gare.from, [bx, bz] = SAINT_AUBRY.gare.to;
  assert.ok(onStationSquare(ax, az, 4) && Math.hypot(bx - village.x, bz - village.z) < village.radius + 12 && Math.hypot(gare.points.at(-1)[0] - bx, gare.points.at(-1)[1] - bz) < 1);
  const along = plan.houses.filter(h => offGare(h.x, h.z) < 28 && h.kind !== 'hotel');
  assert.ok(along.length >= 50 && along.filter(h => h.kind === 'shop').length >= 20, `${along.length} blocks along the Avenue de la Gare`);
  assert.ok(plan.cars.filter(c => onStationSquare(c.x, c.z)).length === 5 && plan.cars.length >= 200);
  assert.ok(Math.abs(s.tilt) < .1 && Math.abs(s.roll) < .1);
});

test('the Promenade de la Terrasse follows the rim of the plateau either side of the station, the lowland within 40 m of every point, with a balustrade, benches facing the view and hotels behind', () => {
  const runs = terracePaths(), promenades = plan.streets.filter(s => s.kind === 'promenade');
  assert.equal(runs.length, 2); assert.equal(promenades.length, 2);
  for (const pts of runs) {
    assert.ok(pts.length >= 60);
    for (const [x, z] of pts) {
      assert.ok(groundHeight(x, z) >= SAINT_AUBRY.terrace.rim, `promenade below the rim at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      assert.ok(groundHeight(x + sx * 40, z + sz * 40) < SAINT_AUBRY.terrace.rim, `the drop within 40 m of the promenade at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      assert.ok(Math.hypot(x - terminus.x, z - terminus.z) > 90, 'clear of the station');
    }
  }
  const terrace = hotels.filter(h => Math.abs(h.x - plan.station.x) > 1);
  assert.ok(terrace.length >= 35 && plan.posts.length > 150, `${terrace.length} hotels on the terrace`);
  for (const h of terrace) assert.ok(runs.some(r => r.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 40)) && groundHeight(h.x + sx * 80, h.z + sz * 80) < SAINT_AUBRY.terrace.rim && offGare(h.x, h.z) > 44 && offPlateau(h.x, h.z) > 44, 'hotels face the view across the promenade, clear of the avenues');
  for (const b of plan.benches) assert.ok(b.y > groundHeight(b.x, b.z));
});

test('the Boulevard du Plateau crosses the avenue from the fields to the rim, lined with blocks; every house on its own ground off the church, the old square and the railway', () => {
  assert.ok(plateau.points[0][1] === SAINT_AUBRY.plateau.from[1] && plateau.points.at(-1)[1] === SAINT_AUBRY.plateau.to[1]);
  const along = plan.houses.filter(h => offPlateau(h.x, h.z) < 28 && h.kind !== 'hotel');
  assert.ok(along.length >= 70 && along.filter(h => h.kind === 'shop').length >= 20, `${along.length} blocks along the boulevard`);
  for (const h of along) assert.ok(offGare(h.x, h.z) > 32, 'clear of the crossing');
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(h.base < g && h.base > g - 4);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(Math.abs(groundHeight(x, z) - g) < 4.2);
    assert.ok(!blocked(h.x, h.z) && !onStationSquare(h.x, h.z) && inSaintAubry(h.x, h.z));
  }
  for (const t of plan.trees) assert.ok(t[5] === 1);
  assert.ok(!inSaintAubry(47900, 19500) && !inSaintAubry(49000, 21200) && !inSaintAubry(46800, 20400), 'the fields and the lowland beyond stay as they are');
  const scene = new THREE.Scene(), group = buildSaintAubry(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 16, `${draws.length} draws`);
  for (const name of ['saint aubry lanes', 'saint aubry promenade', 'saint aubry avenues', 'saint aubry pavements', 'saint aubry cars', 'saint aubry station', 'saint aubry kiosk', 'saint aubry balustrade', 'saint aubry lamps', 'lamp glow', 'saint aubry benches']) assert.ok(draws.includes(name), name);
  assert.equal(saintAubryPlan(blocked).houses.length, plan.houses.length, 'the same every time');
});
