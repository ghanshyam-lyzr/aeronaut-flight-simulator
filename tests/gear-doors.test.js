import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createAircraft } from '../src/aircraft.js';
import { gearDoorOpening } from '../src/hd-kit.js';

const named = (root, name) => { const list = []; root.traverse(o => { if (o.name === name) list.push(o); }); return list; };
const low = o => { o.updateWorldMatrix(true, true); return new Box3().setFromObject(o).min.y; };

test('a gear door opens first and shuts only once its leg is home', () => {
  assert.equal(gearDoorOpening(0), 0); assert.equal(gearDoorOpening(1), 1);
  assert.equal(gearDoorOpening(0.14), 1, 'fully open before the leg is a seventh of the way out');
  assert.ok(gearDoorOpening(0.05) > 0 && gearDoorOpening(0.05) < 1);
});

for (const [id, count] of [['twin', 6], ['commuter', 6], ['regional', 2], ['jettrainer', 2], ['cargo', 2]]) {
  test(`${id}: ${count} wheel-well doors stand open with the gear down, swing open through the cycle and shut when it is up`, () => {
    const a = createAircraft(id), doors = named(a.group, 'gear door'), s = { grounded: true, gearDown: true, flightTime: 0, flaps: 0, bank: 0, pitch: 0, heading: 0, speed: 0 };
    assert.equal(doors.length, count);
    a.update(0.01, 0, s);
    const open = doors.map(low);
    Object.assign(s, { grounded: false, gearDown: false, flightTime: 10, speed: 60 });
    for (let i = 0; i < 120; i++) a.update(1 / 60, 0.7, s);
    assert.ok(Math.abs(a.gearPosition - 0.5) < 1e-9);
    doors.forEach((d, i) => assert.ok(Math.abs(low(d) - open[i]) < 1e-6, 'still open mid-cycle'));
    for (let i = 0; i < 150; i++) a.update(1 / 60, 0.7, s);
    assert.equal(a.gearPosition, 0);
    doors.forEach((d, i) => { assert.ok(Object.is(Math.abs(d.rotation.z), 0), 'shut'); assert.ok(low(d) > open[i] + 0.1, 'the free edge swings up flush'); });
    a.dispose();
  });
}
