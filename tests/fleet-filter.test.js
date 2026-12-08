import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { aircraftFamily, matchesFilter, rosterFilters } from '../src/fleet-filter.js';

const fleet = Object.values(FLEET);

test('every aircraft belongs to exactly one family, and the families cover the fleet', () => {
  for (const t of fleet) assert.equal(['jet', 'prop', 'rotor'].filter(f => matchesFilter(t, f)).length, 1, t.id);
  const counts = Object.fromEntries(rosterFilters(fleet).map(f => [f.id, f.count]));
  assert.equal(counts.all, fleet.length);
  assert.equal(counts.jet + counts.prop + counts.rotor, fleet.length);
});

test('families follow the engine and flight model', () => {
  assert.equal(aircraftFamily(FLEET.jet), 'jet');
  assert.equal(aircraftFamily(FLEET.airliner), 'jet');
  assert.equal(aircraftFamily(FLEET.fighter), 'jet');
  assert.equal(aircraftFamily(FLEET.trainer), 'prop');
  assert.equal(aircraftFamily(FLEET.cargo), 'prop');
  assert.equal(aircraftFamily(FLEET.helicopter), 'rotor');
  if (FLEET.gyro) assert.equal(aircraftFamily(FLEET.gyro), 'rotor', 'an autogyro sits with the rotorcraft');
});

test('aerobatic is a cross-cut of free-attitude types only', () => {
  const aero = fleet.filter(t => matchesFilter(t, 'aerobatic'));
  assert.ok(aero.length > 0);
  for (const t of fleet) assert.equal(matchesFilter(t, 'aerobatic'), !!t.flight.aerobatic, t.id);
});

test('filters with no aircraft are omitted', () => {
  const ids = rosterFilters([FLEET.trainer, FLEET.jet]).map(f => f.id);
  assert.deepEqual(ids, ['all', 'jet', 'prop']);
});
