import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_LIGHT } from '../src/world.js';

test('cloud bellies are greyer and linings brighter under a low golden sun, and overcast stays soft', () => {
  const { clear, golden, overcast } = CLOUD_LIGHT;
  for (const light of [clear, golden, overcast]) assert.ok(light.under > .5 && light.under < 1 && light.side >= 0 && light.rim >= 0);
  assert.ok(golden.under < clear.under && clear.under < overcast.under);
  assert.ok(golden.rim > clear.rim && overcast.rim === 0);
  assert.ok(overcast.side < clear.side && clear.side < golden.side);
});
