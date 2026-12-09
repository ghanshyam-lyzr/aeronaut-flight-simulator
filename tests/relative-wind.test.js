import test from 'node:test';
import assert from 'node:assert/strict';
import { relativeWind, relativeWindText, relativeWindLabel } from '../src/relative-wind.js';
import { KNOT } from '../src/wind.js';

const DEG = Math.PI / 180;
// A wind vector blowing toward a compass bearing (x east, z south), as state.windVelocity holds it.
const toward = (bearing, kt) => ({ x: Math.sin(bearing * DEG) * kt * KNOT, z: -Math.cos(bearing * DEG) * kt * KNOT });
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('a wind from straight ahead is a headwind whose arrow points down the screen', () => {
  const w = relativeWind(toward(180, 10), 0); // from the north, flying north
  near(w.headwind, 10 * KNOT); near(w.crosswind, 0);
  near(Math.abs(w.arrow), Math.PI);
  assert.equal(relativeWindText(w), 'Head 10');
});

test('a wind from the right drifts left: positive crosswind and an arrow pointing left', () => {
  const w = relativeWind(toward(270, 12), 0); // from the east, flying north
  near(w.crosswind, 12 * KNOT); near(w.headwind, 0, 1e-9);
  near(w.arrow, -Math.PI / 2);
  assert.equal(relativeWindText(w), 'Cross 12 R');
  assert.equal(relativeWindLabel(w), 'Wind 12 kt, crosswind 12 from the right');
});

test('the arrow turns with the aircraft: the same wind reads as a tailwind flying the other way', () => {
  const w = relativeWind(toward(180, 10), Math.PI);
  near(w.headwind, -10 * KNOT); near(Math.cos(w.arrow), 1);
  assert.equal(relativeWindText(w), 'Tail 10');
});

test('quartering winds, metric units and calm air', () => {
  const w = relativeWind(toward(225, 20), 0); // from the north-east
  assert.equal(relativeWindText(w), 'Head 14 · Cross 14 R');
  assert.equal(relativeWindText(w, 'metric'), 'Head 26 · Cross 26 R');
  const calm = relativeWind({ x: 0.1, z: 0 }, 0);
  assert.equal(calm.calm, true); assert.equal(calm.arrow, null);
  assert.equal(relativeWindText(calm), 'Calm'); assert.equal(relativeWindLabel(calm), 'Wind calm');
  assert.equal(relativeWind(undefined, 0).calm, true);
});
