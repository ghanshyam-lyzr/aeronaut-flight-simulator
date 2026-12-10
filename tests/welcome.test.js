import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldWelcome, markWelcomed, WELCOME_KEY, WELCOME_PATHS, pilotName, WELCOME_VIEW } from '../src/welcome-data.js';
import { MISSIONS, MISSION_KINDS, missionById } from '../src/mission-catalog.js';
import { KIND_STYLE, kindStyle } from '../src/world-map.js';
import { inWorld } from '../src/regions.js';

const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the welcome shows once, unless the URL asks for it or starts a flight', () => {
  const s = memory();
  assert.equal(shouldWelcome('', s), true, 'first visit');
  assert.equal(markWelcomed(s), true); assert.equal(s.getItem(WELCOME_KEY), 'done');
  assert.equal(shouldWelcome('', s), false, 'second visit');
  assert.equal(shouldWelcome('?welcome', s), true, '?welcome forces it');
  for (const q of ['?start=runway', '?mission=cargo-plateau-freight', '?menu=off', '?welcome=off']) assert.equal(shouldWelcome(q, memory()), false, `${q} skips it`);
  assert.equal(shouldWelcome('', { getItem() { throw new Error('blocked'); } }), false, 'blocked storage never traps the player');
  assert.equal(markWelcomed(null), false);
});

test('three ways in, numbered, and the lesson the first one opens exists', () => {
  assert.deepEqual(WELCOME_PATHS.map(p => [p.id, p.key]), [['learn', '1'], ['fly', '2'], ['explore', '3']]);
  const lesson = missionById('lesson-1-taxi-and-take-off');
  assert.ok(lesson && lesson.kind === 'lesson' && lesson.aircraft.recommended, 'lesson 1 with its aircraft');
  assert.equal(pilotName('  Amelia  '), 'Amelia'); assert.equal(pilotName('   '), null); assert.equal(pilotName('x'.repeat(40)).length, 24); assert.equal(pilotName(7), null);
  const { centre, size } = WELCOME_VIEW;
  assert.ok(inWorld(centre.x - size / 2, centre.z - size / 2) && inWorld(centre.x + size / 2, centre.z + size / 2), 'the backdrop block is inside the world');
});

test('every mission kind in the catalog has a map badge style and a label (the world map opens)', () => {
  for (const kind of new Set(MISSIONS.map(m => m.kind))) {
    assert.ok(KIND_STYLE[kind], `${kind} has a badge style`);
    assert.ok(MISSION_KINDS[kind]?.label, `${kind} has a label`);
  }
  assert.deepEqual(kindStyle('balloon'), ['hsl(60 9% 90%)', 'B'], 'an unknown kind still gets a badge');
});
