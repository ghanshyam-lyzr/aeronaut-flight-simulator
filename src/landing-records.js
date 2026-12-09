// Personal-best landings: the gentlest free-flight touchdown per aircraft (sink in m/s at contact, with its date),
// kept on this browser apart from the 20-flight log so a best is never forgotten. Blocked storage never interrupts.
import { browserStorage } from './settings.js';
import { FLEET } from './fleet.js';

export const RECORDS_KEY = 'aeronaut-landing-records';

const validSink = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 50;

/** Only known aircraft with a valid sink survive; dates are kept when they parse. */
export function normalizeRecords(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [id, r] of Object.entries(value)) {
    if (!Object.hasOwn(FLEET, id) || !r || typeof r !== 'object' || !validSink(r.sink)) continue;
    out[id] = { sink: r.sink, date: typeof r.date === 'string' && Number.isFinite(Date.parse(r.date)) ? r.date : null };
  }
  return out;
}

export function loadRecords(storage = browserStorage()) {
  try { return normalizeRecords(JSON.parse(storage?.getItem(RECORDS_KEY) ?? 'null')); } catch { return {}; }
}

export function saveRecords(records, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(RECORDS_KEY, JSON.stringify(normalizeRecords(records))); return true; } catch { return false; }
}

/**
 * A touchdown against the aircraft's record. Returns the new records (never mutating the old), whether it is a new
 * best (`improved`, only when it beats an earlier record) and whether it is the first for this aircraft.
 */
export function recordLanding(records, aircraftId, sink, date = new Date().toISOString()) {
  const current = normalizeRecords(records);
  if (!Object.hasOwn(FLEET, aircraftId) || !validSink(sink)) return { records: current, improved: false, first: false, previous: null };
  const previous = current[aircraftId] ?? null;
  if (previous && sink >= previous.sink) return { records: current, improved: false, first: false, previous };
  return { records: { ...current, [aircraftId]: { sink, date } }, improved: !!previous, first: !previous, previous };
}
