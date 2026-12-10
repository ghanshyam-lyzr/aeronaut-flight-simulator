// Ghost runs: your best run of a mission flies beside you. While a mission runs, MissionRun records a trace (time,
// position, attitude, on the ground) twice a second; when the run sets a new best, the trace is kept on this browser
// as the mission's ghost and flies the next attempt as a translucent aircraft, with the split at every objective
// against it. Pure: the trace, its interpolation, the storage format and the words; main.js draws the aircraft.
import { browserStorage } from './settings.js';
import { MISSIONS } from './mission-catalog.js';
import { formatMissionTime } from './mission.js';

export const GHOST = Object.freeze({ interval: 0.5, maxSamples: 2400, keep: 12, version: 1 });
export const GHOSTS_KEY = 'aeronaut-ghosts';
const ids = new Set(MISSIONS.map(m => m.id));
const round = (v, d) => Math.round(v * d) / d;

/** The trace of a run: samples [t, x, y, z, qx, qy, qz, qw, grounded], one every `interval` seconds, thinned past GHOST.maxSamples. */
export class GhostTrace {
  constructor(interval = GHOST.interval) { this.interval = interval; this.samples = []; this.last = -Infinity; }
  record(t, state) {
    if (!Number.isFinite(t) || t - this.last < this.interval - 1e-9) return false;
    const p = state.position, q = state.quaternion;
    if (![p.x, p.y, p.z].every(Number.isFinite)) return false;
    this.samples.push([round(t, 100), round(p.x, 10), round(p.y, 10), round(p.z, 10), round(q.x, 1000), round(q.y, 1000), round(q.z, 1000), round(q.w, 1000), state.grounded ? 1 : 0]);
    this.last = t;
    if (this.samples.length > GHOST.maxSamples) { this.samples = this.samples.filter((_, i) => i % 2 === 0); this.interval *= 2; }
    return true;
  }
  get duration() { return this.samples.length ? this.samples.at(-1)[0] : 0; }
}

/** Where the ghost is at `t` seconds into its run: position, attitude (normalised lerp), on the ground, and whether its run is over. */
export function ghostAt(samples, t, out = {}) {
  const n = samples.length; if (!n) return null;
  if (t <= samples[0][0]) return fill(out, samples[0], samples[0], 0, false);
  if (t >= samples[n - 1][0]) return fill(out, samples[n - 1], samples[n - 1], 0, true);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid][0] <= t) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[hi], k = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return fill(out, a, b, k, false);
}
function fill(out, a, b, k, ended) {
  out.x = a[1] + (b[1] - a[1]) * k; out.y = a[2] + (b[2] - a[2]) * k; out.z = a[3] + (b[3] - a[3]) * k;
  const dot = a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[7] * b[7], sgn = dot < 0 ? -1 : 1;
  let qx = a[4] + (b[4] * sgn - a[4]) * k, qy = a[5] + (b[5] * sgn - a[5]) * k, qz = a[6] + (b[6] * sgn - a[6]) * k, qw = a[7] + (b[7] * sgn - a[7]) * k;
  const len = Math.hypot(qx, qy, qz, qw) || 1; out.qx = qx / len; out.qy = qy / len; out.qz = qz / len; out.qw = qw / len;
  out.grounded = (k < .5 ? a[8] : b[8]) === 1; out.ended = ended; out.t = a[0] + (b[0] - a[0]) * k;
  return out;
}

/** The ghost a completed run leaves: what it scored, its splits and its trace. */
export function makeGhost(run, typeId, date = new Date()) {
  if (run.status !== 'complete' || !run.result) return null;
  return { v: GHOST.version, mission: run.mission.id, aircraft: typeId, score: run.result.score, time: run.result.time, stars: run.result.stars, date: date.toISOString(), splits: run.splits.map(s => round(s, 100)), samples: run.trace.samples.map(s => [...s]) };
}

