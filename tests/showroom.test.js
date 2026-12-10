import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { showroomEntries, showroomFilters, filterEntries, studioFraming, specText, SPECS, familyName } from '../src/showroom-data.js';
import { STARTER_FLEET, priceOf } from '../src/career.js';

test('every aircraft is in the showroom with its texts, price and ownership', () => {
  const entries = showroomEntries(FLEET, { owned: ['jet'] });
  assert.equal(entries.length, Object.keys(FLEET).length);
  for (const e of entries) {
    assert.ok(e.name && e.type && e.familyName, `${e.id} named`);
    assert.equal(e.price, priceOf(e.id));
    assert.equal(e.specs.length, SPECS.length);
    for (const s of e.specs) assert.ok(s.fraction >= 0 && s.fraction <= 1, `${e.id} ${s.key} bar in range`);
  }
  const owned = entries.filter(e => e.owned).map(e => e.id).sort();
  assert.deepEqual(owned, [...STARTER_FLEET, 'jet'].sort(), 'starters and bought aircraft are in the hangar');
  assert.equal(entries.find(e => e.id === 'trainer').priceText, 'Starter');
  assert.match(entries.find(e => e.id === 'jet').priceText, /104,000/);
});

test('specs read the flight model, in the pilot units, with rotorcraft in words', () => {
  const jet = showroomEntries(FLEET, {}).find(e => e.id === 'jet'), heli = showroomEntries(FLEET, {}).find(e => e.id === 'helicopter');
  assert.deepEqual(jet.specs.map(s => s.text), ['194 kt', '292 kt', '82 kt', '700 m']);
  assert.deepEqual(heli.specs.map(s => s.text), ['Hover', 'Hover', 'None', 'Vertical']);
  assert.ok(heli.specs.every(s => s.fraction === 0));
  assert.equal(specText(SPECS[0], 100, 'metric'), '360 km/h');
  const fastest = showroomEntries(FLEET, {}).reduce((a, b) => (b.specs[1].value ?? 0) > (a.specs[1].value ?? 0) ? b : a);
  assert.equal(fastest.specs[1].fraction, 1, 'the fastest aircraft fills its bar');
  assert.equal(familyName(FLEET.aerobatic), 'Aerobatic propeller'); assert.equal(familyName(FLEET.airliner), 'Jet');
});

test('filters count the fleet and the hangar filter keeps owned aircraft', () => {
  const filters = showroomFilters(FLEET), entries = showroomEntries(FLEET, {});
  assert.equal(filters[0].id, 'all'); assert.equal(filters[0].count, entries.length);
  assert.ok(filters.some(f => f.id === 'owned'));
  for (const f of filters.filter(f => f.count !== null)) assert.equal(filterEntries(entries, FLEET, f.id).length, f.count, `${f.id} count`);
  assert.deepEqual(filterEntries(entries, FLEET, 'owned').map(e => e.id).sort(), [...STARTER_FLEET].sort());
});

test('the turntable frames any aircraft, wider on phones and never beyond the view height', () => {
  const t = Math.tan(15 * Math.PI / 180);
  for (const r of [4, 12, 45]) {
    const wide = studioFraming(r, 16 / 9), phone = studioFraming(r, 390 / 600);
    assert.ok(wide.distance > r && phone.distance > r);
    assert.ok(r / (wide.distance * t) <= .9 + 1e-9, 'span within 90% of the height');
    near(wide.distance / r, studioFraming(1, 16 / 9).distance, 1e-9, 'scales with size');
  }
  function near(a, b, eps, msg) { assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`); }
});
