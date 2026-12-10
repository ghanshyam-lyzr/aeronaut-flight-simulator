// The mission result card: the picture a pilot keeps and shares when a mission ends. A 1200 × 675 PNG drawn on a 2D
// context over the flight's last frame: the verdict, the mission and where it was, the score with its stars, the
// readings (time against par, precision, penalties, pay), the pilot and the aircraft, and a north-up sketch of the
// flown track with the objectives ticked off. The same drawing paints the preview on the result panel and the saved
// PNG. Takes plain data (resultCardInfo) and a context; no DOM of its own, so it tests without a browser.
import { MISSION_KINDS, DIFFICULTY, missionDestination } from './mission-catalog.js';
import { formatMissionTime } from './mission.js';
import { formatMoney, careerView } from './career.js';
import { region } from './regions.js';
import { fitRoute, cardDate } from './share-card.js';
import { splitText } from './ghost.js';
import { ordinal } from './race-field.js';

export const RESULT_CARD = Object.freeze({ width: 1200, height: 675 });
const IVORY = '#f5f5ef', SIGNAL = '#c9f461', EMBER = '#f59a7a', MUTED = 'rgba(245, 245, 239, .62)';
const star = n => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));

/**
 * Everything the card says, from a finished MissionRun: { done, verdict, kicker, name, subtitle, aircraft, date, score,
 * stars, headline, metrics [{ label, value, unit }], pilot, rank, route [{ x, z }], marks [{ x, z, name, done, last }],
 * destination, daily, lesson, id }. `settlement` is settleMission's return (pay), `career` the pilot's career record.
 */
