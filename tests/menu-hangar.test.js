import test from 'node:test';
import assert from 'node:assert/strict';
import { hangarSize, menuShot, MENU_SHOTS } from '../src/menu-hangar.js';

const RADII = [4, 6, 10, 18, 25, 32, 44]; // 43.7 m is the widebody, the largest in the fleet

test('every menu shot stays inside the hangar for every aircraft size, framing and moment', () => {
  for (const r of RADII) {
    const s = hangarSize(r);
    for (const portrait of [false, true]) for (let i = 0; i < MENU_SHOTS.length; i++) for (const t of [0, .25, .5, .75, 1]) {
      const { position: p, target, fov } = menuShot(i, t, r, 2.8, portrait), where = `r ${r} ${MENU_SHOTS[i].id}${portrait ? ' portrait' : ''} t ${t}`;
      assert.ok(Math.hypot(p.x, p.y) < s.radius - .5, `${where}: under the arch`);
      assert.ok(p.y > .5, `${where}: above the floor`);
      assert.ok(p.z > s.door + 1 && p.z < s.back - .5, `${where}: between the door and the back wall`);
      assert.ok(fov >= 30 && fov <= 65 && Number.isFinite(target.z), where);
    }
  }
});

test('the shots are distinct: in front of the nose, low off the rear quarter, high behind the tail', () => {
  const r = 11, front = menuShot(0, .5, r), side = menuShot(1, .5, r), rear = menuShot(2, .5, r);
  assert.ok(front.position.z < -r, 'front quarter is ahead of the nose');
  assert.ok(side.position.x < -r * .9 && side.position.z > 0 && side.position.y < front.position.y, 'low quarter is beside and behind the wing, below the front shot');
  assert.ok(rear.position.z > r && rear.target.z < 0, 'rear looks forward out of the door');
  assert.equal(menuShot(3, 0, r).id, 'front', 'the shots cycle');
});

test('the hangar is sized to the aircraft', () => {
  for (const r of RADII) { const s = hangarSize(r); assert.ok(s.back > r && s.radius >= 13 && s.radius <= 64 && s.door < -r * 2); }
});
