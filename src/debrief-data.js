// The mission debrief's data (src/debrief.js): the score's count-up, the order the stars land in, the frame the
// planned and flown routes are drawn in, the objectives as a timeline, and the tone of each reading. Pure: no DOM,
// so tests/debrief.test.js runs it in node.
import { routeFrame } from './mission-hub-data.js';

/** The score shown `t` seconds into a count-up of `duration` seconds: eased out, whole numbers, exact at the end. */
export function countUp(t, target, duration = 1.4) {
  if (!(t > 0)) return 0;
  if (t >= duration) return target;
  const k = t / duration, eased = 1 - Math.pow(1 - k, 3);
  return Math.round(target * eased);
}

/** When each earned star lands (seconds after the debrief opens): one after another once the count-up is nearly done. */
export const starTimes = (stars, { first = 1.1, gap = .32 } = {}) => Array.from({ length: Math.max(0, Math.min(3, stars)) }, (_, i) => +(first + i * gap).toFixed(2));

/**
 * The map's frame [x0, z0, x1, z1] at `aspect`: the planned route and the track actually flown together, padded,
 * so a pilot who strayed sees where.
 */
export function debriefFrame(planned = [], flown = [], aspect = 1.6) {
  const pts = [...planned, ...flown.map(p => Array.isArray(p) ? p : [p.x, p.z])].filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  return routeFrame(pts, aspect, { pad: .14, min: 4000 });
}

/** Flown track points as [x, z] pairs, dropping any that are not finite. */
export const trackPoints = flown => flown.map(p => Array.isArray(p) ? p : [p?.x, p?.z]).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));

/**
 * The objectives as a timeline: each with its number, name, the time it was reached (m:ss) and its state, plus the
 * ones never reached when the mission ended early (`total` objectives in all).
 */
export function timeline(report = [], total = report.length, names = []) {
  const fmt = s => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '';
  const steps = report.map((e, i) => ({ n: i + 1, name: e.name, time: fmt(e.time), state: e.failed ? 'failed' : 'done', note: e.note ?? '' }));
  for (let i = steps.length; i < total; i++) steps.push({ n: i + 1, name: names[i] ?? `Objective ${i + 1}`, time: '', state: 'missed', note: '' });
  return steps;
}

/** How a reading reads: good (chartreuse), warn (ember) or plain, from its label and value. */
export function metricTone({ label, value, unit = '' }) {
  const v = String(value);
  if (label === 'Penalties') return /^[−-]?0$/.test(v) ? 'good' : 'warn';
  if (label === 'Pay') return v === 'unpaid' ? 'plain' : 'gold';
  if (label === 'Time') { const m = /par (\d+):(\d+)/.exec(unit), t = /^(\d+):(\d+)/.exec(v); if (m && t) return +t[1] * 60 + +t[2] <= +m[1] * 60 + +m[2] ? 'good' : 'plain'; }
  if (label === 'Precision') return +v >= 450 ? 'good' : 'plain';
  if (label === 'Finish') return v === '1st' ? 'gold' : 'plain';
  return 'plain';
}

/** The verdict's tone: a clean sweep, a completion, or an ending. */
export const verdictTone = (done, stars) => !done ? 'ended' : stars >= 3 ? 'perfect' : 'complete';
