import test from 'node:test';
import assert from 'node:assert/strict';
import { TOUR_STEPS, tourSteps, calloutPosition, centreRect, tourDone, markTourDone, TOUR_KEY } from '../src/hud-tour-data.js';

const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the tour opens with a welcome, ends on the keys, and skips instruments that are not on screen', () => {
  assert.equal(TOUR_STEPS[0].id, 'intro'); assert.equal(TOUR_STEPS.at(-1).id, 'keys');
  for (const s of TOUR_STEPS) for (const ctx of [{ heli: false, touch: false }, { heli: true, touch: true }]) assert.ok(s.text(ctx).length > 20, `${s.id} has words`);
  assert.deepEqual(tourSteps(() => true).map(s => s.id), TOUR_STEPS.map(s => s.id));
  assert.deepEqual(tourSteps(sel => sel !== '.ghud-heading' && sel !== '.map-panel').map(s => s.id), ['intro', 'speed', 'altitude', 'attitude', 'systems', 'keys'], 'phones without a heading tape or map');
  assert.ok(TOUR_STEPS.at(-1).keys.some(([k]) => k === 'O') && TOUR_STEPS.at(-1).keys.some(([k]) => k === 'L'), 'photo and replay keys are taught');
});

test('it is shown once', () => {
  const s = memory(); assert.equal(tourDone(s), false); assert.equal(markTourDone(s), true); assert.equal(s.getItem(TOUR_KEY), 'done'); assert.equal(tourDone(s), true);
  assert.equal(tourDone({ getItem() { throw new Error('blocked'); } }), true, 'blocked storage never traps a pilot in the tour');
  assert.equal(markTourDone(null), false);
});

test('callouts sit beside their spotlight, flip when there is no room, and stay on screen', () => {
  const vw = 1280, vh = 720, w = 340, h = 200;
  const left = calloutPosition({ x: 300, y: 200, w: 100, h: 260 }, w, h, vw, vh, 'right');
  assert.equal(left.side, 'right'); assert.equal(left.x, 418);
  const flipped = calloutPosition({ x: 1000, y: 200, w: 200, h: 200 }, w, h, vw, vh, 'right');
  assert.equal(flipped.side, 'left'); assert.equal(flipped.x, 1000 - 18 - w);
  const above = calloutPosition({ x: 300, y: 620, w: 640, h: 80 }, w, h, vw, vh, 'above');
  assert.equal(above.side, 'above'); assert.ok(above.y + h <= 620);
  for (const r of [{ x: -50, y: -50, w: 2000, h: 2000 }, { x: 0, y: 0, w: 10, h: 10 }, null]) {
    const p = calloutPosition(r, w, h, 390, 844, 'right');
    assert.ok(p.x >= 16 && p.x + w <= 390 - 16 + 1e-9 || p.side === 'centre', 'on a phone');
  }
  assert.equal(calloutPosition(null, w, h, vw, vh).side, 'centre');
  const c = centreRect(vw, vh); assert.ok(c.x > 0 && c.x + c.w < vw && c.y > 0 && c.y + c.h < vh);
});
