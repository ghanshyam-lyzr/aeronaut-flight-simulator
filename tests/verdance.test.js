import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VERDANCE, verdancePlan, inVerdance, onStationSquare, offGare, offVal } from '../src/verdance.js';
import { buildVerdance } from '../src/verdance-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { houseLook } from '../src/house-kit.js';
import { RAIL_ROUTES, nearChurch, onLandmark } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { cornersOf } from '../src/city.js';
import { inRiver as river } from '../src/world.js';

const plan = verdancePlan((x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z), river);
const route = RAIL_ROUTES.find(r => r.line.name === 'Ligne de Verdance'), terminus = route.at(route.stops[0]), village = villageSquares().find(s => s.village === 4);
const hotels = plan.houses.filter(h => h.kind === 'hotel'), [gare, val] = plan.streets.filter(s => s.kind === 'avenue');

test('a station square east of the terminus with the Hôtel de la Gare, and the Avenue de la Gare over the railway and the river to the village square', () => {
  const s = plan.station;
  assert.ok(s.x > terminus.x + 40 && s.x < terminus.x + 120 && Math.abs(s.z - terminus.z) < 60, 'the square beside the platform, on the dry side of the track');
  const hotel = hotels.find(h => Math.abs(h.x - s.x) < 1 && h.z < s.z - s.d / 2);
  assert.ok(hotel && hotel.top - groundHeight(hotel.x, hotel.z) > 15 && houseLook(hotel).kit === 'timberShop', 'five storeys in the alpine timber look');
  const [ax, az] = VERDANCE.gare.from, [bx, bz] = VERDANCE.gare.to;
  assert.ok(onStationSquare(ax, az, 4) && Math.hypot(bx - village.x, bz - village.z) < village.radius + 12 && Math.hypot(gare.points.at(-1)[0] - bx, gare.points.at(-1)[1] - bz) < 1);
  assert.ok(plan.cars.filter(c => onStationSquare(c.x, c.z)).length === 4 && plan.cars.length >= 250);
});

test('the avenue crosses the Verdance on a bridge: its points over the water carry the deck\'s height, nothing of the kerb stands in the river', () => {
  assert.ok(plan.bridges.length >= 1, 'a bridge');
  for (const br of plan.bridges) {
    const [fx, fz] = br.from, [tx, tz] = br.to, mx = (fx + tx) / 2, mz = (fz + tz) / 2;
    assert.ok(river(mx, mz) && !river(fx, fz) && !river(tx, tz), 'from bank to bank');
    assert.ok(br.y > groundHeight(fx, fz) + 1 && br.y > groundHeight(tx, tz) + 1 && br.y > groundHeight(mx, mz) + 3, 'the deck above both banks and the water');
    assert.equal(br.width, VERDANCE.gare.width + 2);
  }
  const over = gare.points.filter(p => p.length === 3);
  assert.ok(over.length >= 3 && over.every(p => p[2] === plan.bridges[0].y), 'the carriageway level over the river');
  for (const c of plan.cars) assert.ok(!river(c.x, c.z));
  for (const l of plan.lamps) assert.ok(!river(l.x, l.z) && l.y > groundHeight(l.x, l.z));
  for (const t of plan.trees) assert.ok(!river(t[0], t[2]) && t[5] === 0, 'spruces on dry ground');
  assert.ok(val.points.every(p => p.length === 2), 'the boulevard keeps to the west bank');
});

test('chalet blocks with shopfronts line both avenues, cross lanes of chalets off them, every one on its own ground off the river, the church and the old square', () => {
  const onGare = plan.houses.filter(h => offGare(h.x, h.z) < 28 && h.kind !== 'hotel'), onVal = plan.houses.filter(h => offVal(h.x, h.z) < 28 && h.kind !== 'hotel');
  assert.ok(onGare.length >= 40 && onVal.length >= 150, `${onGare.length} along the avenue, ${onVal.length} along the boulevard`);
  assert.ok(onGare.filter(h => h.kind === 'shop').length >= 15 && onVal.filter(h => h.kind === 'shop').length >= 30);
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(houseLook(h).kit.startsWith('timber'), 'the alpine timber kit');
    assert.ok(h.base < g && h.base > g - 4);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(Math.abs(groundHeight(x, z) - g) < 4.2 && !river(x, z));
    assert.ok(!nearChurch(h.x, h.z) && !onSquare(h.x, h.z) && !onLandmark(h.x, h.z) && !onStationSquare(h.x, h.z) && inVerdance(h.x, h.z));
  }
  assert.ok(plan.houses.filter(h => h.kind === 'house').length >= 300 && plan.streets.filter(s => s.kind === 'lane').length >= 40);
  assert.ok(!inVerdance(-22400, 1500) && !inVerdance(-21500, 3400) && !inVerdance(-23000, 2600), 'the valley beyond stays as it is');
  const scene = new THREE.Scene(), group = buildVerdance(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 14, `${draws.length} draws`);
  for (const name of ['verdance lanes', 'verdance avenues', 'verdance pavements', 'verdance bridges', 'verdance cars', 'verdance station', 'verdance kiosk', 'verdance lamps', 'lamp glow', 'verdance benches']) assert.ok(draws.includes(name), name);
});
