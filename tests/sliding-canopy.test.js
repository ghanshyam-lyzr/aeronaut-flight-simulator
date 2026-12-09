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

// High-wing cabins: the pilot's door, hinged at its front edge on the left, swings out when parked.
for (const id of ['trainer', 'bush']) test(`${id}: the left cabin door swings outward when parked and shuts for flight`, () => {
  const a = createAircraft(id), door = a.group.getObjectByName('cabin door');
  assert.ok(door && door.position.x < 0, 'hung on the left side');
  const rearEdge = () => { a.group.updateMatrixWorld(true); return new Box3().setFromObject(door, true); };
  a.update(0.01, 0, { ...parked, flightTime: 1, spool: 0.6 }); a.update(0.01, 0, { ...parked, spool: 0.6 });
  assert.equal(a.door, 0); const shut = rearEdge();
  a.update(0.01, 0, parked); assert.equal(a.door, 1);
  const open = rearEdge();
  assert.ok(open.min.x < shut.min.x - 0.5, `swings outward ${open.min.x} vs ${shut.min.x}`);
  assert.ok(Math.abs(door.rotation.y + 1.2) < 1e-9, 'about 70°');
  const s = { ...parked, flightTime: 1, spool: 0.6 };
  a.update(0.75, 0.6, s); assert.ok(Math.abs(a.door - 0.5) < 1e-9, 'shuts at a steady rate');
  a.update(1, 0.6, s); assert.equal(a.door, 0);
  a.update(5, 0.6, { ...s, grounded: false, spool: 0.2, speed: 40 }); assert.equal(a.door, 0, 'never opens in flight');
  door.traverse(o => { if (o.isMesh && o.material === a.materials.paint) assert.ok(a.paint.materials.body.includes(o.material), 'door skin takes the body paint'); });
  a.dispose();
});

test('only the high-wing trainer and bush plane hang a swinging door', () => {
  for (const id of EXPANDED_AIRCRAFT) {
    const a = createAircraft(id); a.update(0.01, 0, parked);
    assert.equal(a.door, ['trainer', 'bush'].includes(id) ? 1 : null, id); a.dispose();
  }
});
