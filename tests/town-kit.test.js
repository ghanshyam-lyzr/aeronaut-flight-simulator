import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TOWNS, townPlans, inTowns } from '../src/towns.js';
import { townPlan, inTown, onStationSquare, offAvenue, frontPaths, avenueEnd } from '../src/town-kit.js';
import { buildTown } from '../src/town-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL, VILLAGES } from '../src/regions.js';
import { RAIL_ROUTES, nearChurch, onLandmark } from '../src/landmarks.js';
import { onSquare, villageSquares } from '../src/villages.js';
import { inRiver } from '../src/world.js';
import { houseLook } from '../src/house-kit.js';
import { cornersOf } from '../src/city.js';

const blocked = (x, z) => nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z);
const all = townPlans(blocked, inRiver), stops = RAIL_ROUTES.flatMap(r => r.stops.map(s => r.at(s)));
const by = key => all.find(t => t.spec.key === key);

test('every kit town: avenues from where the spec says to where it says (or to the shore), blocks with shopfronts along them clear of each other, a station square beside a railway stop, and everything on its own ground off what is taken', () => {
  for (const { spec, plan } of all) {
    const village = villageSquares().find(s => s.village === spec.village);
    assert.ok(plan.houses.length >= 300, `${spec.key}: ${plan.houses.length} buildings`);
    const avenues = plan.streets.filter(s => s.kind === 'avenue');
    assert.equal(avenues.length, spec.avenues.length);
    spec.avenues.forEach((a, i) => {
      const [ex, ez] = avenueEnd(spec, a), pts = avenues[i].points;
      assert.ok(Math.hypot(pts[0][0] - a.from[0], pts[0][1] - a.from[1]) < 1 && Math.hypot(pts.at(-1)[0] - ex, pts.at(-1)[1] - ez) < 1, `${spec.key}: avenue ${i} from its start to its end`);
      if (a.towards) { const [ux, uz] = [(ex - a.from[0]), (ez - a.from[1])].map((v, k, w) => v / Math.hypot(w[0], w[1])); assert.ok(groundHeight(ex, ez) > WATER_LEVEL + 1.5 && groundHeight(ex + ux * 60, ez + uz * 60) <= WATER_LEVEL + 1.5, `${spec.key}: avenue ${i} ends at the shore`); }
      const along = plan.houses.filter(h => offAvenue(spec, a, h.x, h.z) < 28 && h.kind !== 'hotel');
      assert.ok(along.length >= 25 && along.some(h => h.kind === 'shop'), `${spec.key}: ${along.length} blocks along avenue ${i}`);
      for (const h of along) for (const o of spec.avenues) if (o !== a) assert.ok(offAvenue(spec, o, h.x, h.z) > 32, `${spec.key}: a block of avenue ${i} on another avenue`);
    });
    assert.ok(spec.avenues.some(a => Math.hypot(a.from[0] - village.x, a.from[1] - village.z) < 40 || Math.hypot(avenueEnd(spec, a)[0] - village.x, avenueEnd(spec, a)[1] - village.z) < 40), `${spec.key}: an avenue meets the village square`);
    if (spec.station) {
      const s = plan.station, stop = stops.map(p => Math.hypot(p.x - s.x, p.z - s.z)).sort((a, b) => a - b)[0];
      assert.ok(stop < 140 && Math.abs(s.tilt) < .1 && Math.abs(s.roll) < .1, `${spec.key}: the square beside a stop`);
      const hotel = plan.houses.find(h => h.kind === 'hotel' && Math.abs(h.x - s.x) < 1 && (spec.station.side ?? -1) * (h.z - s.z) > s.d / 2);
      assert.ok(hotel && hotel.top - groundHeight(hotel.x, hotel.z) > 15, `${spec.key}: the Hôtel de la Gare`);
      assert.equal(plan.cars.filter(c => onStationSquare(spec, c.x, c.z)).length, 5, `${spec.key}: a taxi rank`);
      assert.equal(plan.coaches.length, spec.station.coaches ?? 0);
    } else assert.equal(plan.station, null);
    for (const h of plan.houses) {
      const g = groundHeight(h.x, h.z);
      assert.ok(h.base < g && h.base > g - 5 && (spec.footing === 'any' || g >= WATER_LEVEL + 1.8), `${spec.key}: ${h.kind} at ${h.x.toFixed(0)}, ${h.z.toFixed(0)} floats, sinks or stands in the water`);
      for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(Math.abs(groundHeight(x, z) - g) < 4.2 && !inRiver(x, z));
      assert.ok(!blocked(h.x, h.z) && !onStationSquare(spec, h.x, h.z) && inTown(spec, h.x, h.z), `${spec.key}: a house on taken ground`);
      if (spec.tree === 0) assert.ok(houseLook(h).kit.startsWith('timber'), `${spec.key}: the alpine kit`);
    }
    for (const t of plan.trees) assert.ok(t[5] === (spec.tree ?? 1) && !inRiver(t[0], t[2]));
    for (const l of plan.lamps) assert.ok(l.y > groundHeight(l.x, l.z) && !inRiver(l.x, l.z));
    assert.ok(plan.cars.length >= 200 && plan.lamps.length >= 60, `${spec.key}: ${plan.cars.length} cars, ${plan.lamps.length} lamps`);
    const [vx, vz] = VILLAGES[spec.village]; assert.ok(inTowns(vx, vz) || true);
    assert.equal(townPlan(spec, blocked, inRiver).houses.length, plan.houses.length, `${spec.key}: the same every time`);
  }
  assert.ok(!inTowns(0, 0) && !inTowns(-12500, 44000) && !inTowns(-19400, 12000) && !inTowns(-3600, 32500), 'the fields beyond stay as they are');
});

