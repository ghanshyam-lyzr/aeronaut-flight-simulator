// The glass HUD: the flight view's instruments as translucent glass around the world instead of a full-width strip.
// Speed and altitude tapes stand either side of the view's centre (speed bands from the airspeed envelope, the
// altitude reminder's bug, vertical speed beside the altitude, ground speed and Mach or rotor speed under the speed,
// height above ground under the altitude), a heading tape runs along the bottom, and a systems bar below it adapts to
// the aircraft: thrust (and afterburner) on jets, power on propellers, collective, rotor speed and a hover vector on
// rotorcraft, with gear, flaps, trim, G, wind and the flight clock. Its buttons press the classic strip's own controls,
// which stay in the page (hidden) so every control keeps a single owner. The tape arithmetic is in src/hud-tapes.js.
import './glass-hud.css';
import { measure, unitLabel } from './units.js';
import { TAPES, tapeTicks, vsPointer, machNumber } from './hud-tapes.js';
import { attitudeLadder, BANK_MARKS, HUD_MODE_LABELS } from './hud-ladder.js';

const CARDINAL = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/**
 * Builds the HUD into `root` (the flight HUD layer). `api`: state(), type(), family() ('jet' | 'prop' | 'rotor'),
 * units(), agl() (metres), envelope() (airspeed-envelope.js, or null), reminder() (target in feet MSL, or null),
 * groundTrack() ({ speed, track } or null), press(id) (clicks a classic control). Returns { update(), element }.
 */
