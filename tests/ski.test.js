import test from 'node:test';
import assert from 'node:assert/strict';
import { RESORT, skiLifts, skiPistes, skiVillage, onPiste, pisteGeometry } from '../src/ski.js';
import { groundHeight } from '../src/terrain.js';
import { gondolaPositions } from '../src/landmarks.js';
import { classifyGround, inRiver } from '../src/world.js';

const [bx, bz] = RESORT.base;

test('Argent 2000 sits in the cirque behind Mont Argent, its village on the cirque floor', () => {
  const y = groundHeight(bx, bz);
  assert.ok(y > 1350 && y < 1600, `${y}`);
  const village = skiVillage();
  assert.ok(village.length >= 40, `${village.length}`);
  for (const c of village) assert.ok(Math.hypot(c.x - bx, c.z - bz) < 340 && !onPiste(c.x, c.z));
  assert.deepEqual(village, skiVillage());
});

test('four chairlifts climb 500 m and more from the village to the ridges, their chairs going round', () => {
  const lifts = skiLifts();
  assert.equal(lifts.length, RESORT.lifts.length);
  for (const { route } of lifts) {
    const s = route.supports, rise = s.at(-1).ground - s[0].ground;
    assert.ok(rise > 450, `${rise}`);
    assert.ok(s.length >= 5);
    // The cable keeps clear of the slope.
    for (let u = .02; u < .98; u += .01) { const p = route.at(u); assert.ok(p.y - groundHeight(p.x, p.z) > RESORT.cable.clearance - 3, `${u}`); }
    const chairs = gondolaPositions(route, 37);
    assert.equal(chairs.length, RESORT.cable.cabins);
    assert.ok(chairs.some(c => c.side < 0) && chairs.some(c => c.side > 0));
  }
});

test('two pistes run down from each lift\'s top to the village, cleared of trees and ground cover', () => {
  const pistes = skiPistes();
  assert.equal(pistes.length, RESORT.lifts.length * 2);
  for (const p of pistes) {
    const start = p.path[0], end = p.path.at(-1);
    assert.ok(Math.hypot(end.x - bx, end.z - bz) <= RESORT.piste.arrive + 1, p.name);
    assert.ok(groundHeight(start.x, start.z) - groundHeight(end.x, end.z) > 400, p.name);
    for (const q of p.path.filter((_, i) => i % 7 === 0)) {
      assert.ok(onPiste(q.x, q.z) && inRiver(q.x, q.z), `${p.name}: trees kept off`);
      assert.equal(classifyGround(q.x, q.z), null);
    }
    // The snow faces up (but for a fold or two where a run turns a hairpin).
    const n = pisteGeometry(p.path).attributes.normal;
    let up = 0;
    for (let i = 0; i < n.count; i++) if (n.getY(i) > 0) up++;
    assert.ok(up > n.count * .97, `${p.name}: ${up} of ${n.count}`);
  }
  assert.ok(!onPiste(0, 0) && !onPiste(bx + 2000, bz + 2000));
});

test('a ski jump stands on the slope above the village, its inrun clear of the hill, falling steeply to the takeoff', async () => {
  const { skiJump } = await import('../src/ski.js');
  const { drawnHeight } = await import('../src/rivers.js');
  const j = skiJump(), drop = j.start.y - j.takeoff.y;
  assert.ok(drop > 60 && drop < 130, `${drop}`);
  for (const p of j.inrun) assert.ok(p.y > Math.max(groundHeight(p.x, p.z), drawnHeight(p.x, p.z)) + 2, 'trestled above the slope');
  // The landing hill runs on down towards the village.
  const end = j.hill.at(-1);
  assert.ok(Math.hypot(end.x - bx, end.z - bz) < Math.hypot(j.takeoff.x - bx, j.takeoff.z - bz));
  assert.ok(groundHeight(j.hill[0].x, j.hill[0].z) > groundHeight(end.x, end.z));
});

test('the floodlit runs and the lift stations give the night lights their lamps', async () => {
  const { skiLights } = await import('../src/ski.js');
  const { positions, tints, sizes } = skiLights(), n = positions.length / 3;
  assert.ok(n > 30);
  assert.equal(tints.length, n * 3); assert.equal(sizes.length, n);
  for (let i = 0; i < n; i++) assert.ok(Math.hypot(positions[i * 3] - bx, positions[i * 3 + 2] - bz) < 2600);
});
