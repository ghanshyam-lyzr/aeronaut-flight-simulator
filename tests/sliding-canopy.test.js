import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { EXPANDED_AIRCRAFT } from '../src/fleet-models.js';
import { canopyOpen, CANOPY_TRAVEL_TIME } from '../src/sliding-canopy.js';
import { createAircraft } from '../src/aircraft.js';

const BUBBLES = { aerobatic: 0.8, warbird: 0.9, racer: 0.75 };
const parked = { flightTime: 0, grounded: true, speed: 0, spool: 0.05, throttle: 0, gearDown: true, flaps: 0, bank: 0, pitch: 0, heading: 0 };

test('a canopy opens only when parked at idle on the ground', () => {
  assert.equal(canopyOpen(parked), true);
  for (const change of [{ grounded: false }, { speed: 3 }, { spool: 0.5 }, { crashed: true }]) assert.equal(canopyOpen({ ...parked, ...change }), false, JSON.stringify(change));
});

test('only the bubble-canopy aircraft slide theirs', () => {
  for (const id of EXPANDED_AIRCRAFT) {
    const a = createAircraft(id); a.update(0.01, 0, parked);
    assert.equal(a.canopy, id in BUBBLES ? 1 : null, id); a.dispose();
  }
});

for (const [id, slide] of Object.entries(BUBBLES)) test(`${id}: the canopy stands open when parked, closes as power comes up and stays shut in flight`, () => {
  const a = createAircraft(id), node = a.group.getObjectByName('sliding canopy');
  const glass = node.children.find(o => o.isMesh && /glass/i.test(Object.entries(a.materials).find(([, m]) => m === o.material)?.[0] ?? ''));
  assert.ok(glass, 'the bubble glass rides the sliding node');
  a.update(0.01, 0, { ...parked, flightTime: 1 }); a.update(0.01, 0, parked);
  assert.equal(a.canopy, 1); assert.ok(Math.abs(node.position.z - slide) < 1e-9, 'slid aft');
  const aftmost = () => { a.group.updateMatrixWorld(true); return new Box3().setFromObject(glass, true).min.z; };
  const open = aftmost();
  const s = { ...parked, flightTime: 1, spool: 0.6 };
  a.update(CANOPY_TRAVEL_TIME / 2, 0.6, s); assert.ok(Math.abs(a.canopy - 0.5) < 1e-9, 'closes at a steady rate');
  a.update(CANOPY_TRAVEL_TIME, 0.6, s); assert.equal(a.canopy, 0); assert.equal(node.position.z, 0);
  assert.ok(Math.abs(aftmost() - (open - slide)) < 0.05, 'back over the cockpit');
  a.update(5, 0.6, { ...s, grounded: false, spool: 0.2, speed: 60 }); assert.equal(a.canopy, 0, 'never opens in flight');
  a.update(5, 0, { ...s, spool: 0, speed: 8 }); assert.equal(a.canopy, 0, 'shut while taxiing');
  a.update(5, 0, { ...s, spool: 0, speed: 0 }); assert.equal(a.canopy, 1, 'opens again once stopped at idle');
  a.update(5, 0, { ...s, spool: 0, speed: 0, crashed: true }); assert.equal(a.canopy, 0);
  a.dispose();
});
