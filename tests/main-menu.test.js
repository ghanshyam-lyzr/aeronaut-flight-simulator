import test from 'node:test';
import assert from 'node:assert/strict';
import { aircraftSpecs, careerSummary, familyLabel } from '../src/main-menu.js';
import { FLEET } from '../src/fleet.js';

test('specs read cruise, top speed and stall (or vertical lift) in the pilot units', () => {
  const jet = aircraftSpecs(FLEET.jet);
  assert.deepEqual(jet.map(s => s.label), ['Cruise', 'Top speed', 'Stall']);
  assert.equal(jet[0].value, String(Math.round(FLEET.jet.flight.cruiseSpeed * 1.94384)));
  assert.equal(jet[0].unit, 'kt');
  assert.equal(aircraftSpecs(FLEET.jet, 'metric')[0].unit, 'km/h');
  assert.deepEqual(aircraftSpecs(FLEET.helicopter).map(s => s.label), ['Hover', 'Lift', 'Touchdown']);
  assert.equal(aircraftSpecs(FLEET.helicopter)[1].value, 'Vertical');
  for (const t of Object.values(FLEET)) for (const s of aircraftSpecs(t)) assert.ok(s.value && !/NaN|undefined/.test(s.value), `${t.id} ${s.label}`);
});

test('family labels name the kind of aircraft', () => {
  assert.equal(familyLabel(FLEET.jet), 'Jet');
  assert.equal(familyLabel(FLEET.fighter), 'Aerobatic jet');
  assert.equal(familyLabel(FLEET.helicopter), 'Rotorcraft');
});

test('the career record totals the log and ranks personal bests by grade', () => {
  const flights = [{ time: 600, distance: 18520, landings: 2, aircraft: 'jet', outcome: 'ground' }, { time: 120, distance: 1852, landings: 0, aircraft: 'trainer', outcome: 'crashed' }, { time: 60, distance: 0, landings: 1, aircraft: 'jet' }];
  const records = { jet: { sink: 0.5 }, trainer: { sink: 0.2 }, zeppelin: { sink: 0.1 } };
  const c = careerSummary(flights, records, FLEET);
  assert.equal(c.flights, 3); assert.equal(c.time, 780); assert.equal(c.distance, 20372);
  assert.equal(c.landings, 3); assert.equal(c.crashes, 1); assert.equal(c.typesFlown, 2);
  assert.deepEqual(c.bests.map(b => b.id), ['trainer', 'jet'].sort((a, b) => records[a].sink / FLEET[a].flight.maxTouchdownSink - records[b].sink / FLEET[b].flight.maxTouchdownSink));
  assert.equal(c.bests.length, 2, 'unknown aircraft are ignored');
  assert.equal(careerSummary(undefined, undefined, FLEET).flights, 0);
});
