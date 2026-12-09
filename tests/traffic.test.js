import test from 'node:test';
import assert from 'node:assert/strict';
import { trafficRuns, groundHeight } from '../src/world.js';
import { TRAFFIC, vehicles, vehiclePose, makeRun } from '../src/traffic.js';
import { AIRPORTS, footprint, localCoordinates } from '../src/airports.js';

const runs = trafficRuns(), fleet = vehicles(runs);

test('the roads carry traffic, the same every time', () => {
  const km = runs.reduce((sum, r) => sum + r.length, 0) / 1000;
  assert.ok(km > 200, `${km.toFixed(0)} km of road`);
  assert.ok(fleet.length > km * 1000 / TRAFFIC.spacing * .8, `${fleet.length} vehicles`);
  assert.deepEqual(vehicles(runs).map(v => v.start), fleet.map(v => v.start));
  const lorries = fleet.filter(v => v.lorry).length / fleet.length;
  assert.ok(lorries > .08 && lorries < .25, `${lorries.toFixed(2)} lorries`);
});

test('vehicles stay on the road surface and off the airfields', () => {
  for (const v of fleet.slice(0, 200)) for (let t = 0; t < 600; t += 23) {
    const { x, y, z } = vehiclePose(v, t), where = `${x.toFixed(0)}, ${z.toFixed(0)}`;
    // On the road or a bridge deck, never buried: at most the lane's camber below the ground beside the centreline.
    assert.ok(y >= Math.max(groundHeight(x, z), 10) - 1.5, `under the ground at ${where}`);
    for (const a of AIRPORTS) {
      const { along, cross } = localCoordinates(a, x, z), f = footprint(a);
      assert.ok(!(along > f.along[0] && along < f.along[1] && cross > f.cross[0] && cross < f.cross[1]), `on ${a.id} at ${where}`);
    }
  }
});

test('a vehicle drives its run end to end and back, keeping right', () => {
  const run = makeRun([[0, 0, 20], [1000, 0, 20]]), v = { run, start: 0, speed: 20 };
  const out = vehiclePose(v, 10), back = vehiclePose(v, 60);
  assert.ok(Math.abs(out.x - 200) < 1e-6 && out.z > 0, 'eastbound keeps to the south side');
  assert.ok(Math.abs(back.x - 800) < 1e-6 && back.z < 0, 'westbound keeps to the north side');
  assert.ok(Math.abs(out.heading) < 1e-9 && Math.abs(Math.abs(back.heading) - Math.PI) < 1e-9);
});
