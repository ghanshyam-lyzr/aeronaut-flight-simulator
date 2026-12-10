// The race field: AI rivals that fly every race's gates beside the pilot. Each rival is a pre-flown line through the
// gates (a Catmull-Rom spline aligned through each gate, sampled twice a second with the heading and the bank the
// turn needs) at a pace set by its rank, so the field looks flown without a second flight model. Standings compare
// gates passed and the time or distance to the next gate; the result names the finishing position and the pay
// carries a podium bonus. Pure and deterministic from the mission id: the same rivals fly the same race every time.
import { missionById } from './mission-catalog.js';
import { ghostAt } from './ghost.js';

export const RACE_FIELD = Object.freeze({ rivals: 3, approach: 160, interval: 0.5, maxBank: 55 * Math.PI / 180, startGap: 70 });
const RIVALS = Object.freeze([
  Object.freeze({ name: 'Iris Vane', callsign: 'Racer 7', livery: { body: '#d5442e', accent: '#f4c65b', stripe: '#eeeae0' } }),
  Object.freeze({ name: 'Teo Marchetti', callsign: 'Racer 12', livery: { body: '#245963', accent: '#86c5cb', stripe: '#e4edef' } }),
  Object.freeze({ name: 'Nadia Orsel', callsign: 'Racer 3', livery: { body: '#26343f', accent: '#c49a60', stripe: '#f2efe6' } }),
  Object.freeze({ name: 'Lukas Brand', callsign: 'Racer 21', livery: { body: '#f2efe6', accent: '#3b7a3a', stripe: '#d5442e' } }),
  Object.freeze({ name: 'Mira Kettel', callsign: 'Racer 9', livery: { body: '#5b2d8e', accent: '#f4c65b', stripe: '#eeeae0' } }),
]);
/** Each rank's time as a share of par: the leader is inside par, the last just outside it. */
const PACE = Object.freeze([0.92, 1.0, 1.08, 1.16, 1.24]);
function hash(key) { let h = 2166136261; for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const forward = h => ({ x: Math.sin(h), z: -Math.cos(h) });
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t, f = k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  return { x: f('x'), y: f('y'), z: f('z') };
}
/** The control points a race's line runs through: the start, then for each gate a point short of it, its centre and a point beyond, along the gate's heading. */
export function raceLine(mission, { approach = RACE_FIELD.approach, offset = 0 } = {}) {
  const gates = mission.objectives.filter(o => o.kind === 'gate'), s = mission.start;
  const pts = [{ x: s.x + offset, y: s.y, z: s.z, gate: null }];
  for (const g of gates) {
    const f = forward(g.heading), side = { x: -f.z, z: f.x };
    pts.push({ x: g.x - f.x * approach + side.x * offset, y: g.y, z: g.z - f.z * approach + side.z * offset, gate: null });
    pts.push({ x: g.x + side.x * offset, y: g.y, z: g.z + side.z * offset, gate: g.index });
    pts.push({ x: g.x + f.x * approach + side.x * offset, y: g.y, z: g.z + f.z * approach + side.z * offset, gate: null });
  }
  return pts;
}
/** The spline through the control points, sampled every `step` metres: [{ x, y, z, heading, s, gate }], `s` the distance along. */
export function sampleLine(points, step = 25) {
  const out = []; let s = 0, prev = null;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    const segs = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 0; k < segs; k++) {
      const p = catmull(p0, p1, p2, p3, k / segs);
      if (prev) s += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
      out.push({ ...p, s, gate: k === 0 ? p1.gate : null }); prev = p;
    }
  }
  const last = points.at(-1); s += Math.hypot(last.x - prev.x, last.y - prev.y, last.z - prev.z); out.push({ ...last, s, gate: last.gate });
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; out[i].heading = Math.atan2(b.x - a.x, -(b.z - a.z)); }
  return out;
}
const quat = (yaw, pitch, roll) => {
  // Yaw about +Y (heading clockwise from north is a negative rotation), then pitch about +X, then roll about +Z.
  const cy = Math.cos(-yaw / 2), sy = Math.sin(-yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  const q1 = [0, sy, 0, cy], q2 = [sp, 0, 0, cp], q3 = [0, 0, sr, cr];
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return mul(mul(q1, q2), q3);
};
/**
 * A rival's flown line: ghost-shaped samples [t, x, y, z, qx, qy, qz, qw, 0] every RACE_FIELD.interval seconds at a
 * steady speed that makes its time `seconds`, the bank from the turn rate, and `gates` [{ index, t }] when it crosses each.
 */
export function flyLine(line, seconds, { interval = RACE_FIELD.interval, maxBank = RACE_FIELD.maxBank } = {}) {
  const length = line.at(-1).s, finish = [...line].reverse().find(p => p.gate !== null && p.gate !== undefined)?.s ?? length, v = finish / Math.max(1, seconds), samples = [], gates = [];
  let j = 0;
  for (let t = 0; t <= length / v + 1e-9; t += interval) {
    const s = Math.min(length, v * t);
    while (j < line.length - 2 && line[j + 1].s < s) j++;
    const a = line[j], b = line[Math.min(line.length - 1, j + 1)], k = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
    let dh = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) / Math.max(1e-6, (b.s - a.s) / v);
    const bank = Math.max(-maxBank, Math.min(maxBank, Math.atan(dh * v / 9.81))), pitch = Math.atan2(b.y - a.y, Math.max(1, Math.hypot(b.x - a.x, b.z - a.z)));
    const heading = a.heading + Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * k, q = quat(heading, pitch, -bank);
    samples.push([Math.round(t * 100) / 100, Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10, +q[0].toFixed(4), +q[1].toFixed(4), +q[2].toFixed(4), +q[3].toFixed(4), 0]);
  }
  for (const p of line) if (p.gate !== null && p.gate !== undefined) gates.push({ index: p.gate, t: Math.round(p.s / v * 100) / 100 });
  return { samples, gates, time: seconds, length, finish };
}

