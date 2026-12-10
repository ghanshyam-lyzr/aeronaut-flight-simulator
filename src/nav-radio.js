// The NAV1 radio: tune a VOR, an NDB or an ILS from navaids.js and fly by its needle.
// A small round instrument (an HSI in miniature): the compass card turning with the
// heading, the course pointer and its deviation bar for a VOR or a localizer with a
// TO/FROM flag, a bearing needle for an NDB, glide-slope diamonds on an ILS, and the
// station's ident, frequency and DME distance beneath. K steps through the stations
// in range, nearest first; main.js tunes the ILS when a plate's approach is flown.
// stationsInRange and indication are pure, for the tests; createNavRadio is the DOM
// (main.js imports its stylesheet, nav-radio.css, so the tests can import this file).
import { VORS, NDBS, ILS_APPROACHES, NM, receive, courseText } from './navaids.js';

/** How far each kind is received (NM), and the deviation a full-scale needle shows (degrees). */
export const RECEPTION = Object.freeze({ vor: 80, ndb: 45, ils: 25 });
export const FULL_SCALE = Object.freeze({ vor: 10, localizer: 2.5, glideslope: .7 });

const wrap180 = d => ((d % 360) + 540) % 360 - 180;

/** The stations a receiver at (x, z) picks up, nearest first. */
export function stationsInRange(x, z) {
  return [...VORS, ...NDBS, ...ILS_APPROACHES]
    .map(n => { const p = n.kind === 'ils' ? n.threshold : n; return { navaid: n, distance: Math.hypot(p.x - x, p.z - z) / NM }; })
    .filter(s => s.distance <= RECEPTION[s.navaid.kind])
    .sort((a, b) => a.distance - b.distance);
}

/**
 * What the instrument shows for `navaid` with course `course` (radians) selected, the aircraft at
 * (x, y, z) heading `heading` (radians): { valid, ident, freq, kind, course, toFrom ('TO'|'FROM'|null),
 * deviation (-1..1, needle to the right positive: fly right), glideslope (-1..1 or null, above the
 * path positive: fly down), bearing (to the station, relative to the heading, radians), dme (NM or null) }.
 */
export function indication(navaid, course, { x, y, z, heading }) {
  const r = receive(navaid, x, z, y), out = { ident: navaid.ident, freq: navaid.freq, kind: navaid.kind, course, toFrom: null, deviation: 0, glideslope: null,
    bearing: r.bearing - heading, dme: navaid.kind === 'ndb' ? null : r.distance, valid: r.distance <= RECEPTION[navaid.kind] };
  if (!out.valid) return out;
  if (navaid.kind === 'vor') {
    // Off the selected course by the angle between it and the bearing to the station; behind the station, FROM.
    let off = wrap180((r.bearing - course) * 180 / Math.PI);
    out.toFrom = Math.abs(off) <= 90 ? 'TO' : 'FROM';
    if (out.toFrom === 'FROM') off = -wrap180(off + 180);
    out.deviation = Math.max(-1, Math.min(1, off / FULL_SCALE.vor));
  } else if (navaid.kind === 'ils') {
    // The localizer is good only ahead of the threshold, within 35° of the course.
    const along = Math.cos(r.bearing - navaid.course) > Math.cos(35 * Math.PI / 180);
    out.valid = along;
    out.deviation = Math.max(-1, Math.min(1, -r.localizer / FULL_SCALE.localizer));
    out.glideslope = Math.max(-1, Math.min(1, r.glideslope / FULL_SCALE.glideslope));
  }
  return out;
}

/**
 * The radio and its instrument. `state()` gives { x, y, z, heading } (metres, radians);
 * `toast(text)` announces a tuning. Returns { element, update(), cycle(), tune(navaid), snapshot() }.
 */
