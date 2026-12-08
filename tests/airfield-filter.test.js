import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, suitability } from '../src/airports.js';
import { FLEET } from '../src/fleet.js';
import { airfieldFilters, matchesAirfield } from '../src/airfield-filter.js';

test('surface filters split the network and All counts every field', () => {
  const c = Object.fromEntries(airfieldFilters(AIRPORTS, 'jet').map(f => [f.id, f.count]));
  assert.equal(c.all, AIRPORTS.length);
  assert.equal((c.paved ?? 0) + (c.grass ?? 0), AIRPORTS.length);
});

test('Can land follows the suitability rating for every aircraft', () => {
  for (const id of Object.keys(FLEET)) for (const a of AIRPORTS)
    assert.equal(matchesAirfield(a, 'land', id), suitability(a, id).rating !== 'unsuitable', `${id} at ${a.id}`);
});

test('helicopters can land everywhere and a heavy jet cannot use the grass strips', () => {
  assert.equal(AIRPORTS.filter(a => matchesAirfield(a, 'land', 'helicopter')).length, AIRPORTS.length);
  for (const a of AIRPORTS.filter(x => x.surface === 'grass')) assert.equal(matchesAirfield(a, 'land', 'airliner'), false, a.id);
});

test('filters with no fields are omitted', () => {
  const paved = AIRPORTS.filter(a => a.surface !== 'grass');
  assert.deepEqual(airfieldFilters(paved, 'jet').map(f => f.id).includes('grass'), false);
});
