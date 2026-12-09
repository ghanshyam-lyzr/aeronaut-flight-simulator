// Mission progress kept on this browser: per mission, the best score, its stars and time, and how many completions.
// Blocked storage never interrupts; unknown missions and malformed entries are dropped on load.
import { browserStorage } from './settings.js';
import { MISSIONS } from './mission-catalog.js';

export const MISSIONS_KEY = 'aeronaut-missions';
const ids = new Set(MISSIONS.map(m => m.id));
const whole = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;

export function normalizeProgress(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [id, r] of Object.entries(value)) {
    if (!ids.has(id) || !r || typeof r !== 'object' || !whole(r.score, 1500) || !whole(r.stars, 3) || !whole(r.completions, 1e6)) continue;
    out[id] = { score: r.score, stars: r.stars, completions: r.completions, time: typeof r.time === 'number' && Number.isFinite(r.time) && r.time >= 0 ? r.time : null,
      date: typeof r.date === 'string' && Number.isFinite(Date.parse(r.date)) ? r.date : null };
  }
  return out;
}

export function loadProgress(storage = browserStorage()) {
  try { return normalizeProgress(JSON.parse(storage?.getItem(MISSIONS_KEY) ?? 'null')); } catch { return {}; }
}

export function saveProgress(progress, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(MISSIONS_KEY, JSON.stringify(normalizeProgress(progress))); return true; } catch { return false; }
}

/** A completed run against the mission's record: new progress (never mutating), and whether it improved the best. */
export function recordMission(progress, id, result, date = new Date().toISOString()) {
  const current = normalizeProgress(progress);
  if (!ids.has(id) || !result || !whole(result.score, 1500)) return { progress: current, improved: false, first: false, previous: null };
  const previous = current[id] ?? null, improved = !previous || result.score > previous.score;
  const entry = improved ? { score: result.score, stars: Math.max(result.stars, previous?.stars ?? 0), time: result.time, date }
    : { ...previous, stars: Math.max(result.stars, previous.stars) };
  return { progress: { ...current, [id]: { ...entry, completions: (previous?.completions ?? 0) + 1 } }, improved, first: !previous, previous };
}

/** Totals for the Missions screen: missions completed, stars earned of the maximum, and the summed best scores. */
export function missionTotals(progress, missions = MISSIONS) {
  const p = normalizeProgress(progress);
  let completed = 0, stars = 0, score = 0;
  for (const m of missions) { const r = p[m.id]; if (!r) continue; completed++; stars += r.stars; score += r.score; }
  return { completed, total: missions.length, stars, maxStars: missions.length * 3, score };
}
