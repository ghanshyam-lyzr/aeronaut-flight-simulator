import test from 'node:test';
import assert from 'node:assert/strict';
import { createDynamicResolution, DYNAMIC_RESOLUTION } from '../src/dynamic-resolution.js';

const fakeRenderer = () => ({ ratio: 0, setPixelRatio(value) { this.ratio = value; } });
const run = (d, seconds, ms) => { for (let t = 0; t < seconds * 1000; t += typeof ms === 'function' ? ms() : ms) d.frame(typeof ms === 'function' ? ms() : ms); };

test('slow frames lower the resolution step by step, never below the floor', () => {
  const r = fakeRenderer(), d = createDynamicResolution(r);
  d.setBase(1.75, 'high');
  assert.equal(r.ratio, 1.75);
  run(d, 2, 30);
  assert.equal(d.scale, 1 - DYNAMIC_RESOLUTION.down, 'one step after the first settle');
  run(d, 30, 30);
  assert.equal(d.scale, DYNAMIC_RESOLUTION.min);
  assert.ok(Math.abs(r.ratio - 1.75 * DYNAMIC_RESOLUTION.min) < 1e-9);
});

test('on budget it climbs back to full sharpness, and settles at the sharpest scale that holds the budget', () => {
  const r = fakeRenderer(), d = createDynamicResolution(r);
  d.setBase(1.2, 'medium');
  run(d, 30, 40);
  assert.equal(d.scale, DYNAMIC_RESOLUTION.min);
  run(d, 120, 16.7);
  assert.equal(d.scale, 1, 'back to full');
  // A GPU that holds 60 fps only at 80% or less.
  run(d, 300, () => d.scale > .8 ? 22 : 16.7);
  assert.equal(d.scale, .8);
});

test('Performance has a 30 fps budget; pauses and stalls are ignored; disabled keeps full sharpness', () => {
  const r = fakeRenderer(), d = createDynamicResolution(r);
  d.setBase(.85, 'low');
  run(d, 20, 30);
  assert.equal(d.scale, 1, '30 ms frames are within Performance\'s budget');
  for (let i = 0; i < 50; i++) d.frame(1000);
  assert.equal(d.scale, 1, 'gaps over 250 ms are not frames');
  const off = createDynamicResolution(fakeRenderer(), { enabled: false });
  off.setBase(1.75, 'high');
  run(off, 30, 50);
  assert.equal(off.scale, 1);
  // A new quality starts sharp again.
  const again = createDynamicResolution(r);
  again.setBase(1.75, 'high'); run(again, 10, 40); assert.ok(again.scale < 1);
  again.setBase(1.2, 'medium'); assert.equal(again.scale, 1); assert.equal(r.ratio, 1.2);
});
