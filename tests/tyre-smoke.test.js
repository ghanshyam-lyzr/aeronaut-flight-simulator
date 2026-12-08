import test from 'node:test';
import assert from 'node:assert/strict';
import { smokeBurst, SMOKE } from '../src/tyre-smoke.js';
import { aircraftType } from '../src/fleet.js';

const trainer = aircraftType('trainer'), jet = aircraftType('jet'), helicopter = aircraftType('helicopter');

test('faster and firmer touchdowns raise more tyre smoke', () => {
  const gentle = smokeBurst({ sink: .4, speed: 25, time: 10 }, trainer), firm = smokeBurst({ sink: 2.6, speed: 50, time: 10 }, trainer);
  assert.equal(gentle.kind, 'smoke');
  assert.ok(firm.puffs.length > gentle.puffs.length);
  assert.ok(firm.strength > gentle.strength);
  for (const burst of [gentle, firm]) assert.ok(burst.puffs.length >= SMOKE.puffs.min && burst.puffs.length <= SMOKE.puffs.max);
});

test('puffs leave both main wheels, behind the centre, and live a bounded time', () => {
  const { puffs } = smokeBurst({ sink: 1.5, speed: 60, time: 4 }, jet);
  assert.ok(puffs.some(p => p.x < 0) && puffs.some(p => p.x > 0));
  for (const p of puffs) {
    assert.ok(p.z > 0, 'aft of the centre of gravity');
    assert.ok(p.life >= SMOKE.life.min && p.life <= SMOKE.life.max);
    assert.ok(p.size > 0 && p.grow > 0 && p.rise > 0 && p.delay >= 0);
  }
});

test('skids raise dust rather than tyre smoke', () => {
  const burst = smokeBurst({ sink: 1, speed: 1, time: 3 }, helicopter);
  assert.equal(burst.kind, 'dust');
  assert.ok(burst.puffs.every(p => p.carry < .1));
});

test('Performance quality releases fewer puffs, and a burst is the same every time', () => {
  const record = { sink: 2, speed: 45, time: 8.5 };
  assert.ok(smokeBurst(record, trainer, 'low').puffs.length < smokeBurst(record, trainer, 'high').puffs.length);
  assert.deepEqual(smokeBurst(record, trainer), smokeBurst(record, trainer));
  assert.ok(smokeBurst(record, trainer, 'high').puffs.length <= SMOKE.pool);
});
