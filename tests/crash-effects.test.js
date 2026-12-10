import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createCrashEffects, CRASH } from '../src/crash-effects.js';

// A repeatable random stream so the tumbling debris is the same every run.
const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const crashed = (y, extra = {}) => ({ crashed: true, position: new Vector3(100, y, -50), velocity: new Vector3(0, -8, -60), windVelocity: new Vector3(4, 0, 0), ...extra });
function run(fx, state, seconds, size = 1) { for (let i = 0; i < seconds * 30; i++) fx.update(1 / 30, state, { size }); }

test('nothing shows until the aircraft crashes, and a new flight clears it all', () => {
  const scene = new Scene(), fx = createCrashEffects(scene, () => 40);
  fx.update(1 / 30, { crashed: false, position: new Vector3() });
  assert.equal(fx.active, false); assert.equal(fx.smoke.visible, false); assert.equal(fx.debris.visible, false);
  fx.update(1 / 30, crashed(41), { seed: seeded() });
  assert.equal(fx.active, true); assert.ok(fx.smoke.visible && fx.fire.visible && fx.debris.visible);
  fx.update(1 / 30, { crashed: false, position: new Vector3() });
  assert.equal(fx.active, false); assert.deepEqual(fx.counts, { smoke: 0, fire: 0, resting: 0 });
  assert.equal(fx.smoke.visible, false);
  fx.dispose(); assert.equal(scene.children.length, 0);
});

test('on land: a fireball, a burning wreck under a smoke column that leans downwind, and debris that comes to rest', () => {
  const fx = createCrashEffects(new Scene(), () => 40), state = crashed(41);
  fx.update(1 / 30, state, { seed: seeded() });
  assert.equal(fx.onWater, false); assert.ok(fx.counts.fire > 40, 'fireball');
  run(fx, state, 8);
  const { smoke, fire, resting } = fx.counts;
  assert.ok(smoke > 100 && fire > 20, `burning: ${smoke} smoke, ${fire} flames`);
  assert.equal(resting, CRASH.debris, 'every piece has landed');
  for (const p of fx.debrisPositions()) assert.ok(p.y >= 40 && p.y < 42, 'resting on the ground');
  // The column leans with the 4 m/s wind: its puffs drift east of the wreck.
  const pos = fx.smoke.geometry.attributes.position.array; let east = 0, n = 0;
  for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] > 70) { east += pos[i] - 100; n++; }
  assert.ok(n > 10 && east / n > 5, `smoke rises and drifts downwind (${(east / n).toFixed(1)} m)`);
  run(fx, state, CRASH.burn);
  assert.equal(fx.counts.fire, 0, 'the fire burns out');
  assert.ok(fx.counts.smoke > 0, 'it smoulders on');
});

test('on water: a white spray plume, no fire, debris settling on the surface', () => {
  const fx = createCrashEffects(new Scene(), () => 2), state = crashed(10.5);
  fx.update(1 / 30, state, { seed: seeded() });
  assert.equal(fx.onWater, true);
  run(fx, state, 6);
  assert.equal(fx.counts.fire, 0);
  const tint = fx.smoke.geometry.attributes.tint.array;
  assert.ok(tint[0] > 0.8, 'white spray, not black smoke');
  for (const p of fx.debrisPositions()) assert.ok(p.y >= 10 && p.y < 11.5, 'pieces float on the lake');
});

test('bigger airframes make bigger fires', () => {
  const small = createCrashEffects(new Scene(), () => 40), large = createCrashEffects(new Scene(), () => 40);
  small.update(1 / 30, crashed(41), { size: 1, seed: seeded() }); large.update(1 / 30, crashed(41), { size: 3, seed: seeded() });
  const size = fx => Math.max(...fx.fire.geometry.attributes.size.array);
  assert.ok(size(large) > size(small) * 2);
});
