import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createAircraft } from '../src/aircraft.js';

const named = (root, name) => { const list = []; root.traverse(o => { if (o.name === name) list.push(o); }); return list; };
const centre = o => { o.updateWorldMatrix(true, true); return new Box3().setFromObject(o).getCenter(new Vector3()); };
function settle(a, flaps, seconds = 6) {
  for (let i = 0; i < seconds * 30; i++) a.update(1 / 30, 0.5, { flightTime: 10, grounded: false, gearDown: true, flaps, speed: 60, bank: 0, pitch: 0, heading: 0 });
}

for (const [id, minTravel, slats] of [['regional', 0.35, 4], ['widebody', 0.8, 2], ['commuter', 0.25, 0], ['cargo', 0.4, 0], ['trainer', 0.05, 0]]) {
  test(`${id}: Fowler flaps run aft and down as they lower${slats ? ', and the slats droop forward with the first stage' : ''}`, () => {
    const a = createAircraft(id), flaps = named(a.group, 'flap'), slat = named(a.group, 'slat');
    assert.equal(flaps.length, 2); assert.equal(slat.length, slats);
    settle(a, 0);
    const up = flaps.map(centre), slatUp = slat.map(centre);
    settle(a, 2);
    flaps.forEach((f, i) => {
      const moved = centre(f).sub(up[i]);
      assert.ok(moved.z > minTravel, `${id} flap runs aft ${moved.z.toFixed(2)} m`);
      assert.ok(moved.y < 0, `${id} flap lowers`);
    });
    slat.forEach((s, i) => { const moved = centre(s).sub(slatUp[i]); assert.ok(moved.z < -0.05 && moved.y < 0, `${id} slat ${i} forward and down`); });
    settle(a, 0, 10);
    flaps.forEach((f, i) => assert.ok(centre(f).distanceTo(up[i]) < 1e-6, 'stowed again'));
    slat.forEach((s, i) => assert.ok(centre(s).distanceTo(slatUp[i]) < 1e-6, 'slats stowed again'));
    a.dispose();
  });
}

test('slats deploy fully with the first flap stage', () => {
  const a = createAircraft('regional'), [first] = named(a.group, 'slat');
  settle(a, 0); const up = centre(first);
  settle(a, 1); const one = centre(first).sub(up).length();
  settle(a, 2); const two = centre(first).sub(up).length();
  assert.ok(one > 0.05 && Math.abs(two - one) < 1e-6, `${one} vs ${two}`);
  a.dispose();
});
