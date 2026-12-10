import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AURIN, aurinPlan, inAurin, onAurinSquare, onStationSquare, offAvenue } from '../src/aurin.js';
import { buildAurin } from '../src/aurin-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { STRUCTURES } from '../src/landmarks.js';
import { cornersOf } from '../src/city.js';

const plan = aurinPlan(), houses = plan.houses.filter(h => h.kind === 'house'), hotels = plan.houses.filter(h => h.kind === 'hotel' && h.z > 46000);
const inQuarter = h => Math.hypot(h.x - AURIN.quarter.x, h.z - AURIN.quarter.z) < AURIN.quarter.radius + 30, quarter = houses.filter(inQuarter);
const avenue = plan.houses.filter(h => offAvenue(h.x, h.z) < 28 && h.kind !== 'hotel'), seafront = plan.streets.filter(s => s.kind === 'promenade');
const harbour = STRUCTURES.find(s => s.type === 'harbour'), lighthouse = STRUCTURES.find(s => s.name === "Phare d'Aurin");

test('a harbour quarter of narrow houses behind the quay and a row of hotels along the seafront, the same every time', () => {
  assert.ok(quarter.length >= 300 && hotels.length >= 20, `${quarter.length} houses, ${hotels.length} hotels`);
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(g >= WATER_LEVEL + 1.8 && h.base < g && h.base > g - 4, `${h.kind} at ${h.x.toFixed(0)}, ${h.z.toFixed(0)} floats, sinks or stands in the sea`);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.6, 'every corner on dry ground');
    assert.ok(Math.hypot(h.x - harbour.x, h.z - harbour.z) > 60 || h.z < harbour.z - 40, `${h.kind} on the harbour at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}`);
    assert.ok(Math.hypot(h.x - lighthouse.x, h.z - lighthouse.z) > lighthouse.radius, 'off the lighthouse');
    assert.ok(!onAurinSquare(h.x, h.z) && !onStationSquare(h.x, h.z), 'off the squares');
    assert.ok(inAurin(h.x, h.z), 'inside the ground Aurin keeps for itself');
  }
  for (const h of quarter) assert.ok(h.top - groundHeight(h.x, h.z) > 9, 'quarter houses of three or four storeys');
  for (const h of plan.houses.filter(inQuarter)) assert.ok(offAvenue(h.x, h.z) > 28 || Math.abs(h.rot - Math.atan2(-100, 2531)) < .01, 'the quarter keeps behind the avenue\'s blocks');
  for (const h of hotels) assert.ok(h.top - groundHeight(h.x, h.z) > 15 && h.d >= 28, 'hotels five storeys, 30 m along the front');
  assert.deepEqual(aurinPlan().houses.length, plan.houses.length);
});