/** The rivals of a race: [{ name, callsign, livery, aircraft, time, samples, gates, offset }], fastest first; null for other kinds. */
export function raceField(mission, { count = RACE_FIELD.rivals } = {}) {
  if (!mission || mission.kind !== 'race' || !mission.objectives.some(o => o.kind === 'gate')) return null;
  const first = hash(mission.id) % RIVALS.length, picks = Array.from({ length: Math.min(count, RIVALS.length) }, (_, i) => RIVALS[(first + i) % RIVALS.length]);
  return picks.map((r, i) => {
    const offset = (i - (picks.length - 1) / 2) * RACE_FIELD.startGap, seconds = Math.round(mission.par * PACE[i]);
    const line = sampleLine(raceLine(mission, { offset: offset * 0.35 })), flown = flyLine(line, seconds);
    return { ...r, aircraft: mission.aircraft.recommended, rank: i + 1, time: seconds, offset, ...flown };
  });
}
export const raceFieldFor = id => raceField(missionById(id));

/**
 * Standings now: every rival's gates passed at `run.elapsed` and the pilot's, ordered by gates then by the time the
 * last gate was passed (earlier ahead) or, level on gates, by distance to the next gate. `distance` is the pilot's
 * distance to the next gate (guidance), or null.
 */
export function standings(field, run, distance = null) {
  if (!field || !run?.active && run?.status !== 'complete') return null;
  const t = run.elapsed, gates = run.mission.objectives.filter(o => o.kind === 'gate'), total = gates.length;
  const rows = field.map(r => { const passed = r.gates.filter(g => g.t <= t), at = ghostAt(r.samples, t); const next = gates[passed.length];
    return { name: r.name, callsign: r.callsign, rank: r.rank, gates: passed.length, lastAt: passed.at(-1)?.t ?? 0, finished: passed.length >= total, finishTime: passed.length >= total ? r.time : null,
      distance: next && at ? Math.hypot(at.x - next.x, at.z - next.z) : 0, you: false }; });
  const mine = run.splits.filter((_, i) => run.mission.objectives[i]?.kind === 'gate').length;
  rows.push({ name: 'You', callsign: 'You', rank: 0, gates: run.status === 'complete' ? total : mine, lastAt: run.splits.at(-1) ?? 0, finished: run.status === 'complete', finishTime: run.status === 'complete' ? run.elapsed : null, distance: distance ?? Infinity, you: true });
  rows.sort((a, b) => b.gates - a.gates || (a.finished && b.finished ? a.finishTime - b.finishTime : a.lastAt - b.lastAt) || a.distance - b.distance);
  rows.forEach((r, i) => { r.position = i + 1; });
  const me = rows.find(r => r.you), leader = rows[0], ahead = rows[me.position - 2] ?? null;
  const gap = ahead ? (ahead.gates > me.gates ? null : me.lastAt - ahead.lastAt) : null;
  return { rows, position: me.position, of: rows.length, leader: leader.you ? null : leader, ahead: ahead && { name: ahead.name, gap }, finished: me.finished };
}
export const ordinal = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** The pay factor a finishing position earns. */
export const racePayFactor = result => { const p = result?.race?.position; return !p ? 1 : p === 1 ? 1.25 : p === 2 ? 1.1 : p === 3 ? 1 : 0.9; };
export const racePayLine = result => { const p = result?.race?.position; if (!p) return ''; return p === 1 ? 'Winner: +25%.' : p === 2 ? 'Second: +10%.' : p === 3 ? '' : 'Off the podium: 10% withheld.'; };
/** The strip on the in-flight card: { position, of, line }. */
export function standingsView(st) {
  if (!st) return null;
  const line = st.finished ? `Finished ${ordinal(st.position)} of ${st.of}` : st.position === 1 ? `P1 · leading${st.rows[1] ? ` ${st.rows[1].name}` : ''}` : `P${st.position} · ${st.ahead.name} ahead${st.ahead.gap !== null && st.ahead.gap > 0 ? ` by ${st.ahead.gap.toFixed(1)} s` : ''}`;
  return { position: st.position, of: st.of, line, rows: st.rows.map(r => ({ position: r.position, name: r.name, gates: r.gates, you: r.you, finished: r.finished })) };
}
const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** The brief's section on the field. */
export function raceFieldBriefMarkup(field) {
  if (!field) return '';
  return `<h4 class="mission-objectives-title">The field</h4><ul class="on-board race-field-list">${field.map(r => `<li><i data-lucide="flag"></i><span><strong>${escape(r.name)}</strong> · ${escape(r.callsign)} · flies it in about ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}</span></li>`).join('')}</ul><p class="dialog-note">Three rivals fly the gates beside you. Standings count gates passed; the finishing position pays: a win +25%, second +10%, off the podium −10%.</p>`;
}
