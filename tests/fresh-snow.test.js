import test from 'node:test';
import assert from 'node:assert/strict';
import { FRESH_SNOW } from '../src/world.js';

test('only overcast brings fresh snow below the usual snow line', () => {
  assert.equal(FRESH_SNOW.clear, 0); assert.equal(FRESH_SNOW.golden, 0); assert.equal(FRESH_SNOW.overcast, 1);
  // The usual line starts at 1,580 m; a dusting a few hundred metres lower still stays above the forest's 1,480 m limit band.
  assert.ok(FRESH_SNOW.drop > 200 && FRESH_SNOW.drop < 600);
});
