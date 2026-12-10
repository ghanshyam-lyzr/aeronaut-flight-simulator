import test from 'node:test';
import assert from 'node:assert/strict';
import { SEA, SURF } from '../src/world.js';

test('the sea carries a long swell and a shorter wind sea that whitecaps', () => {
  const swell = SEA.waves.slice(0, SEA.wind), wind = SEA.waves.slice(SEA.wind);
  assert.ok(swell.length >= 2 && wind.length >= 2);
  assert.ok(Math.min(...swell.map(w => w[1])) > Math.max(...wind.map(w => w[1])), 'the swell is longer than the wind sea');
  for (const [, length, steep] of SEA.waves) assert.ok(length > 0 && steep > 0 && steep < .1, 'steep, but no wave breaks by itself');
});

test('the sea state follows the weather: calm evenings, a working sea under overcast', () => {
  assert.ok(SEA.state.golden < SEA.state.clear && SEA.state.clear < SEA.state.overcast);
  assert.ok(SEA.state.overcast > 1, 'whitecaps (from 0.5 up) are fullest under overcast');
});

test('the deep sea is a dark navy, and the sea starts where the surf does', () => {
  const [r, g, b] = SEA.deep;
  assert.ok(b > g && g > r && b < .2, 'navy');
  assert.ok(SURF.from > 40000);
});
