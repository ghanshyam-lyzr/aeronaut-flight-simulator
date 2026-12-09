import test from 'node:test';
import assert from 'node:assert/strict';
import { RECORDS_KEY, normalizeRecords, loadRecords, saveRecords, recordLanding } from '../src/landing-records.js';

class MemoryStorage { constructor(raw = null) { this.raw = raw; } getItem(k) { assert.equal(k, RECORDS_KEY); return this.raw; } setItem(k, v) { this.raw = String(v); } }
const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceededError'); } };

test('the first landing sets a record, a gentler one improves it, a firmer one leaves it', () => {
  let r = recordLanding({}, 'jet', 1.2, '2026-12-09T10:00:00.000Z');
  assert.equal(r.first, true); assert.equal(r.improved, false); assert.equal(r.records.jet.sink, 1.2);
  r = recordLanding(r.records, 'jet', 1.5);
  assert.equal(r.first, false); assert.equal(r.improved, false); assert.equal(r.records.jet.sink, 1.2);
  r = recordLanding(r.records, 'jet', 0.4, '2026-12-09T11:00:00.000Z');
  assert.equal(r.improved, true); assert.equal(r.previous.sink, 1.2); assert.equal(r.records.jet.sink, 0.4);
  const other = recordLanding(r.records, 'trainer', 2);
  assert.equal(other.first, true); assert.equal(other.records.jet.sink, 0.4, 'records are per aircraft');
});

test('unknown aircraft, bad sinks and corrupt storage never become records', () => {
  assert.equal(recordLanding({}, 'zeppelin', 1).first, false);
  for (const sink of [NaN, -1, 99, '1']) assert.deepEqual(recordLanding({}, 'jet', sink).records, {});
  assert.deepEqual(normalizeRecords({ jet: { sink: 0.5, date: 'soon' }, zeppelin: { sink: 1 }, trainer: { sink: 'low' }, bush: null }), { jet: { sink: 0.5, date: null } });
  for (const raw of [null, '', '{bad', '[]', '"x"', '42']) assert.deepEqual(loadRecords(new MemoryStorage(raw)), {});
  assert.deepEqual(loadRecords(blocked), {}); assert.equal(saveRecords({ jet: { sink: 1 } }, blocked), false);
});

test('records round-trip through storage', () => {
  const storage = new MemoryStorage();
  const { records } = recordLanding({}, 'helicopter', 0.3, '2026-12-09T10:00:00.000Z');
  assert.equal(saveRecords(records, storage), true);
  assert.deepEqual(loadRecords(storage), records);
});
