import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPANDED_AIRCRAFT } from '../src/fleet-models.js';
import { flameStrength } from '../src/exhaust-flames.js';
import { createAircraft } from '../src/aircraft.js';

const flames = a => { const list = []; a.group.traverse(o => { if (o.isSprite && o.name === 'exhaust flame') list.push(o); }); return list; };

test('flames show at idle and low power, fade by half power and vanish after a crash', () => {
  assert.equal(flameStrength({}, 0), 1); assert.equal(flameStrength({}, 0.25), 1);
  assert.ok(flameStrength({}, 0.4) > 0 && flameStrength({}, 0.4) < 1); assert.equal(flameStrength({}, 0.6), 0);
  assert.equal(flameStrength({ crashed: true }, 0), 0);
});

test('only the piston warbird and racer carry exhaust flames', () => {
  for (const id of [...EXPANDED_AIRCRAFT, 'racer']) {
    const a = createAircraft(id);
    assert.equal(flames(a).length, { warbird: 6, racer: 12 }[id] ?? 0, id); a.dispose();
  }
});

for (const [id, count] of [['warbird', 6], ['racer', 12]]) test(`${id}: every stub flickers at idle, out of step, and goes dark at cruise power`, () => {
  const a = createAircraft(id), list = flames(a), state = { flightTime: 1, grounded: true, speed: 0, spool: 0.1, gearDown: true, flaps: 0, bank: 0, pitch: 0, heading: 0 };
  assert.equal(list.length, count);
  const seen = list.map(() => new Set());
  for (let i = 0; i < 40; i++) { a.update(1 / 30, 0.1, state); list.forEach((f, j) => seen[j].add(Math.round(f.material.opacity * 100))); }
  assert.equal(a.exhaustFlames, 1);
  for (const s of seen) { assert.ok(s.size > 5, 'flickers'); assert.ok(Math.max(...s) > 50, 'bright at times'); }
  a.update(1 / 30, 0.1, state);
  assert.ok(new Set(list.map(f => f.material.opacity.toFixed(3))).size > 2, 'stubs out of step');
  for (const f of list) { assert.equal(f.material.depthWrite, false); assert.ok(f.material.map); }
  a.update(1 / 30, 0.72, { ...state, spool: 0.72, grounded: false, speed: 100 });
  assert.equal(a.exhaustFlames, 0); assert.ok(list.every(f => f.material.opacity === 0));
  a.update(1 / 30, 0.1, { ...state, crashed: true }); assert.ok(list.every(f => f.material.opacity === 0));
  const released = new Set(), resources = new Set(); for (const f of list) { resources.add(f.material); resources.add(f.material.map); }
  resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});
