import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AURIN, aurinPlan, inAurin, onAurinSquare } from '../src/aurin.js';
import { buildAurin } from '../src/aurin-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { STRUCTURES } from '../src/landmarks.js';
import { cornersOf } from '../src/city.js';

const plan = aurinPlan(), houses = plan.houses.filter(h => h.kind === 'house'), hotels = plan.houses.filter(h => h.kind === 'hotel');
const harbour = STRUCTURES.find(s => s.type === 'harbour'), lighthouse = STRUCTURES.find(s => s.name === "Phare d'Aurin");

test('a harbour quarter of narrow houses behind the quay and a row of hotels along the seafront, the same every time', () => {
  assert.ok(houses.length >= 300 && hotels.length >= 20, `${houses.length} houses, ${hotels.length} hotels`);
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(g >= WATER_LEVEL + 1.8 && h.base < g && h.base > g - 4, `${h.kind} at ${h.x.toFixed(0)}, ${h.z.toFixed(0)} floats, sinks or stands in the sea`);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(groundHeight(x, z) >= WATER_LEVEL + 1.6, 'every corner on dry ground');
    assert.ok(Math.hypot(h.x - harbour.x, h.z - harbour.z) > 60 || h.z < harbour.z - 40, `${h.kind} on the harbour at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}`);
    assert.ok(Math.hypot(h.x - lighthouse.x, h.z - lighthouse.z) > lighthouse.radius, 'off the lighthouse');
    assert.ok(!onAurinSquare(h.x, h.z), 'off the square');
    assert.ok(inAurin(h.x, h.z), 'inside the ground Aurin keeps for itself');
  }
  for (const h of houses) assert.ok(Math.hypot(h.x - AURIN.quarter.x, h.z - AURIN.quarter.z) < AURIN.quarter.radius + 30 && h.top - groundHeight(h.x, h.z) > 9, 'quarter houses of three or four storeys');
  for (const h of hotels) assert.ok(h.top - groundHeight(h.x, h.z) > 15 && h.d >= 28, 'hotels five storeys, 30 m along the front');
  assert.deepEqual(aurinPlan().houses.length, plan.houses.length);
});

test('the promenade runs along the beach either side of the harbour, between the sea and the hotels, with its balustrade, lamps, benches and trees', () => {
  const runs = plan.streets.filter(s => s.kind === 'promenade');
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

test('the harbour square before the quay has its fountain, and the scenery is a handful of draws', () => {
  assert.ok(onAurinSquare(plan.square.x, plan.square.z) && plan.square.z < harbour.z - 60 && plan.square.z > harbour.z - 160);
  assert.ok(Math.abs(plan.fountain.x - plan.square.x) < 1e-9 && groundHeight(plan.fountain.x, plan.fountain.z) >= WATER_LEVEL + 2);
  assert.equal(plan.benches.filter(b => Math.hypot(b.x - plan.square.x, b.z - plan.square.z) < 12).length, 4);
  const scene = new THREE.Scene(), group = buildAurin(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 12, `${draws.length} draws`);
  for (const name of ['aurin lanes', 'aurin promenade', 'aurin balustrade', 'aurin square', 'aurin lamps', 'lamp glow', 'aurin benches']) assert.ok(draws.includes(name), name);
  assert.ok(!inAurin(AURIN.x, AURIN.z) && !inAurin(2000, 44000), 'the old town inland and the fields stay as they are');
});
