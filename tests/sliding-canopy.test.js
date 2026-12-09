import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { EXPANDED_AIRCRAFT } from '../src/fleet-models.js';
import { canopyOpen, CANOPY_TRAVEL_TIME } from '../src/sliding-canopy.js';
import { createAircraft } from '../src/aircraft.js';

const BUBBLES = { aerobatic: 0.8, warbird: 0.9, jettrainer: 0.7, racer: 0.75 };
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

// Twin-engine cabins: a rear left airstair door folds down about its bottom hinge, treads up, when parked.
for (const id of ['twin', 'commuter']) test(`${id}: the rear airstair door folds outward and down when parked and closes for flight`, () => {
  const a = createAircraft(id), stair = a.group.getObjectByName('airstair door');
  assert.ok(stair && stair.position.x < 0 && stair.position.z > 0, 'hung on the left, aft of the wing');
  const treads = []; stair.traverse(o => { if (o.name === 'airstair tread') treads.push(o); }); assert.equal(treads.length, 3);
  const box = () => { a.group.updateMatrixWorld(true); return new Box3().setFromObject(stair, true); };
  a.update(0.01, 0, { ...parked, spool: 0.6 }); assert.equal(a.airstair, 0); const shut = box();
  a.update(0.01, 0, parked); assert.equal(a.airstair, 1); const down = box();
  assert.ok(down.min.x < shut.min.x - 0.4, 'folds outward');
  assert.ok(down.max.y < shut.max.y - 0.4, 'and down');
  // Folded down, every tread sits above the door's own skin, on its inner face.
  const skin = stair.children.find(o => o.isMesh && o.material === a.materials.paint);
  for (const tread of treads) {
    const t = new Box3().setFromObject(tread, true), below = new Box3().setFromObject(skin, true);
    assert.ok(t.max.y > below.min.y, 'tread on the upper face');
  }
  // Doorway: no cabin window floats where the door hangs.
  a.update(0.01, 0, { ...parked, spool: 0.6 }); a.group.updateMatrixWorld(true);
  const doorway = box(), point = new Vector3(); let windowVertices = 0;
  a.group.traverse(o => {
    if (!o.isMesh || o.material !== a.materials.glass) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (point.x < 0 && point.z > doorway.min.z && point.z < doorway.max.z && point.y > doorway.min.y && point.y < doorway.max.y) windowVertices++;
    }
  });
  assert.equal(windowVertices, 0, 'no cabin window inside the doorway');
  a.update(0.01, 0, parked); assert.equal(a.airstair, 1);
  const s = { ...parked, flightTime: 1, spool: 0.6 };
  a.update(1.25, 0.6, s); assert.ok(Math.abs(a.airstair - 0.5) < 1e-9); a.update(2, 0.6, s); assert.equal(a.airstair, 0);
  a.update(5, 0.6, { ...s, grounded: false, spool: 0.2, speed: 80 }); assert.equal(a.airstair, 0, 'never down in flight');
  a.dispose();
});

test('only the twin-engine fleet-builder cabins carry an airstair', () => {
  for (const id of EXPANDED_AIRCRAFT) {
    const a = createAircraft(id); a.update(0.01, 0, parked);
    assert.equal(a.airstair, ['twin', 'commuter'].includes(id) ? 1 : null, id); a.dispose();
  }
});
