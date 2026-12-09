import test from 'node:test';
import assert from 'node:assert/strict';
import { rainReach } from '../src/rain-shafts.js';
import { cloudKind } from '../src/world.js';

const shafts = weather => Array.from({ length: 110 }, (_, i) => rainReach(i, cloudKind(i, weather), weather)).filter(Boolean);

test('clear skies stay dry', () => assert.equal(shafts('clear').length, 0));

test('overcast rains to the ground from every tower and some other clouds', () => {
  const rain = shafts('overcast');
  const towers = Array.from({ length: 110 }, (_, i) => cloudKind(i, 'overcast')).filter(k => k === 'towering').length;
  assert.ok(rain.length > towers && rain.length < 110 * .6);
  assert.ok(rain.every(reach => reach === 1));
});

test('golden hour only trails virga from the towers, stopping well above the ground', () => {
  const virga = shafts('golden');
  assert.equal(virga.length, Array.from({ length: 110 }, (_, i) => cloudKind(i, 'golden')).filter(k => k === 'towering').length);
  assert.ok(virga.every(reach => reach > 0 && reach < .6));
});