export function resultCardInfo(run, type, { settlement = null, career = null, progress = {}, date = new Date(), daily = false } = {}) {
  const m = run.mission, done = run.status === 'complete', r = run.result, kind = MISSION_KINDS[m.kind], lesson = m.kind === 'lesson';
  const view = careerView(career ?? {}, progress);
  const verdict = done ? (lesson ? `Lesson passed · ${r.stars === 3 ? 'distinction' : r.stars === 2 ? 'merit' : 'pass'}` : daily ? 'Daily challenge flown' : r.newBest ? 'Mission complete · new best' : 'Mission complete')
    : lesson ? 'Lesson not passed' : daily ? 'Daily challenge ended' : 'Mission ended';
  const where = region(m.region)?.name ?? '', dest = missionDestination(m);
  const subtitle = [kind.label, DIFFICULTY[m.difficulty], where].filter(Boolean).join('  ·  ');
  const headline = done ? (r.timeBonus >= 500 ? 'Inside par' : `${formatMissionTime(r.time)} against a par of ${formatMissionTime(r.par)}`) : run.reason || 'Not completed';
  const pay = settlement ? (settlement.familiarisation ? 'unpaid' : `+ ${formatMoney(settlement.pay)}`) : null;
  const metrics = done
    ? [{ label: 'Time', value: formatMissionTime(r.time), unit: `par ${formatMissionTime(r.par)}` },
      { label: 'Precision', value: String(r.precision), unit: r.onTrack === null ? 'of 500' : `${Math.round(r.onTrack * 100)}% on track` },
      { label: 'Penalties', value: r.penalties ? `−${r.penalties}` : '0', unit: r.rough || r.stalls ? [r.rough ? `${r.rough} hard` : '', r.stalls ? `${r.stalls} stall${r.stalls === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') : 'clean' },
      ...(pay ? [{ label: 'Pay', value: pay, unit: settlement.homeBonus ? 'home +10%' : '' }] : []),
      ...(r.race ? [{ label: 'Finish', value: ordinal(r.race.position), unit: `of ${r.race.of}` }] : []),
      ...(r.payload && Number.isFinite(r.payload.comfort) ? [r.payload.kind === 'cargo' ? { label: 'Cargo', value: `${r.payload.comfort}%`, unit: r.payload.comfort >= 100 ? 'intact' : r.payload.comfort >= 80 ? 'riding well' : r.payload.comfort >= 50 ? 'shaken' : 'damaged' } : { label: 'Passengers', value: '★'.repeat(r.payload.rating) + '☆'.repeat(5 - r.payload.rating), unit: `comfort ${r.payload.comfort}%` }] : []),
      ...(r.vsBest !== null && r.vsBest !== undefined ? [{ label: 'Vs ghost', value: splitText(r.vsBest), unit: r.ghostSaved ? 'now the ghost' : 'your best run' }] : [])]
    : [{ label: 'Objectives', value: `${run.next}`, unit: `of ${run.total}` }, { label: 'Time', value: formatMissionTime(run.elapsed), unit: `par ${formatMissionTime(m.par)}` },
      ...(run.touchdown ? [{ label: 'Touchdown', value: String(Math.round(run.touchdown.sink * 196.85)), unit: 'fpm' }] : [{ label: 'Penalties', value: `${run.rough + run.stalls}`, unit: run.stalls ? `${run.stalls} stall${run.stalls === 1 ? '' : 's'}` : 'hard pulls' }])];
  const marks = m.objectives.map((o, i) => {
    const p = o.kind === 'land' ? (dest && o.airport === dest.id ? dest : null) : Number.isFinite(o.x) && Number.isFinite(o.z) ? o : null;
    return p && { x: p.x, z: p.z, name: o.name, done: done || i < run.next, last: i === m.objectives.length - 1 };
  }).filter(Boolean);
  return { id: m.id, done, lesson, daily, verdict, kicker: `AERONAUT   ·   ${cardDate(date).toUpperCase()}${daily ? '   ·   DAILY CHALLENGE' : ''}`, name: m.name, subtitle, aircraft: type.name,
    date, score: done ? r.score : null, stars: done ? r.stars : 0, headline, metrics, pilot: view.name, rank: view.rank.title, route: (run.track ?? []).map(p => ({ x: p.x, z: p.z })), marks, destination: dest?.name ?? null };
}

/** "aeronaut-river-run-1350-2026-12-10.png" */
export const resultCardFileName = info => `aeronaut-${info.id}${info.score !== null ? `-${info.score}` : ''}-${info.date.toISOString().slice(0, 10)}.png`;
/** What goes beside the picture when it is shared. */
export const resultShareText = info => info.done
  ? `${info.name} in Aeronaut: ${info.score.toLocaleString('en')} points ${star(info.stars)} in the ${info.aircraft}. ${info.headline}.`
  : `${info.name} in Aeronaut: ${info.headline.toLowerCase()} in the ${info.aircraft}, ${info.metrics[0].value} ${info.metrics[0].unit} flown.`;

/**
 * Draw the card on context `c` at w × h. `frame` (an image or canvas) is the flight's last picture, fitted to cover
 * the card under a dark gradient; without one the card is the dark panel colour. Fonts fall back where unavailable.
 */
export function drawResultCard(c, w, h, info, frame = null) {
  const s = h / 675, pad = Math.round(56 * s);
  c.save(); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillStyle = '#11161b'; c.fillRect(0, 0, w, h);
  if (frame && frame.width > 0 && frame.height > 0) {
    const k = Math.max(w / frame.width, h / frame.height), fw = frame.width * k, fh = frame.height * k;
    c.drawImage(frame, (w - fw) / 2, (h - fh) / 2, fw, fh);
  }
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(8, 12, 16, .45)'); g.addColorStop(.55, 'rgba(8, 12, 16, .62)'); g.addColorStop(1, 'rgba(8, 12, 16, .9)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const side = c.createLinearGradient(0, 0, w * .62, 0); side.addColorStop(0, 'rgba(8, 12, 16, .5)'); side.addColorStop(1, 'rgba(8, 12, 16, 0)');
  c.fillStyle = side; c.fillRect(0, 0, w * .62, h);
  // The route box on the right fixes the width of the text.
  const box = { w: Math.round(300 * s), h: Math.round(300 * s) }; box.x = w - pad - box.w; box.y = pad + Math.round(22 * s);
  const textW = box.x - pad * 1.6;
  // Kicker and verdict.
  c.fillStyle = SIGNAL; brandmark(c, pad, pad - 2 * s, 18 * s);
  c.font = `600 ${Math.round(13 * s)}px 'DM Sans', sans-serif`; if ('letterSpacing' in c) c.letterSpacing = `${(1.8 * s).toFixed(1)}px`;
  c.fillText(info.kicker, pad + 28 * s, pad + 12 * s, textW);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.fillStyle = info.done ? SIGNAL : EMBER; c.font = `600 ${Math.round(16 * s)}px 'DM Sans', sans-serif`;
  c.fillText(info.verdict.toUpperCase(), pad, pad + 54 * s, textW);
  // Mission name and where.
  c.fillStyle = IVORY; c.font = `500 ${Math.round(info.name.length > 22 ? 48 : 58) * s}px 'DM Sans', sans-serif`;
  c.fillText(info.name, pad - 2 * s, pad + 112 * s, textW);
  c.fillStyle = MUTED; c.font = `500 ${Math.round(18 * s)}px 'DM Sans', sans-serif`;
  c.fillText(`${info.subtitle}${info.destination ? `  ·  to ${info.destination}` : ''}`, pad, pad + 144 * s, textW);
  // The score, or the reason it ended.
  const scoreY = pad + 262 * s;
  if (info.done) {
    c.fillStyle = IVORY; c.font = `500 ${Math.round(112 * s)}px 'Barlow Condensed', sans-serif`;
    const text = info.score.toLocaleString('en'); c.fillText(text, pad - 3 * s, scoreY);
    const tw = c.measureText(text).width;
    c.fillStyle = MUTED; c.font = `500 ${Math.round(22 * s)}px 'Barlow Condensed', sans-serif`; c.fillText('POINTS', pad + tw + 12 * s, scoreY - 2 * s);
    for (let i = 0; i < 3; i++) drawStar(c, pad + tw + 24 * s + i * 34 * s + 12 * s, scoreY - 44 * s, 13 * s, i < info.stars);
    c.fillStyle = MUTED; c.font = `500 ${Math.round(17 * s)}px 'DM Sans', sans-serif`; c.fillText(info.headline, pad, scoreY + 34 * s, textW);
  } else {
    c.fillStyle = IVORY; c.font = `500 ${Math.round(40 * s)}px 'DM Sans', sans-serif`;
    wrap(c, info.headline, pad - 1 * s, scoreY - 56 * s, textW, 48 * s, 2);
  }
  // Readings in columns.
  const colW = Math.min(170 * s, (textW + pad * .6) / info.metrics.length), rowY = h - pad - 70 * s;
  c.strokeStyle = 'rgba(245, 245, 239, .18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(pad, rowY - 46 * s); c.lineTo(box.x - pad * .6, rowY - 46 * s); c.stroke();
  info.metrics.forEach((m, i) => {
    const x = pad + i * colW;
    c.fillStyle = MUTED; c.font = `500 ${Math.round(12 * s)}px 'DM Sans', sans-serif`; c.fillText(m.label.toUpperCase(), x, rowY - 24 * s);
    c.fillStyle = IVORY; c.font = `500 ${Math.round(34 * s)}px 'Barlow Condensed', sans-serif`; c.fillText(m.value, x, rowY + 8 * s);
    if (m.unit) { c.fillStyle = MUTED; c.font = `500 ${Math.round(13 * s)}px 'DM Sans', sans-serif`; c.fillText(m.unit, x, rowY + 28 * s, colW - 12 * s); }
  });
  // The pilot and the aircraft along the bottom.
  c.fillStyle = IVORY; c.font = `500 ${Math.round(15 * s)}px 'DM Sans', sans-serif`;
  c.fillText(`${info.pilot}  ·  ${info.rank}  ·  ${info.aircraft}`, pad, h - pad + 8 * s, textW);
  // The track, north up, in a frosted square: objectives as rings (filled when reached), the track in signal green.
  c.fillStyle = 'rgba(245, 245, 239, .08)'; roundRect(c, box.x, box.y, box.w, box.h, 16 * s); c.fill();
  c.strokeStyle = 'rgba(245, 245, 239, .22)'; c.lineWidth = 1; c.stroke();
  const all = [...info.route, ...info.marks], pts = all.length ? fitRoute(all, box, 30 * s, 3000) : [];
  const route = pts.slice(0, info.route.length), marks = pts.slice(info.route.length);
  if (route.length > 1) {
    c.beginPath(); route.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = SIGNAL; c.lineWidth = 2.6 * s; c.stroke();
    const [sx, sy] = route[0]; c.fillStyle = IVORY; c.beginPath(); c.arc(sx, sy, 3.5 * s, 0, Math.PI * 2); c.fill();
    const [ex, ey] = route.at(-1); c.fillStyle = SIGNAL; c.beginPath(); c.arc(ex, ey, 4.5 * s, 0, Math.PI * 2); c.fill();
  }
  marks.forEach(([x, y], i) => {
    const mk = info.marks[i];
    c.lineWidth = 1.6 * s; c.strokeStyle = mk.done ? SIGNAL : 'rgba(245, 245, 239, .7)'; c.fillStyle = mk.done ? SIGNAL : 'rgba(8, 12, 16, .6)';
    c.beginPath(); c.arc(x, y, (mk.last ? 9 : 7) * s, 0, Math.PI * 2); c.fill(); c.stroke();
    if (mk.done) { c.strokeStyle = '#11161b'; c.lineWidth = 1.8 * s; c.beginPath(); c.moveTo(x - 3.5 * s, y); c.lineTo(x - 1 * s, y + 2.6 * s); c.lineTo(x + 3.8 * s, y - 2.8 * s); c.stroke(); }
  });
  c.fillStyle = 'rgba(245, 245, 239, .7)'; c.font = `600 ${Math.round(11 * s)}px 'DM Sans', sans-serif`; c.textAlign = 'center'; c.fillText('N', box.x + box.w - 16 * s, box.y + 20 * s);
  c.textAlign = 'left'; c.font = `500 ${Math.round(12 * s)}px 'DM Sans', sans-serif`; c.fillStyle = MUTED;
  const flown = info.marks.filter(m => m.done).length;
  c.fillText(`${flown} of ${info.marks.length || 0} objective${info.marks.length === 1 ? '' : 's'}${info.route.length > 1 ? '  ·  the track flown' : ''}`, box.x, box.y + box.h + 24 * s, box.w);
  c.restore();
}

function wrap(c, text, x, y, width, lineHeight, maxLines) {
  const words = String(text).split(' '), lines = []; let line = '';
  for (const w of words) { const next = line ? `${line} ${w}` : w; if (line && c.measureText(next).width > width) { lines.push(line); line = w; } else line = next; }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += '…'; }
  lines.forEach((l, i) => c.fillText(l, x, y + i * lineHeight, width));
}
function drawStar(c, x, y, r, filled) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fillStyle = filled ? SIGNAL : 'rgba(245, 245, 239, .18)'; c.fill();
}
const brandmark = (c, x, y, size) => {
  const k = size / 22; c.save(); c.translate(x, y); c.scale(k, k); c.translate(-6, -7);
  c.beginPath(); c.moveTo(6, 29); c.lineTo(19, 7); c.lineTo(23, 7); c.lineTo(12, 29); c.closePath();
  c.moveTo(19, 29); c.lineTo(28, 14); c.lineTo(36, 29); c.closePath(); c.fill(); c.restore();
};
function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
