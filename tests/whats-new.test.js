import test from 'node:test';
import assert from 'node:assert/strict';
import { WHATS_NEW, WHATS_NEW_KEY, WHATS_NEW_EDITION, shouldShowWhatsNew, markWhatsNewSeen } from '../src/whats-new-data.js';
import { WELCOME_KEY } from '../src/welcome-data.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('returning pilots see each edition once; new pilots get the welcome instead', () => {
  assert.equal(shouldShowWhatsNew('', memory()), false, 'a new pilot');
  const back = memory({ [WELCOME_KEY]: 'done' });
  assert.equal(shouldShowWhatsNew('', back), true, 'a returning pilot');
  assert.equal(markWhatsNewSeen(back), true); assert.equal(back.getItem(WHATS_NEW_KEY), WHATS_NEW_EDITION);
  assert.equal(shouldShowWhatsNew('', back), false, 'seen this edition');
  assert.equal(shouldShowWhatsNew('', memory({ [WELCOME_KEY]: 'done', [WHATS_NEW_KEY]: '2026-01-01' })), true, 'an older edition');
  assert.equal(shouldShowWhatsNew('?whatsnew', memory()), true);
  for (const q of ['?start=runway', '?mission=x', '?menu=off']) assert.equal(shouldShowWhatsNew(q, back), false, q);
  assert.equal(shouldShowWhatsNew('', { getItem() { throw new Error('blocked'); } }), false);
  assert.equal(markWhatsNewSeen(null), false);
  assert.match(WHATS_NEW_EDITION, /^\d{4}-\d{2}-\d{2}$/);
});

test('eight tiles, each with words and a way to try it', () => {
  assert.equal(WHATS_NEW.length, 8);
  assert.equal(new Set(WHATS_NEW.map(t => t.id)).size, 8);
  const actions = ['tour', 'map', 'showroom', 'school', 'missions', 'environment', 'explore'];
  for (const t of WHATS_NEW) {
    assert.ok(t.title && t.text.length > 40, `${t.id} words`);
    assert.ok(t.action ? actions.includes(t.action) && t.label : t.keys.length, `${t.id} can be tried`);
    assert.ok(t.hue >= 0 && t.hue < 360);
  }
});
