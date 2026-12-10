import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { carGeometry, vanGeometry, busGeometry, lorryGeometry, tractorGeometry, TRACTORS, tractorCell, tractorPose } from '../src/vehicles.js';
import { trafficRuns, groundHeight, VEHICLE_LENGTH } from '../src/world.js';
import { vehicles, TRAFFIC } from '../src/traffic.js';

test('each vehicle stands on its wheels, nose to +z, as long as the traffic code thinks it is', () => {
  for (const [kind, make] of [['car', carGeometry], ['van', vanGeometry], ['bus', busGeometry], ['lorry', lorryGeometry], ['tractor', tractorGeometry]]) {
    const g = make();
    g.computeBoundingBox();
    const s = g.boundingBox.getSize(new THREE.Vector3());
    assert.ok(Math.abs(g.boundingBox.min.y) < .05, `${kind} on the ground`);
    assert.ok(Math.abs(s.z - VEHICLE_LENGTH[kind]) < VEHICLE_LENGTH[kind] * .25, `${kind}: ${s.z} m long`);
    assert.ok(s.z > s.x, `${kind} longer than wide`);
    // Body parts carry white vertex colour so the instance colour tints them; glass and tyres are dark.
    const c = g.attributes.color;
    let white = 0, dark = 0;
    for (let i = 0; i < c.count; i++) { if (c.getX(i) === 1) white++; if (c.getX(i) < .1) dark++; }
    assert.ok(white > 0 && dark > 0, kind);
  }
});

test('the roads are busy with cars, vans, postbuses and lorries', () => {
  const runs = trafficRuns(), fleet = vehicles(runs), km = runs.reduce((s, r) => s + r.length, 0) / 1000;
  assert.ok(fleet.length > km * 1000 / TRAFFIC.spacing * .8, `${fleet.length}`);
  assert.ok(fleet.length > 2500);
  const kinds = new Set(fleet.map(v => v.kind));
  for (const kind of ['car', 'van', 'bus', 'lorry']) assert.ok(kinds.has(kind), kind);
  for (const v of fleet) assert.equal(v.lorry, v.kind === 'lorry');
});

test('tractors work the ploughed, drilled and mown fields, up and down within them', () => {
  let all = [];
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) all = all.concat(tractorCell(Math.floor(-24000 / TRACTORS.cell) + i, Math.floor(0 / TRACTORS.cell) + j, groundHeight));
  assert.ok(all.length > 20, `${all.length}`);
  assert.deepEqual(tractorCell(-40, 3, groundHeight), tractorCell(-40, 3, groundHeight));
  for (const t of all) {
    assert.ok(t.crop >= .32 && t.crop < .82 && !(t.crop >= .46 && t.crop < .58), 'not on pasture, maize, rape or orchards');
    for (let time = 0; time < 400; time += 17) {
      const p = tractorPose(t, time);
      assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < t.half + TRACTORS.lanes * TRACTORS.lane);
    }
  }
});