export function createNavRadio({ state, toast = () => {} }) {
  const root = document.createElement('section');
  root.className = 'nav-radio'; root.hidden = true; root.setAttribute('aria-label', 'NAV1 radio');
  root.innerHTML = `<canvas width="150" height="150" aria-hidden="true"></canvas>
    <div class="nav-radio-text"><span class="nav-radio-label">NAV1</span><strong data-nav="ident">—</strong><span data-nav="freq"></span><span data-nav="dme"></span></div>`;
  const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d'), q = k => root.querySelector(`[data-nav="${k}"]`);
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2), S = 150;
  canvas.width = canvas.height = S * dpr; canvas.style.width = canvas.style.height = `${S}px`;
  let tuned = null, course = 0, last = null;

  function tune(navaid) {
    tuned = navaid ?? null; root.hidden = !tuned;
    if (!tuned) { toast('NAV1 off'); return; }
    // A VOR's course starts as the bearing to it (fly straight to the station); an ILS's is its runway's.
    const s = state();
    course = tuned.kind === 'ils' ? tuned.course : receive(tuned, s.x, s.z, s.y).bearing;
    toast(`NAV1 ${tuned.kind === 'ndb' ? 'ADF' : ''} ${tuned.ident} ${tuned.kind === 'ndb' ? `${tuned.freq} kHz` : tuned.freq.toFixed(2)}${tuned.kind === 'vor' ? ` · course ${courseText(course)}°` : ''}`.replace('  ', ' '));
    update();
  }
  /** The next station in range after the tuned one, nearest first; off after the last. */
  function cycle() {
    const s = state(), list = stationsInRange(s.x, s.z).slice(0, 8).map(e => e.navaid), i = list.indexOf(tuned);
    tune(i < 0 ? list[0] ?? null : list[i + 1] ?? null);
  }

  function update() {
    if (!tuned) return;
    const s = state(), ind = last = indication(tuned, course, s);
    q('ident').textContent = ind.ident;
    q('freq').textContent = tuned.kind === 'ndb' ? `${tuned.freq} kHz` : `${tuned.freq.toFixed(2)}${tuned.kind === 'vor' ? ` · CRS ${courseText(course)}` : ` · LOC ${courseText(course)}`}`;
    q('dme').textContent = ind.dme === null ? '' : ind.valid ? `DME ${ind.dme.toFixed(1)} NM` : 'DME ---';
    draw(ind, s.heading);
  }

  function draw(ind, heading) {
    const c = S / 2, R = S / 2 - 8;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(14, 17, 20, .82)'; ctx.beginPath(); ctx.arc(c, c, R + 6, 0, Math.PI * 2); ctx.fill();
    // The compass card, turned so the heading is at the top.
    ctx.save(); ctx.translate(c, c); ctx.rotate(-heading);
    ctx.strokeStyle = 'rgba(244, 244, 238, .9)'; ctx.fillStyle = 'rgba(244, 244, 238, .9)'; ctx.lineWidth = 1.2;
    ctx.font = "600 11px 'Barlow Condensed', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 5) {
      const a = d * Math.PI / 180, len = d % 30 === 0 ? 9 : d % 10 === 0 ? 6 : 3;
      ctx.beginPath(); ctx.moveTo(Math.sin(a) * R, -Math.cos(a) * R); ctx.lineTo(Math.sin(a) * (R - len), -Math.cos(a) * (R - len)); ctx.stroke();
      if (d % 30 === 0) { ctx.save(); ctx.translate(Math.sin(a) * (R - 18), -Math.cos(a) * (R - 18)); ctx.rotate(a); ctx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10), 0, 0); ctx.restore(); }
    }
    if (ind.valid && tuned.kind !== 'ndb') {
      // The course pointer across the card, and the deviation bar displaced from it; dots every fifth of full scale.
      ctx.rotate(ind.course);
      ctx.strokeStyle = 'hsl(300 70% 72%)'; ctx.fillStyle = 'hsl(300 70% 72%)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -R + 12); ctx.lineTo(0, -R * .42); ctx.moveTo(0, R * .42); ctx.lineTo(0, R - 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -R + 6); ctx.lineTo(-6, -R + 16); ctx.lineTo(6, -R + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(244, 244, 238, .85)';
      for (const k of [-2, -1, 1, 2]) { ctx.beginPath(); ctx.arc(k * R * .19, 0, 2.6, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'hsl(300 70% 72%)'; ctx.lineWidth = 3.4;
      const dx = ind.deviation * R * .38;
      ctx.beginPath(); ctx.moveTo(dx, -R * .38); ctx.lineTo(dx, R * .38); ctx.stroke();
      // TO / FROM: a small triangle on the course line.
      if (ind.toFrom) { ctx.fillStyle = 'rgba(244, 244, 238, .95)'; const sgn = ind.toFrom === 'TO' ? -1 : 1; ctx.beginPath(); ctx.moveTo(R * .22, sgn * R * .2); ctx.lineTo(R * .16, sgn * R * .1); ctx.lineTo(R * .28, sgn * R * .1); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
    // An NDB: a bearing needle from the tail through the centre to the station.
    if (ind.valid && tuned.kind === 'ndb') {
      ctx.save(); ctx.translate(c, c); ctx.rotate(ind.bearing);
      ctx.strokeStyle = 'hsl(48 95% 62%)'; ctx.fillStyle = 'hsl(48 95% 62%)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, R - 10); ctx.lineTo(0, -R + 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -R + 8); ctx.lineTo(-7, -R + 20); ctx.lineTo(7, -R + 20); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // The glide slope: a diamond on a scale down the right side (above the path, the diamond sits low).
    if (ind.valid && ind.glideslope !== null) {
      ctx.fillStyle = 'rgba(244, 244, 238, .85)';
      for (const k of [-2, -1, 1, 2]) { ctx.beginPath(); ctx.arc(S - 12, c + k * 14, 2.2, 0, Math.PI * 2); ctx.fill(); }
      const gy = c + ind.glideslope * 28;
      ctx.fillStyle = 'hsl(300 70% 72%)'; ctx.beginPath(); ctx.moveTo(S - 12, gy - 7); ctx.lineTo(S - 6, gy); ctx.lineTo(S - 12, gy + 7); ctx.lineTo(S - 18, gy); ctx.closePath(); ctx.fill();
    }
    // The aircraft in the middle, the lubber line at the top, and a flag when the signal is lost.
    ctx.fillStyle = 'hsl(77 88% 67%)'; ctx.beginPath(); ctx.moveTo(c, c - 9); ctx.lineTo(c + 7, c + 7); ctx.lineTo(c, c + 3); ctx.lineTo(c - 7, c + 7); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(c, 2); ctx.lineTo(c - 5, 10); ctx.lineTo(c + 5, 10); ctx.closePath(); ctx.fill();
    if (!ind.valid) { ctx.fillStyle = 'hsl(4 78% 58%)'; ctx.fillRect(c - 24, c + 22, 48, 16); ctx.fillStyle = '#fff'; ctx.font = "700 11px 'Barlow Condensed', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tuned.kind === 'ils' ? 'NO LOC' : 'NAV', c, c + 30); }
  }

  return { element: root, update, cycle, tune, snapshot: () => ({ tuned: tuned?.ident ?? null, course, indication: last && { ...last } }) };
}
