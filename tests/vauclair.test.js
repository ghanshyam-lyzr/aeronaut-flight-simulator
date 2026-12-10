import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VAUCLAIR, vauclairPlan, inVauclair, onVauclairSquare, offBoulevard } from '../src/vauclair.js';
import { buildVauclair } from '../src/vauclair-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { houseLook } from '../src/house-kit.js';
import { STRUCTURES, onLandmark, nearChurch } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { cornersOf } from '../src/city.js';

const plan = vauclairPlan((x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z));
const station = STRUCTURES.find(s => s.name === 'Téléphérique de Vauclair'), village = villageSquares().find(s => s.village === 12);
const hotels = plan.houses.filter(h => h.kind === 'hotel'), chalets = plan.houses.filter(h => h.kind === 'house');

test('a terrace square between the cable car station and the village, a grand hotel on its upslope side and a belvedere over the valley', () => {
  const sq = plan.square;
  assert.ok(sq.z < station.z - 40 && sq.z > village.z + 400, 'between the station and the village');
  assert.ok(sq.top >= groundHeight(sq.x - sq.w / 2, sq.z) && sq.top > groundHeight(sq.x + sq.w / 2, sq.z) + 3 && sq.bed < groundHeight(sq.x + sq.w / 2, sq.z), 'level with the upslope edge, a wall on the valley side');
  const grand = hotels.find(h => h.d >= 50);
  assert.ok(grand && grand.x < sq.x - sq.w / 2 && Math.abs(grand.z - sq.z) < 1 && grand.top - groundHeight(grand.x, grand.z) > 19, 'the grand hotel of six storeys along the west side');
  assert.equal(houseLook(grand).kit, 'timberShop', 'in the alpine timber look');
  assert.ok(plan.posts.length >= 25 && plan.posts.every(p => Math.abs(p.x - (sq.x + sq.w / 2)) < 2 && p.y === sq.top), 'the balustrade along the valley edge');
  assert.ok(plan.benches.filter(b => onVauclairSquare(b.x, b.z)).every(b => b.rot === Math.PI / 2), 'benches facing the view');
  assert.equal(plan.coaches.length, VAUCLAIR.coaches);
  assert.ok(plan.coaches.every(c => onVauclairSquare(c.x, c.z)) && onVauclairSquare(plan.shelter.x, plan.shelter.z) && onVauclairSquare(plan.fountain.x, plan.fountain.z));
  assert.ok(Math.hypot(sq.x - station.x, sq.z - station.z) > station.radius + sq.d / 2, 'off the station');
});

test('the Route du Téléphérique runs from the square to the village square, lined with chalet hotels and apartment chalets, spruces and parked cars', () => {
  const [run] = plan.streets.filter(s => s.kind === 'avenue'), [ax, az] = VAUCLAIR.boulevard.from, [bx, bz] = VAUCLAIR.boulevard.to;
  assert.ok(run && onVauclairSquare(ax, az, 6) && Math.hypot(bx - village.x, bz - village.z) < 60);
  const along = plan.houses.filter(h => offBoulevard(h.x, h.z) < 28), boulevardHotels = along.filter(h => h.kind === 'hotel');
  assert.ok(along.length >= 24 && boulevardHotels.length === 4 && along.filter(h => h.kind === 'shop').length >= 8, `${along.length} along the boulevard, ${boulevardHotels.length} hotels`);
  for (const h of boulevardHotels) assert.ok(h.top - groundHeight(h.x, h.z) > 16 && Math.abs(h.z - az) < 80, 'the grand hotels at the square end');
  for (const h of along) assert.ok(houseLook(h).kit.startsWith('timber') && offBoulevard(h.x, h.z) > VAUCLAIR.boulevard.width / 2 + VAUCLAIR.boulevard.pavement, 'alpine timber, behind the pavement');
  assert.ok(plan.cars.length >= 30 && plan.cars.every(c => offBoulevard(c.x, c.z) < VAUCLAIR.boulevard.width / 2));
  const spruces = plan.trees.filter(t => offBoulevard(t[0], t[2]) < 10);
  assert.ok(spruces.length >= 40 && plan.trees.every(t => t[5] === 0), 'spruces, not planes');
});

test('a chalet quarter on lanes along the contours either side, every chalet on its own ground, off the roads, the church and the old square', () => {
  const q = VAUCLAIR.quarter, lanes = plan.streets.filter(s => s.kind === 'lane');
  assert.equal(lanes.length, q.lanes.length + q.cross.length * 2);
  assert.ok(chalets.length >= 250, `${chalets.length} chalets`);
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(h.base < g && h.base > g - 4, 'footing in the ground');
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(Math.abs(groundHeight(x, z) - g) < 3.2, 'on ground no steeper than its footing takes');
    assert.ok(!nearChurch(h.x, h.z) && !onSquare(h.x, h.z) && !onLandmark(h.x, h.z) && !onVauclairSquare(h.x, h.z), 'off what is taken');
    assert.ok(inVauclair(h.x, h.z), 'inside the ground the resort keeps for itself');
  }
  const onLanes = chalets.filter(h => q.lanes.some(lx => Math.abs(Math.abs(h.x - lx) - (q.lane / 2 + 2 + q.chalet.depth / 2)) < .01));
  assert.ok(onLanes.length >= 250 && onLanes.every(h => houseLook(h).kit === 'timber' && houseLook(h).balcony), 'timber chalets with balconies along the lanes');
  for (const h of onLanes) assert.ok(q.cross.every(cz => Math.abs(h.z - cz) > h.d / 2 + q.lane / 2), 'off the cross lanes');
  assert.ok(!inVauclair(VAUCLAIR.x, VAUCLAIR.z - 200) && !inVauclair(13000, -46500), 'the village\'s south and the slopes beyond stay as they are');
  const scene = new THREE.Scene(), group = buildVauclair(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 18, `${draws.length} draws`);
  for (const name of ['vauclair lanes', 'vauclair boulevard', 'vauclair pavements', 'vauclair terrace', 'vauclair square', 'vauclair balustrade', 'vauclair fountain', 'vauclair shelter', 'vauclair lamps', 'lamp glow', 'vauclair benches', 'vauclair coaches', 'vauclair cars']) assert.ok(draws.includes(name), name);
  assert.deepEqual(vauclairPlan().houses.length, vauclairPlan().houses.length);
});
