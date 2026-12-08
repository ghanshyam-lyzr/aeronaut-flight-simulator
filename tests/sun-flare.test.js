import test from 'node:test';
import assert from 'node:assert/strict';
import { FLARE_STRENGTH, FLARE_DISTANCE, FLARE_ELEMENTS } from '../src/sun-flare.js';

test('the sun glares most at golden hour and not at all under overcast', () => {
  assert.equal(FLARE_STRENGTH.overcast, 0);
  assert.ok(FLARE_STRENGTH.golden >= FLARE_STRENGTH.clear && FLARE_STRENGTH.clear > 0);
});

test('the flare sits behind all terrain yet inside the camera far plane', () => {
  // src/main.js: PerspectiveCamera(54, aspect, 1, 65000); the world is 140.8 km across, its terrain within ~50 km of view.
  assert.ok(FLARE_DISTANCE > 50000 && FLARE_DISTANCE < 65000);
});

test('the glow is centred on the sun and the ghosts stay faint', () => {
  const [glow, ...rest] = FLARE_ELEMENTS;
  assert.equal(glow[0], 'glow'); assert.equal(glow[2], 0);
  for (const [kind, size, distance, tint] of rest) {
    assert.ok(size > 0 && distance >= 0 && distance <= 1.2);
    if (kind === 'ghost') assert.ok(Math.max(...tint) <= .2, 'ghosts are faint');
  }
});
