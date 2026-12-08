import test from 'node:test';
import assert from 'node:assert/strict';
import { FirstFlightCoach, COACH_KEY, COACH_STEPS } from '../src/first-flight.js';

class MemoryStorage { constructor(v = null) { this.v = v; } getItem(k) { assert.equal(k, COACH_KEY); return this.v; } setItem(k, v) { this.v = v; } }
const DEG = Math.PI / 180;
const state = (o = {}) => ({ autopilot: true, pitch: 0, heading: 0, bank: 0, throttle: 0.7, ...o });

test('a new pilot is coached through every step in order by flying, then it is remembered', () => {
  const storage = new MemoryStorage(), coach = new FirstFlightCoach(storage);
  assert.equal(coach.view().id, 'control');
  assert.equal(coach.update(state(), true), null, 'the first live frame only takes the reference');
  assert.equal(coach.update(state({ autopilot: false }), true), 'advanced');
  assert.equal(coach.view().id, 'pitch');
  assert.equal(coach.update(state({ autopilot: false, heading: 40 * DEG }), true), null, 'turning does not complete the pitch step');
  assert.equal(coach.update(state({ autopilot: false, heading: 40 * DEG, pitch: 6 * DEG }), true), 'advanced');
  assert.equal(coach.update(state({ autopilot: false, heading: 50 * DEG, pitch: 6 * DEG }), true), null, '10° is not yet a turn');
  assert.equal(coach.update(state({ autopilot: false, heading: 60 * DEG, pitch: 6 * DEG }), true), 'advanced');
  assert.equal(storage.v, null);
  assert.equal(coach.update(state({ autopilot: false, heading: 60 * DEG, pitch: 6 * DEG, throttle: 0.9 }), true), 'finished');
  assert.equal(coach.active, false);
  assert.equal(coach.view(), null);
  assert.equal(storage.v, 'done');
  assert.equal(new FirstFlightCoach(storage).active, false, 'a returning pilot is not coached again');
});

test('the coach waits while flying is not live and re-references when it resumes', () => {
  const coach = new FirstFlightCoach(new MemoryStorage());
  coach.step = 1;
  coach.update(state({ pitch: 0 }), true);
  assert.equal(coach.update(state({ pitch: 20 * DEG }), false), null, 'paused or under a dialog');
  assert.equal(coach.update(state({ pitch: 20 * DEG }), true), null, 'the reference is retaken, not compared with before the pause');
  assert.equal(coach.update(state({ pitch: 25 * DEG }), true), 'advanced');
});

test('turns wrap through north', () => {
  const coach = new FirstFlightCoach(new MemoryStorage());
  coach.step = 2;
  coach.update(state({ heading: 355 * DEG }), true);
  assert.equal(coach.update(state({ heading: 5 * DEG }), true), null);
  assert.equal(coach.update(state({ heading: 15 * DEG }), true), 'advanced');
});

test('skip remembers, restart coaches again, and blocked storage never throws', () => {
  const storage = new MemoryStorage(), coach = new FirstFlightCoach(storage);
  coach.skip();
  assert.equal(storage.v, 'done');
  coach.restart();
  assert.equal(coach.view().id, 'control');
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceededError'); } };
  const fresh = new FirstFlightCoach(blocked);
  assert.equal(fresh.active, true);
  assert.doesNotThrow(() => fresh.skip());
  assert.equal(new FirstFlightCoach(null).active, true);
});

test('copy follows the aircraft and the input device', () => {
  const coach = new FirstFlightCoach(new MemoryStorage());
  assert.match(coach.view().text, /Press Space/);
  assert.match(coach.view({ touch: true }).text, /Tap Take control/);
  assert.match(coach.view({ heli: true }).text, /Hover hold/);
  coach.step = 1;
  assert.equal(coach.view({ heli: true }).title, 'Tilt the cyclic');
  assert.match(coach.view({ touch: true }).text, /yoke/);
  coach.step = 3;
  assert.match(coach.view({ heli: true }).text, /collective/);
  for (const ctx of [{}, { heli: true }, { touch: true }, { heli: true, touch: true }])
    for (const step of COACH_STEPS) assert.ok(step.text(ctx).length < 130, `${step.id} stays one or two short lines`);
});

test('a bank past 20° completes the turn step even before the heading swings', () => {
  const coach = new FirstFlightCoach(new MemoryStorage());
  coach.step = 2;
  coach.update(state(), true);
  assert.equal(coach.update(state({ bank: -15 * DEG }), true), null);
  assert.equal(coach.update(state({ bank: -25 * DEG }), true), 'advanced');
  coach.step = 2;
  assert.match(coach.view({ aerobatic: true }).text, /ease back with S/);
});
