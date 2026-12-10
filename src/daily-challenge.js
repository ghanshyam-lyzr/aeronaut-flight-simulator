// The daily challenge: one catalog mission a day, the same for everyone, in a prescribed aircraft, wind and light,
// all drawn from the date alone. Local bests per day, runs, a streak and a week of history are kept on this
// browser. No DOM or clock of its own: callers pass the day (UTC, YYYY-MM-DD) and the storage.
import { MISSIONS, MISSION_POOL, MISSION_KINDS, missionById } from './mission-catalog.js';
import { browserStorage } from './settings.js';

export const DAILY_KEY = 'aeronaut-daily';
export const WINDS = Object.freeze(['calm', 'breeze', 'gusts']);
export const WEATHERS = Object.freeze(['clear', 'golden', 'overcast']);
const KIND_ORDER = Object.freeze(Object.keys(MISSION_KINDS).filter(k => k !== 'lesson' && k !== 'charter'));
const DAY_MS = 86400000;

/** The UTC day of a date, YYYY-MM-DD: the same challenge for everyone until midnight UTC. */
export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);
export const validDay = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(Date.parse(key));
export const dayNumber = key => Math.floor(Date.parse(key) / DAY_MS);
export const keyOfDay = n => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** FNV-1a over the day key: stable across browsers, so everyone draws the same challenge. */
export function hashDay(key) {
  let h = 2166136261;
  for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const formatDay = key => new Date(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * Today's challenge: the kinds take turns day by day, the mission within the kind, the wind and the light come
 * from the day's hash. Rescues and aerobatics never get gusts.
 */
export function dailyChallenge(key = dayKey()) {
  const h = hashDay(key), n = dayNumber(key);
  const kind = KIND_ORDER[((n % KIND_ORDER.length) + KIND_ORDER.length) % KIND_ORDER.length];
  const pool = MISSION_POOL.filter(m => m.kind === kind), mission = pool[h % pool.length];
  let wind = WINDS[(h >>> 4) % WINDS.length];
  if ((kind === 'rescue' || kind === 'aerobatic') && wind === 'gusts') wind = 'breeze';
  const weather = WEATHERS[(h >>> 8) % WEATHERS.length];
  return Object.freeze({ key, mission, aircraft: mission.aircraft.recommended, wind, weather, kind, title: `Daily challenge · ${formatDay(key)}` });
}

// ---- Local records -------------------------------------------------------------------------------------------------------

const whole = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;

export function normalizeDaily(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, r] of Object.entries(value)) {
    if (!validDay(key) || !r || typeof r !== 'object' || !whole(r.runs, 1e6)) continue;
    const done = r.score !== null && r.score !== undefined;
    if (done && (!whole(r.score, 1500) || !whole(r.stars, 3))) continue;
    out[key] = { mission: missionById(r.mission) ? r.mission : null, runs: r.runs, score: done ? r.score : null, stars: done ? r.stars : 0,
      time: typeof r.time === 'number' && Number.isFinite(r.time) && r.time >= 0 ? r.time : null };
  }
  return out;
}

export function loadDaily(storage = browserStorage()) {
  try { return normalizeDaily(JSON.parse(storage?.getItem(DAILY_KEY) ?? 'null')); } catch { return {}; }
}
export function saveDaily(records, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(DAILY_KEY, JSON.stringify(normalizeDaily(records))); return true; } catch { return false; }
}

/** A run of the day's challenge ends: every run counts; a completed one (`result`) may set the day's best. */
export function recordDaily(records, key, missionId, result = null) {
  const current = normalizeDaily(records);
  if (!validDay(key)) return { records: current, improved: false, first: false };
  const previous = current[key] ?? { mission: missionId, runs: 0, score: null, stars: 0, time: null };
  const done = !!result && whole(result.score, 1500);
  const improved = done && (previous.score === null || result.score > previous.score);
  const entry = { mission: missionById(missionId) ? missionId : previous.mission, runs: previous.runs + 1,
    score: improved ? result.score : previous.score, stars: improved ? Math.max(result.stars ?? 0, previous.stars) : Math.max(previous.stars, done ? result.stars ?? 0 : 0),
    time: improved ? (typeof result.time === 'number' ? result.time : null) : previous.time };
  return { records: { ...current, [key]: entry }, improved, first: done && previous.score === null };
}

/** Consecutive days completed up to and including `key` (or ending the day before, when today is still open). */
export function streak(records, key) {
  const r = normalizeDaily(records);
  let n = dayNumber(key), count = 0;
  if (!r[keyOfDay(n)] || r[keyOfDay(n)].score === null) n--;
  while (r[keyOfDay(n)] && r[keyOfDay(n)].score !== null) { count++; n--; }
  return count;
}

/** The last `days` days ending at `key`, oldest first: each with its stars (null when not completed). */
export function history(records, key, days = 7) {
  const r = normalizeDaily(records), n = dayNumber(key);
  return Array.from({ length: days }, (_, i) => { const k = keyOfDay(n - days + 1 + i); const e = r[k]; return { key: k, stars: e && e.score !== null ? e.stars : null, runs: e?.runs ?? 0, today: k === key }; });
}

/** Everything the Missions screen, the flight card and the result say about today. */
export function dailyView(records, key = dayKey()) {
  const c = dailyChallenge(key), r = normalizeDaily(records), today = r[key] ?? null;
  return { ...c, best: today && today.score !== null ? { score: today.score, stars: today.stars, time: today.time } : null, runs: today?.runs ?? 0,
    streak: streak(r, key), history: history(r, key), completedDays: Object.values(r).filter(e => e.score !== null).length };
}
