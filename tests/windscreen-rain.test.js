import test from 'node:test';
import assert from 'node:assert/strict';
import { flowStrength, FULL_FLOW, DISTANCE } from '../src/windscreen-rain.js';

test('drops sit still when parked and are fully driven at flying speed', () => {
  assert.equal(flowStrength(0), 0);
  assert.equal(flowStrength(FULL_FLOW), 1);
  assert.ok(flowStrength(30) > 0 && flowStrength(30) < 1);
});

test('the rain hangs past the cockpit, which stays within a few metres of the eye, and beyond the near plane', () => {
  // src/main.js: PerspectiveCamera near plane of 1 m.
  assert.ok(DISTANCE > 4 && DISTANCE < 10);
});