const sample = s => Array.isArray(s) && s.length === 9 && s.every(Number.isFinite);
export function normalizeGhosts(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [id, g] of Object.entries(value)) {
    if (!ids.has(id) || !g || typeof g !== 'object' || g.mission !== id || !Array.isArray(g.samples) || g.samples.length < 2 || !g.samples.every(sample)) continue;
    if (!Number.isFinite(g.score) || !Number.isFinite(g.time) || typeof g.aircraft !== 'string' || !Array.isArray(g.splits) || !g.splits.every(Number.isFinite)) continue;
    let sorted = true; for (let i = 1; i < g.samples.length; i++) if (g.samples[i][0] < g.samples[i - 1][0]) { sorted = false; break; }
    if (!sorted) continue;
    out[id] = { v: GHOST.version, mission: id, aircraft: g.aircraft, score: g.score, time: g.time, stars: Number.isFinite(g.stars) ? g.stars : 0, date: typeof g.date === 'string' && Number.isFinite(Date.parse(g.date)) ? g.date : new Date(0).toISOString(), splits: [...g.splits], samples: g.samples.map(s => [...s]) };
  }
  return out;
}
export function loadGhosts(storage = browserStorage()) {
  try { return normalizeGhosts(JSON.parse(storage?.getItem(GHOSTS_KEY) ?? 'null')); } catch { return {}; }
}
export function saveGhosts(ghosts, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(GHOSTS_KEY, JSON.stringify(normalizeGhosts(ghosts))); return true; } catch { return false; }
}
/** The ghosts with this run's ghost in place of a lower-scoring one (ties go to the faster run); the GHOST.keep newest missions kept. */
export function recordGhost(ghosts, ghost) {
  if (!ghost) return { ghosts, replaced: false };
  const had = ghosts[ghost.mission], better = !had || ghost.score > had.score || (ghost.score === had.score && ghost.time < had.time);
  if (!better) return { ghosts, replaced: false };
  const next = { ...ghosts, [ghost.mission]: ghost };
  const order = Object.values(next).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, GHOST.keep);
  return { ghosts: Object.fromEntries(order.map(g => [g.mission, g])), replaced: true };
}

/**
 * The race against the ghost while a run is under way: where it is now, which objective it is on, whether it is
 * ahead, and the split at the last objective (seconds behind the ghost; negative when you were faster).
 * `target` is the next objective's position { x, z } (null for objectives without one).
 */
export function ghostStatus(ghost, run, target = null, out = {}) {
  if (!ghost || !run.active) return null;
  const t = run.elapsed, at = ghostAt(ghost.samples, t, out.at ?? {});
  const ghostNext = ghost.splits.filter(s => s <= t).length;
  const n = run.next, split = n > 0 && ghost.splits[n - 1] !== undefined ? run.splits[n - 1] - ghost.splits[n - 1] : null;
  let ahead = null, gap = null;
  if (at.ended) ahead = true;
  else if (ghostNext !== n) ahead = ghostNext > n;
  else if (target && at) { const p = run.previous, mine = Math.hypot(p.x - target.x, p.z - target.z), its = Math.hypot(at.x - target.x, at.z - target.z); gap = mine - its; ahead = its < mine; }
  return { at, ghostNext, ahead, gap, split, time: ghost.time, score: ghost.score };
}

/** The line on the in-flight card. */
export function ghostLine(status) {
  if (!status) return '';
  const best = `Best ${formatMissionTime(status.time)}`;
  if (status.at.ended) return `${best} · your best run has finished`;
  if (status.split !== null && status.gap === null) return `${best} · ${splitText(status.split)} at the last objective`;
  if (status.gap !== null) { const m = Math.round(Math.abs(status.gap) / 10) * 10; return m < 20 ? `${best} · neck and neck with your best run` : `${best} · your best run is ${m.toLocaleString('en')} m ${status.ahead ? 'ahead' : 'behind'}`; }
  return `${best} · your best run is ${status.ahead ? 'ahead' : 'behind'}`;
}
/** The short reading on the in-flight card: "310 m ahead", "+2.0 s", "level", "finished". */
export function ghostReading(status) {
  if (!status) return '';
  if (status.at.ended) return 'finished';
  if (status.split !== null && status.gap === null) return splitText(status.split);
  if (status.gap !== null) { const m = Math.round(Math.abs(status.gap) / 10) * 10; return m < 20 ? 'level' : `${m.toLocaleString('en')} m ${status.ahead ? 'ahead' : 'behind'}`; }
  return status.ahead ? 'ahead' : 'behind';
}
/** A split against the ghost: '−1.3 s', '+2.0 s', or '−3:05.7' past a minute. */
export const splitText = s => `${s <= 0 ? '−' : '+'}${Math.abs(s) >= 60 ? formatMissionTime(Math.abs(s)) : `${Math.abs(s).toFixed(1)} s`}`;
/** The brief's line about the ghost. */
export const ghostBriefLine = ghost => ghost
  ? `Your best run flies with you: ${ghost.score.toLocaleString('en')} points in ${formatMissionTime(ghost.time)}, as a ghost. Beat its splits at every objective.`
  : 'No ghost yet: your first completed run becomes the ghost that flies with you next time.';
