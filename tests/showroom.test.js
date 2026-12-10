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
  assert.deepEqual(jet.specs.map(s => s.text), ['194 kt', '292 kt', '82 kt', '9,140 ft/min', '49°/s', '700 m']);
  assert.deepEqual(heli.specs.map(s => s.text), ['Hover', 'Hover', 'None', '—', '—', 'Vertical']);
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

import { WALKAROUND, walkaroundPose, walkaroundCaption, modelDims, pairLayout, compareSpecs, buyState } from '../src/showroom-data.js';

test('walkaround stops look at the nose ahead, the tail behind and the profile from the side', () => {
  const dims = { length: 15, span: 15, height: 6, front: -7.5, rear: 7.5 };
  assert.deepEqual(WALKAROUND.map(w => w.id), ['overview', 'nose', 'profile', 'tail', 'above']);
  const nose = walkaroundPose('nose', dims), tail = walkaroundPose('tail', dims), side = walkaroundPose('profile', dims), above = walkaroundPose('above', dims);
  assert.ok(nose.focus.z < 0 && Math.cos(nose.yaw) < 0, 'nose: focus forward, camera ahead (-z)');
  assert.ok(tail.focus.z > 0 && Math.cos(tail.yaw) > 0, 'tail: focus aft, camera behind (+z)');
  assert.ok(Math.abs(Math.sin(side.yaw)) > .99, 'profile: square to the side');
  assert.ok(above.pitch > 1, 'above: looking down');
  assert.match(walkaroundCaption('profile', dims, { rotorcraft: false }), /15 m long, 6\.0 m tall/);
  assert.match(walkaroundCaption('above', { ...dims, span: 35.8 }, { rotorcraft: false }), /36 m wingspan/);
  assert.match(walkaroundCaption('nose', dims, { engine: 'turboprop' }), /turboprops/);
  const d = modelDims({ min: { x: -7, y: 0, z: -10 }, max: { x: 7, y: 4, z: 8 } }, -1);
  assert.deepEqual([d.length, d.span, d.height, d.front, d.rear], [18, 14, 4, -9, 9]);
});

test('compare stands two aircraft wingtip to wingtip and marks the better spec', () => {
  const small = { length: 8, span: 11, height: 3 }, big = { length: 40, span: 36, height: 12 }, p = pairLayout(small, big, 4);
  assert.equal((p.bx - big.span / 2) - (p.ax + small.span / 2), 4, 'a 4 m gap between wingtips');
  assert.equal(p.ax - small.span / 2, -(p.bx + big.span / 2), 'the pair is centred');
  assert.ok(p.radius >= (small.span + big.span + 4) / 2);
  const entries = showroomEntries(FLEET, {}), jet = entries.find(e => e.id === 'jet'), trainer = entries.find(e => e.id === 'trainer'), heli = entries.find(e => e.id === 'helicopter');
  const c = compareSpecs(jet, trainer);
  assert.deepEqual(c.map(s => s.better), ['a', 'a', 'b', 'a', 'a', 'b'], 'the jet is faster, climbs and rolls better; the trainer stalls slower and needs less runway');
  assert.deepEqual(compareSpecs(jet, heli).map(s => s.better), ['', '', '', '', '', 'b'], 'no speed, climb or roll winner against a helicopter, which needs no runway');
});

test('buying: owned, affordable or short, with the balance after', () => {
  const e = showroomEntries(FLEET, {}).find(x => x.id === 'jet');
  assert.deepEqual(buyState({ ...e, owned: true }, 0), { owned: true, can: false, label: 'In your hangar', note: 'Missions pay when you fly it' });
  const can = buyState(e, 120000); assert.ok(can.can); assert.match(can.note, /16,000/); assert.match(can.label, /104,000/);
  const short = buyState(e, 4000); assert.equal(short.can, false); assert.match(short.note, /100,000 short/);
});

import { pilotNotes, runUp, RUN_UP } from '../src/showroom-data.js';
import { AIRPORTS, suitability } from '../src/airports.js';
import { MISSIONS } from '../src/mission-catalog.js';

test('pilot notes read the flight data, the airfields that suit the type and the missions built for it', () => {
  for (const type of Object.values(FLEET)) {
    const n = pilotNotes(type, { airports: AIRPORTS, missions: MISSIONS, suit: suitability });
    assert.equal(n.airportCount, AIRPORTS.length);
    assert.equal(n.fieldCount, n.fields.length + n.tight.length);
    assert.ok(n.missions.every(m => MISSIONS.find(x => x.id === m.id).aircraft.recommended === type.id), `${type.id} missions are its own`);
    if (type.flight.rotorcraft) assert.equal(n.gear, 'Skids');
  }
  const bush = pilotNotes(FLEET.bush, { airports: AIRPORTS, missions: MISSIONS, suit: suitability });
  assert.equal(bush.approach, '52 kt'); assert.equal(bush.gear, 'Fixed gear'); assert.ok(bush.fields.includes('Verdance Meadow'), 'a bush plane lands on grass');
  const widebody = pilotNotes(FLEET.widebody, { airports: AIRPORTS, missions: MISSIONS, suit: suitability });
  assert.ok(!widebody.fields.includes('Verdance Meadow') && widebody.fieldCount < bush.fieldCount, 'the widebody needs long paved runways');
  assert.equal(pilotNotes(FLEET.bush, { airports: AIRPORTS, missions: MISSIONS, suit: suitability }, 'metric').approach, '97 km/h');
});

test('the engine run-up starts, idles, runs to full power and settles back', () => {
  assert.equal(runUp(-1), null); assert.equal(runUp(RUN_UP.length), null);
  assert.equal(runUp(0).spool, 0); assert.equal(runUp(0).phase, 'Start');
  assert.equal(runUp(3).phase, 'Idle'); assert.equal(runUp(3).spool, .3);
  assert.equal(runUp(6).phase, 'Full power'); assert.equal(runUp(6).spool, 1); assert.equal(runUp(6).throttle, 1);
  assert.equal(runUp(8.6).phase, 'Back to idle'); assert.ok(runUp(8.6).spool < 1 && runUp(8.6).fade < 1);
  let last = -1; for (let t = 0; t < 6; t += .1) { const s = runUp(t).spool; assert.ok(s >= last - 1e-9, `spool never drops on the way up (${t.toFixed(1)} s)`); last = s; }
  assert.equal(runUp(4).rotorSpeed, 1, 'rotors are up to speed before full power');
});