test('the promenade runs along the beach either side of the harbour, between the sea and the hotels, with its balustrade, lamps, benches and trees', () => {
  const runs = seafront;
  assert.equal(runs.length, 2);
  for (const run of runs) {
    for (const [x, z] of run.points) {
      assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.2, `promenade in the sea at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      assert.ok(groundHeight(x, z + 40) <= WATER_LEVEL + 1.5, `the sea within 40 m south of the promenade at ${x.toFixed(0)}`);
    }
    assert.ok(run.points.every(([x]) => Math.abs(x - harbour.x) > harbour.radius / 2), 'the quay takes the promenade\'s place at the harbour');
  }
  assert.ok(plan.posts.length > 100 && plan.lamps.length > 40 && plan.benches.length > 30 && plan.trees.length > 40);
  for (const h of hotels) assert.ok(runs.some(r => r.points.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 40)) && groundHeight(h.x, h.z + 60) <= WATER_LEVEL + 1.5, 'hotels face the sea across the promenade');
  for (const b of plan.benches) assert.ok(b.y > groundHeight(b.x, b.z));
  for (const t of plan.trees) assert.ok(groundHeight(t[0], t[2]) >= WATER_LEVEL + 1.5 && t[5] === 1);
});

test('the Avenue de la Gare runs from the station square to the harbour square, lined with blocks of flats, cross lanes, trees, lamps and parked cars', () => {
  const [run] = plan.streets.filter(s => s.kind === 'avenue'), [ax, az] = AURIN.avenue.from, [bx, bz] = AURIN.avenue.to;
  assert.ok(run && Math.hypot(run.points[0][0] - ax, run.points[0][1] - az) < 1 && Math.hypot(run.points.at(-1)[0] - bx, run.points.at(-1)[1] - bz) < 1);
  assert.ok(onStationSquare(ax, az, 1) && onAurinSquare(bx, bz, 1), 'from square to square');
  const flats = avenue.filter(h => h.d > 14), shops = flats.filter(h => h.kind === 'shop'), crossLanes = plan.streets.filter(s => s.kind === 'lane' && offAvenue(...s.points[0]) < 1);
  assert.ok(flats.length >= 150 && shops.length >= 40 && crossLanes.length >= 30, `${flats.length} blocks of flats, ${shops.length} with shops, ${crossLanes.length} cross lanes`);
  for (const h of flats) assert.ok(h.top - groundHeight(h.x, h.z) > 13 && offAvenue(h.x, h.z) > AURIN.avenue.width / 2 + AURIN.avenue.pavement, 'four or five storeys, behind the pavement');
  for (const h of shops) assert.ok(h.z > AURIN.avenue.flats.shops, 'shops on the seaward half');
  const sides = new Set(flats.map(h => Math.sign((h.x - ax) * (bz - az) - (h.z - az) * (bx - ax)))); assert.equal(sides.size, 2, 'blocks on both sides');
  const station = plan.houses.find(h => h.kind === 'hotel' && h.z < 44000);
  assert.ok(station && Math.abs(station.z - AURIN.station.z) < 1 && station.x > AURIN.station.x + AURIN.station.w / 2, 'the Hôtel de la Gare on the square\'s east side');
  assert.ok(plan.cars.length >= 200 && plan.cars.every(c => offAvenue(c.x, c.z) < AURIN.avenue.width / 2 || onStationSquare(c.x, c.z)), `${plan.cars.length} parked cars on the kerbs`);
  assert.ok(plan.trees.filter(t => offAvenue(t[0], t[2]) < AURIN.avenue.width / 2 + AURIN.avenue.pavement).length >= 240, 'plane trees along both pavements');
  assert.ok(plan.lamps.filter(l => offAvenue(l.x, l.z) < 9).length >= 80);
  assert.ok(Math.abs(plan.station.tilt) < .05 && plan.station.tilt < 0, 'the station square slab tilts down the plain');
});

test('the marina east of the harbour: a quay, a mole, pontoons and moored boats in water deep enough; the fish market hall by the harbour square', () => {
  const m = plan.marina;
  assert.ok(m.quay.x > harbour.x + harbour.radius / 2 - 60 && m.quay.top > WATER_LEVEL + 1 && m.quay.bed < WATER_LEVEL, 'the quay stands on the sea bed east of the harbour');
  assert.ok(m.moles.length >= 10 && m.moles.every(p => p.bed < groundHeight(p.x, p.z) && p.top > WATER_LEVEL + 1), 'the mole stands on the bed under each piece');
  assert.equal(m.pontoons.length, AURIN.marina.pontoons.length);
  assert.ok(m.boats.length >= 120 && m.boats.filter(b => b.sail).length >= 60, `${m.boats.length} boats`);
  for (const b of m.boats) {
    assert.ok(groundHeight(b.x, b.z) < WATER_LEVEL - .4, `boat on the sand at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`);
    assert.ok(b.x < AURIN.marina.mole.x - 8 && b.z < AURIN.marina.mole.to - 8 && b.x > harbour.x + 240, 'inside the mole, clear of the harbour');
  }
  assert.ok(m.boats.every(b => Math.hypot(b.x - m.club.x, b.z - m.club.z) > 12));
  const k = plan.market;
  assert.ok(k.y >= WATER_LEVEL + 2 && k.x < plan.square.x - plan.square.w / 2 - 10 && Math.abs(k.z - plan.square.z) < 1 && k.pillars.length === 12 && k.stalls.length === 14);
  assert.ok(plan.houses.every(h => Math.abs(h.x - k.x) > k.w / 2 + 4 || Math.abs(h.z - k.z) > k.d / 2 + 4), 'no house in the hall');
});

test('the harbour square before the quay has its fountain, and the scenery is a handful of draws', () => {
  assert.ok(onAurinSquare(plan.square.x, plan.square.z) && plan.square.z < harbour.z - 60 && plan.square.z > harbour.z - 160);
  assert.ok(Math.abs(plan.fountain.x - plan.square.x) < 1e-9 && groundHeight(plan.fountain.x, plan.fountain.z) >= WATER_LEVEL + 2);
  assert.equal(plan.benches.filter(b => Math.hypot(b.x - plan.square.x, b.z - plan.square.z) < 12).length, 4);
  const scene = new THREE.Scene(), group = buildAurin(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 32, `${draws.length} draws`);
  for (const name of ['aurin lanes', 'aurin promenade', 'aurin balustrade', 'aurin square', 'aurin lamps', 'lamp glow', 'aurin benches', 'aurin avenue', 'aurin pavements', 'aurin cars', 'aurin station', 'aurin kiosk', 'aurin marina', 'aurin pontoons', 'aurin boats', 'aurin masts', 'aurin market roof', 'aurin market pillars', 'aurin stalls']) assert.ok(draws.includes(name), name);
  assert.ok(!inAurin(AURIN.x, AURIN.z) && !inAurin(2000, 44000), 'the old town inland and the fields stay as they are');
});
