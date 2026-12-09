import test from 'node:test';
import assert from 'node:assert/strict';
import { wetSheen, WETNESS, WET } from '../src/wet-surfaces.js';

test('only overcast skies wet the pavement', () => {
  assert.equal(WETNESS.clear, 0); assert.equal(WETNESS.golden, 0); assert.equal(WETNESS.overcast, 1);
});

test('wet pavement mirrors the sky most at grazing angles', () => {
  assert.ok(wetSheen(.05) > wetSheen(.5) && wetSheen(.5) > wetSheen(1));
  assert.ok(wetSheen(0) <= WET.sheen && wetSheen(1) > 0);
  assert.equal(wetSheen(.2, 0), 0, 'dry pavement reflects nothing');
});