export function createGlassHud(root, api) {
  const el = document.createElement('div');
  el.className = 'ghud'; el.setAttribute('aria-hidden', 'false');
  el.innerHTML = `<canvas class="ghud-ladder" aria-hidden="true"></canvas>
    <div class="ghud-tape ghud-speed" aria-label="Airspeed"><canvas></canvas><div class="ghud-readout"><b id="ghud-speed">0</b></div><span class="ghud-unit" id="ghud-speed-unit">KT</span>
      <span class="ghud-under"><span id="ghud-gs">GS 0</span><span id="ghud-mach"></span></span></div>
    <div class="ghud-tape ghud-alt" aria-label="Altitude"><canvas></canvas><button class="ghud-readout" id="ghud-alt-btn" aria-label="Altitude · set the altitude reminder"><b id="ghud-alt">0</b></button><span class="ghud-unit" id="ghud-alt-unit">FT</span>
      <span class="ghud-under"><span id="ghud-agl">R 0</span><span id="ghud-vs">0</span></span></div>
    <div class="ghud-heading" aria-label="Heading"><canvas></canvas><button class="ghud-hdg" id="ghud-hdg-btn" aria-label="Heading · set the selected heading"><b id="ghud-hdg">000</b></button></div>
    <div class="ghud-bar" role="group" aria-label="Aircraft systems">
      <div class="ghud-power"><svg class="ghud-arc" viewBox="0 0 64 40" aria-hidden="true"><path class="track" d="M6 34a26 26 0 0 1 52 0"/><path class="fill" id="ghud-arc" d="M6 34a26 26 0 0 1 52 0"/></svg>
        <span><small id="ghud-power-label">Thrust</small><b id="ghud-power">0%</b><em id="ghud-ab" hidden>AB</em></span></div>
      <div class="ghud-cell ghud-rotor" id="ghud-rotor-cell" hidden><small>Rotor</small><b id="ghud-rotor">100%</b></div>
      <div class="ghud-cell ghud-hover" id="ghud-hover-cell" hidden><small>Drift</small><svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="10"/><line id="ghud-drift" x1="0" y1="0" x2="0" y2="0"/></svg></div>
      <button class="ghud-cell" id="ghud-gear" title="Landing gear (G)"><small>Gear</small><b id="ghud-gear-state">UP</b><i class="ghud-lights"><s></s><s></s><s></s></i></button>
      <button class="ghud-cell" id="ghud-flaps" title="Flaps (F)"><small>Flaps</small><b id="ghud-flaps-state">0°</b></button>
      <button class="ghud-cell" id="ghud-trim" title="Pitch trim ([ ] or T)"><small>Trim</small><b id="ghud-trim-state">0.0</b></button>
      <div class="ghud-cell ghud-hdg-cell"><small>HDG</small><b id="ghud-hdg-cell">360</b></div>
      <div class="ghud-cell ghud-g-cell"><small>G</small><b id="ghud-g">1.0</b></div>
      <div class="ghud-cell ghud-wind"><small>Wind</small><b><span id="ghud-wind">0</span><svg id="ghud-wind-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14.5v-11M4.5 7 8 3l3.5 4"/></svg></b></div>
      <div class="ghud-clock"><span id="ghud-time">00:00</span><button id="ghud-reset" aria-label="Restart flight (R)" title="Restart flight (R)">${SVG('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>')}</button><button id="ghud-photo" aria-label="Photo mode (O)" title="Photo mode (O)">${SVG('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>')}</button><button id="ghud-pause" aria-label="Pause flight (P)" title="Pause flight (P)">${SVG('<path d="M8 5v14M16 5v14"/>')}</button></div>
    </div>`;
  root.append(el);
  // The mode chip lives outside the HUD so it still shows when H has hidden everything.
  const chip = document.createElement('p'); chip.className = 'ghud-mode'; chip.setAttribute('role', 'status'); root.append(chip);
  let chipTimer = 0;
  const $ = id => el.querySelector(`#${id}`), text = id => document.getElementById(id)?.textContent?.trim() ?? '';
  const canvases = { speed: el.querySelector('.ghud-speed canvas'), alt: el.querySelector('.ghud-alt canvas'), heading: el.querySelector('.ghud-heading canvas') };
  for (const [id, target] of [['ghud-alt-btn', 'altitude-bug'], ['ghud-hdg-btn', 'heading-bug'], ['ghud-gear', 'gear-btn'], ['ghud-flaps', 'flaps-btn'], ['ghud-trim', 'trim-btn'], ['ghud-reset', 'reset-btn'], ['ghud-pause', 'pause-btn'], ['ghud-photo', 'photo-btn']])
    $(id).onclick = () => api.press(target);

  function fit(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return null;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    const c = canvas.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
    c.font = `500 13px 'Barlow Condensed', sans-serif`; c.textBaseline = 'middle'; c.lineCap = 'round';
    return { c, w, h };
  }
  // A vertical tape: ticks every minor step, numbers at the major ones, coloured bands behind, a bug, a trend line.
  function vertical(canvas, value, steps, side, { bands = [], bug = null, trend = 0 } = {}) {
    const f = fit(canvas); if (!f) return;
    const { c, w, h } = f, y = v => h / 2 - (v - value) / steps.span * h, edge = side === 'left' ? w - 1 : 1, dir = side === 'left' ? -1 : 1;
    for (const b of bands) {
      const y0 = Math.max(0, Math.min(h, y(b.to))), y1 = Math.max(0, Math.min(h, y(b.from)));
      if (y1 > y0) { c.fillStyle = b.color; c.fillRect(side === 'left' ? w - 6 : 0, y0, 6, y1 - y0); }
    }
    c.strokeStyle = 'hsl(60 20% 97% / .82)'; c.fillStyle = 'hsl(60 20% 97% / .9)'; c.lineWidth = 1.2;
    c.textAlign = side === 'left' ? 'right' : 'left';
    for (const t of tapeTicks(value, steps)) {
      const ty = h / 2 - t.offset * h, len = t.major ? 12 : 7;
      c.beginPath(); c.moveTo(edge, ty); c.lineTo(edge + dir * len, ty); c.stroke();
      if (t.major && Math.abs(ty - h / 2) > 16 && t.value >= 0) c.fillText(t.value.toLocaleString('en'), edge + dir * 17, ty);
    }
    if (trend) { const ty = Math.max(4, Math.min(h - 4, y(value + trend))); c.strokeStyle = 'hsl(77 88% 67%)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(edge + dir * 3, h / 2); c.lineTo(edge + dir * 3, ty); c.stroke(); }
    if (bug !== null) {
      const by = y(bug); if (by > -6 && by < h + 6) { c.fillStyle = 'hsl(77 88% 67%)'; c.beginPath(); const bx = edge; c.moveTo(bx, Math.max(0, Math.min(h, by)) - 7); c.lineTo(bx + dir * 9, Math.max(0, Math.min(h, by))); c.lineTo(bx, Math.max(0, Math.min(h, by)) + 7); c.closePath(); c.fill(); }
    }
  }
  function headingTape(canvas, heading, selected) {
    const f = fit(canvas); if (!f) return;
    const { c, w, h } = f, steps = TAPES.heading;
    c.strokeStyle = 'hsl(60 20% 97% / .82)'; c.fillStyle = 'hsl(60 20% 97% / .9)'; c.lineWidth = 1.2; c.textAlign = 'center';
    for (const t of tapeTicks(heading, steps, 360)) {
      const x = w / 2 + t.offset * w, len = t.major ? 9 : 5;
      c.beginPath(); c.moveTo(x, 1); c.lineTo(x, 1 + len); c.stroke();
      if (t.major && Math.abs(x - w / 2) > 26) {
        const label = CARDINAL[t.value] ?? (t.value % 30 === 0 ? String(t.value / 10).padStart(2, '0') : '');
        if (label) { c.fillStyle = CARDINAL[t.value] ? 'hsl(77 88% 67%)' : 'hsl(60 20% 97% / .9)'; c.fillText(label, x, h - 10); }
      }
    }
    if (selected !== null) {
      let d = ((selected - heading + 540) % 360) - 180; d = Math.max(-steps.span / 2, Math.min(steps.span / 2, d));
      const x = w / 2 + d / steps.span * w; c.fillStyle = 'hsl(77 88% 67%)'; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x, 8); c.closePath(); c.fill();
    }
  }

  let lastFamily = '';
  const last = { speed: 0, accel: 0, time: null };
  function update() {
    const s = api.state(), type = api.type(), u = api.units(), family = api.family(), f = type.flight;
    if (family !== lastFamily) {
      lastFamily = family; el.dataset.family = family;
      $('ghud-power-label').textContent = family === 'rotor' ? 'Collective' : family === 'jet' ? 'Thrust' : 'Power';
      $('ghud-rotor-cell').hidden = $('ghud-hover-cell').hidden = family !== 'rotor';
      $('ghud-speed-unit').textContent = unitLabel('speed', u, true); $('ghud-alt-unit').textContent = unitLabel('altitude', u, true);
    }
    const airspeed = s.airspeed ?? s.speed, speed = measure('speed', airspeed, u), alt = measure('altitude', s.position.y, u);
    const sSteps = TAPES.speed[u] ?? TAPES.speed.aviation, aSteps = TAPES.altitude[u] ?? TAPES.altitude.aviation;
    // Bands in the pilot's units: red below the stall, amber to the low margin, amber caution, red past the red line.
    const e = api.envelope(), k = kt => measure('speed', kt / 1.94384, u);
    const bands = e ? [{ from: -1e4, to: k(e.stall), color: 'hsl(4 80% 56%)' }, { from: k(e.stall), to: k(e.low), color: 'hsl(40 95% 58%)' },
      { from: k(e.caution), to: k(e.overspeed), color: 'hsl(40 95% 58%)' }, { from: k(e.overspeed), to: 1e5, color: 'hsl(4 80% 56%)' }] : [];
    // Speed trend: where the speed will be in 6 s at the present (smoothed) acceleration.
    const now = performance.now() / 1000, dt = now - (last.time ?? now);
    if (dt > 0 && dt < .5) last.accel += ((airspeed - last.speed) / dt - last.accel) * Math.min(1, dt * 2); else if (dt >= .5) last.accel = 0;
    last.time = now; last.speed = airspeed;
    const trend = Math.abs(last.accel) > .05 ? measure('speed', last.accel * 6, u) : 0;
    vertical(canvases.speed, speed, sSteps, 'left', { bands, trend });
    const reminder = api.reminder(), bug = reminder === null ? null : measure('altitude', reminder / 3.28084, u);
    vertical(canvases.alt, alt, aSteps, 'right', { bug, trend: measure('altitude', s.verticalSpeed * 6, u) });
    $('ghud-speed').textContent = Math.round(speed).toLocaleString('en');
    const altStep = u === 'metric' ? 1 : 10;
    $('ghud-alt').textContent = Math.max(0, Math.round(alt / altStep) * altStep).toLocaleString('en');
    const agl = api.agl(), gt = api.groundTrack();
    $('ghud-agl').textContent = `R ${measure('altitude', Math.max(0, agl), u).toLocaleString('en')}`; $('ghud-agl').classList.toggle('low', agl < 300);
    $('ghud-gs').textContent = `GS ${gt ? Math.round(measure('speed', gt.speed, u)) : '—'}`;
    $('ghud-mach').textContent = family === 'jet' ? `M ${machNumber(s.speed ?? airspeed, s.position.y).toFixed(2).replace(/^0/, '')}` : '';
    const vs = measure('climb', s.verticalSpeed, u);
    $('ghud-vs').textContent = `${vs > 0 ? '▲' : vs < 0 ? '▼' : ''} ${Math.abs(vs).toLocaleString('en', { maximumFractionDigits: u === 'metric' ? 1 : 0 })}`;
    el.style.setProperty('--vs', vsPointer(s.verticalSpeed).toFixed(3));
    const heading = ((s.heading ?? 0) * 180 / Math.PI + 360) % 360, selected = Number(text('heading-bug-value'));
    headingTape(canvases.heading, heading, Number.isFinite(selected) && text('heading-bug-value') !== '---' ? selected : null);
    $('ghud-hdg').textContent = $('ghud-hdg-cell').textContent = String(Math.round(heading) % 360 || 360).padStart(3, '0');
    // Systems: the power gauge, and the classic strip's own readouts for gear, flaps and trim.
    const power = Math.max(0, Math.min(1, s.throttle ?? 0));
    $('ghud-arc').style.strokeDasharray = `${(power * 81.7).toFixed(1)} 200`;
    $('ghud-power').textContent = `${Math.round(power * 100)}%`; $('ghud-ab').hidden = !s.afterburner;
    if (family === 'rotor') {
      $('ghud-rotor').textContent = `${Math.round((s.rotorSpeed ?? 1) * 100)}%`;
      const v = gt && gt.speed > .2 ? gt : null, len = v ? Math.min(9, 2 + v.speed / 2) : 0, a = v ? v.track - (s.heading ?? 0) : 0;
      $('ghud-drift').setAttribute('x2', (Math.sin(a) * len).toFixed(1)); $('ghud-drift').setAttribute('y2', (-Math.cos(a) * len).toFixed(1));
    }
    const gear = text('gear-state'), fixed = !!type.fixedGear || family === 'rotor';
    $('ghud-gear').hidden = fixed; $('ghud-gear-state').textContent = gear || (s.gearDown ? 'DOWN' : 'UP'); $('ghud-gear').classList.toggle('down', !!s.gearDown);
    $('ghud-gear').classList.toggle('warn', !document.getElementById('gear-warning')?.hidden);
    $('ghud-flaps').hidden = family === 'rotor' || document.getElementById('flaps-btn')?.disabled; $('ghud-flaps-state').textContent = text('flaps-state') || '0°';
    const trim = text('trim-state') || '0.0'; $('ghud-trim').hidden = /n\/a/i.test(trim); $('ghud-trim-state').textContent = trim;
    $('ghud-g').textContent = (Math.abs(s.gForce ?? 1) < .05 ? 0 : s.gForce ?? 1).toFixed(1); $('ghud-g').classList.toggle('over', (s.gForce ?? 1) > 6);
    $('ghud-wind').textContent = text('wind-speed') || '0';
    const arrow = document.getElementById('wind-rel-arrow'); $('ghud-wind-arrow').style.transform = arrow?.style.transform ?? '';
    $('ghud-time').textContent = text('flight-timer') || '00:00';
    $('ghud-pause').classList.toggle('paused', /resume|play/i.test(document.getElementById('pause-btn')?.getAttribute('aria-label') ?? ''));
  }

  // Pitch ladder and bank scale over the view's centre.
  const ladderCanvas = el.querySelector('.ghud-ladder');
  function ladder(camera, w, h) {
    const f = fit(ladderCanvas); if (!f) return;
    const { c } = f, cx = w / 2, cy = h / 2, s = api.state();
    // The ladder about the view's centre, rolled with the bank; lines fade toward the edge of the ladder.
    // Phones get a smaller ladder that fits between the edge tapes.
    const k = w < 551 ? .62 : w <= 1200 ? .8 : 1, fov = camera.fov || 60, { lines, angle } = attitudeLadder(s.pitch ?? 0, s.bank ?? 0, h / fov), reach = Math.min(170 * k, h * .24);
    c.save(); c.beginPath(); c.rect(cx - 236 * k, h * .1, 472 * k, h * .8); c.clip();
    c.translate(cx, cy); c.rotate(angle);
    c.textAlign = 'center'; c.font = `500 12px 'Barlow Condensed', sans-serif`;
    for (const line of lines) {
      const alpha = Math.max(0, Math.min(1, 1 - (Math.abs(line.offset) - reach * .55) / (reach * .45)));
      if (alpha <= 0) continue;
      c.save(); c.translate(0, -line.offset); c.globalAlpha = alpha;
      const horizon = line.pitch === 0, half = (horizon ? 220 : 72) * k, gap = (horizon ? 44 : 30) * k, tick = line.pitch > 0 ? 8 : -8;
      const path = () => { c.beginPath(); c.moveTo(-half, horizon ? 0 : tick); c.lineTo(-half, 0); c.lineTo(-gap, 0); c.moveTo(gap, 0); c.lineTo(half, 0); c.lineTo(half, horizon ? 0 : tick); };
      c.setLineDash(line.pitch < 0 ? [7, 5] : []);
      path(); c.lineWidth = 3.4; c.strokeStyle = 'hsl(210 30% 4% / .45)'; c.stroke();
      path(); c.lineWidth = 1.5; c.strokeStyle = horizon ? 'hsl(77 88% 67%)' : 'hsl(60 20% 97% / .92)'; c.stroke();
      if (!horizon) { c.fillStyle = 'hsl(60 20% 97% / .92)'; c.fillText(String(Math.abs(line.pitch)), -half - 13, 0); c.fillText(String(Math.abs(line.pitch)), half + 13, 0); }
      c.restore();
    }
    c.restore();
    // Bank scale: fixed marks across the top of a circle round the centre; the pointer is the sky's, turning against the bank.
    const r = Math.min(150 * k, h * .21), mark = a => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
    c.save(); c.lineCap = 'round'; c.strokeStyle = 'hsl(60 20% 97% / .78)'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2 - Math.PI / 3, -Math.PI / 2 + Math.PI / 3); c.stroke();
    for (const m of BANK_MARKS) for (const side of m ? [-1, 1] : [1]) {
      const a = side * m * Math.PI / 180, long = m % 30 === 0 ? 11 : 6, [x0, y0] = mark(a), x1 = cx + Math.sin(a) * (r + long), y1 = cy - Math.cos(a) * (r + long);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    const bank = Math.max(-1.2, Math.min(1.2, s.bank ?? 0)), [px, py] = mark(-bank);
    c.translate(px, py); c.rotate(-bank); c.beginPath(); c.moveTo(0, 2); c.lineTo(-6, 12); c.lineTo(6, 12); c.closePath();
    c.fillStyle = Math.abs(bank) > 1.05 ? 'hsl(40 95% 58%)' : 'hsl(77 88% 67%)'; c.fill();
    c.restore();
  }
  /** Name the HUD mode briefly after H changes it. */
  function showMode(mode, hint) {
    chip.innerHTML = `<b>${HUD_MODE_LABELS[mode]}</b>${hint ? `<span>${hint}</span>` : ''}`; chip.classList.add('show');
    clearTimeout(chipTimer); chipTimer = setTimeout(() => chip.classList.remove('show'), 2200);
  }

  return { update, ladder, showMode, element: el };
}