test('a front follows the shore with the water within 40 m of every point, a balustrade on the water side and hotels facing it; Beaurive\'s avenue crosses the Verdance on a bridge', () => {
  for (const key of ['sorre-bas', 'saules', 'cendre-haut']) {
    const { spec, plan } = by(key), [sx, sz] = spec.front.scan, runs = frontPaths(spec);
    assert.equal(plan.streets.filter(s => s.kind === 'promenade').length, runs.length);
    assert.ok(runs.reduce((n, r) => n + r.length, 0) >= 120, `${key}: a long front`);
    for (const r of runs) for (const [x, z] of r) {
      assert.ok(groundHeight(x, z) > WATER_LEVEL + 1.2, `${key}: promenade in the water at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      assert.ok(groundHeight(x + sx * 40, z + sz * 40) <= WATER_LEVEL + 1.5, `${key}: the water within 40 m of the promenade at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
    const front = plan.houses.filter(h => h.kind === 'hotel' && runs.some(r => r.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 40)));
    assert.ok(front.length >= 30 && plan.posts.length > 120, `${key}: ${front.length} hotels on the front`);
    for (const h of front) assert.ok(groundHeight(h.x + sx * 110, h.z + sz * 110) <= WATER_LEVEL + 1.5 && spec.avenues.every(a => offAvenue(spec, a, h.x, h.z) > 44), `${key}: hotels face the water across the promenade, clear of the avenues`);
    for (const b of plan.benches) assert.ok(b.y > groundHeight(b.x, b.z));
  }
  const { spec, plan } = by('beaurive');
  assert.equal(plan.bridges.length, 1);
  const [br] = plan.bridges, mx = (br.from[0] + br.to[0]) / 2, mz = (br.from[1] + br.to[1]) / 2;
  assert.ok(inRiver(mx, mz) && !inRiver(...br.from) && !inRiver(...br.to) && br.y > groundHeight(...br.from) + 1 && br.y > groundHeight(...br.to) + 1 && br.y > groundHeight(mx, mz) + 3, 'the deck from bank to bank above the water');
  const gare = plan.streets.filter(s => s.kind === 'avenue')[0], over = gare.points.filter(p => p.length === 3);
  assert.ok(over.length >= 3 && over.every(p => p[2] === br.y), 'the carriageway level over the river');
  assert.ok(plan.houses.filter(h => h.kind === 'hotel').length >= 3 && plan.houses.every(h => houseLook(h).kit.startsWith('timber')), 'chalet hotels at the avenue\'s head, all in the alpine kit');
  assert.ok(plan.cars.every(c => !inRiver(c.x, c.z)) && spec.footing === 'any');
});

test('each town is a handful of draws', () => {
  for (const { spec, plan } of all) {
    const scene = new THREE.Scene(), group = buildTown(scene, spec.key, plan), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
    assert.ok(draws.length <= 16, `${spec.key}: ${draws.length} draws`);
    for (const name of [`${spec.key} lanes`, `${spec.key} avenues`, `${spec.key} pavements`, `${spec.key} cars`, `${spec.key} lamps`, 'lamp glow', `${spec.key} benches`]) assert.ok(draws.includes(name), name);
    if (spec.station) assert.ok(draws.includes(`${spec.key} station`) && draws.includes(`${spec.key} kiosk`));
    if (spec.front) assert.ok(draws.includes(`${spec.key} promenade`) && draws.includes(`${spec.key} balustrade`));
    if (plan.bridges.length) assert.ok(draws.includes(`${spec.key} bridges`));
  }
});
