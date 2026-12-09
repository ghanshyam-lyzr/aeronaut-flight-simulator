import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudKind, CLOUD_MIX, CLOUD_SHAPES } from '../src/world.js';

const count = weather => { const c = { cumulus: 0, towering: 0, stratus: 0 }; for (let i = 0; i < 110; i++) c[cloudKind(i, weather)]++; return c; };

test('the sky mixes cumulus with towers and sheets, close to each weather\'s share', () => {
  for (const [weather, mix] of Object.entries(CLOUD_MIX)) {
    const c = count(weather);
    assert.ok(Math.abs(c.towering / 110 - mix.towering) < .08, `${weather} towers`);
    assert.ok(Math.abs(c.stratus / 110 - mix.stratus) < .08, `${weather} sheets`);
    assert.ok(c.cumulus > 0);
  }
});

test('clear days build the most towers and overcast the most sheets', () => {
  const clear = count('clear'), overcast = count('overcast');
  assert.ok(clear.towering > overcast.towering && overcast.stratus > clear.stratus);
});

test('a cloud\'s kind is the same every time', () => {
  for (let i = 0; i < 110; i++) assert.equal(cloudKind(i, 'golden'), cloudKind(i, 'golden'));
});

test('towers stand taller and sheets lie flatter than cumulus', () => {
  assert.ok(CLOUD_SHAPES.towering > CLOUD_SHAPES.cumulus && CLOUD_SHAPES.cumulus > CLOUD_SHAPES.stratus);
});
