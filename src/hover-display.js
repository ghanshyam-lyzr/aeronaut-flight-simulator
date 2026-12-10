// The helicopter flight display: what a rotorcraft pilot needs and a fixed-wing PFD does not show. An attitude ball, the
// hover display (the drift over the ground as a vector from the centre, in the cabin's frame), radar altitude and
// vertical speed, torque and rotor RPM, and the annunciators for the rotor's own regimes the flight model already
// computes: ETL (translational lift, src/handling.js), VRS (vortex ring state: settling with power) and HOVER HOLD.
// It sits in the PFD's bezel (I toggles it) and only reads the flight state.
import './pfd.css';
import { FEET, FPM, KNOT } from './autopilot.js';
import { rotorRegimes, HOVER_SCALE_KT } from './hover-regimes.js';

export { rotorRegimes, HOVER_SCALE_KT };

const W = 420, H = 300, DEG = Math.PI / 180;
const SKY = '#2f6fb6', GROUND = '#7a5230', WHITE = '#f4f4ee', GREEN = '#b8f15a', AMBER = '#ffbf3c', RED = '#ff5a4f', CYAN = '#6fe3ff', MAGENTA = '#ff6cf0';
const DIM = 'rgba(244,244,238,.55)', PANEL = 'rgba(28,32,38,0.86)';
export function createHoverDisplay({ flight, groundAt = () => 0, systems = null }) {
  const root = document.createElement('section');
  root.className = 'pfd hfd';
  root.setAttribute('aria-label', 'Helicopter flight display');
  root.hidden = true;
  const canvas = document.createElement('canvas');
  root.append(canvas);
  const ctx = canvas.getContext('2d');
  let dpr = 0, userChoice = null;

  function text(str, x, y, { size = 13, color = WHITE, align = 'center', weight = 500 } = {}) {
    ctx.font = `${weight} ${size}px 'Barlow Condensed', sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function attitude(s, cx, cy, r) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-s.bank);
    const off = s.pitch / DEG * 3;
    ctx.fillStyle = SKY; ctx.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3);
    ctx.fillStyle = GROUND; ctx.fillRect(-r * 2, off, r * 4, r * 3);
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-r * 2, off); ctx.lineTo(r * 2, off); ctx.stroke();
    for (const p of [-20, -10, 10, 20]) { const y = off - p * 3, half = p % 20 ? 10 : 18; ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(244,244,238,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 12, cy); ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 34, cy); ctx.stroke();
    ctx.fillStyle = AMBER; ctx.fillRect(cx - 3, cy - 3, 6, 6);
  }

  // The hover display: rings at half and full scale, the drift vector from the centre, and a cross for the cabin.
  function hover(r, cx, cy, radius) {
    ctx.strokeStyle = 'rgba(244,244,238,.25)'; ctx.lineWidth = 1;
    for (const k of [0.5, 1]) { ctx.beginPath(); ctx.arc(cx, cy, radius * k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy); ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius); ctx.stroke();
    const kt = Math.hypot(r.forward, r.right) / KNOT, scale = radius / HOVER_SCALE_KT, clampTo = Math.min(1, HOVER_SCALE_KT / Math.max(kt, 1e-6));
    const x = cx + r.right / KNOT * scale * clampTo, y = cy - r.forward / KNOT * scale * clampTo;
    const over = kt > HOVER_SCALE_KT;
    ctx.strokeStyle = over ? DIM : CYAN; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = over ? DIM : CYAN; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    text(`${kt.toFixed(1)} KT`, cx, cy + radius + 13, { size: 12, color: over ? DIM : CYAN, weight: 600 });
    text('DRIFT', cx, cy - radius - 11, { size: 11, color: DIM });
  }

  // A vertical bar gauge: value 0–max with a green band and a red line.
  function gauge(x, y, h, label, value, { max = 1.2, green = [0.95, 1.05], redAbove = null, redBelow = null, format = v => `${Math.round(v * 100)}` } = {}) {
    const w = 14, at = v => y + h - Math.min(max, Math.max(0, v)) / max * h;
    ctx.fillStyle = PANEL; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(184,241,90,.35)'; ctx.fillRect(x, at(green[1]), w, at(green[0]) - at(green[1]));
    const warn = (redAbove !== null && value > redAbove) || (redBelow !== null && value < redBelow);
    ctx.fillStyle = warn ? RED : WHITE; ctx.fillRect(x - 3, at(value) - 1.5, w + 6, 3);
    for (const line of [redAbove, redBelow]) if (line !== null) { ctx.fillStyle = RED; ctx.fillRect(x, at(line) - 1, w, 2); }
    text(label, x + w / 2, y - 10, { size: 11, color: DIM });
    text(format(value), x + w / 2, y + h + 11, { size: 14, color: warn ? RED : WHITE, weight: 600 });
  }

  function draw() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (ratio !== dpr) { dpr = ratio; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const f = flight(), s = f.state, r = rotorRegimes(s, f.type, s.windVelocity ?? {});
    // Annunciators: the rotor's regimes and the hover hold.
    const modes = [];
    modes.push(s.autopilot ? ['HOVER HOLD', GREEN] : ['MANUAL', DIM]);
    if (r.vrs > 0.05) modes.push(['VRS', Math.floor(performance.now() / 350) % 2 ? RED : WHITE]);
    else if (r.etl > 0.6 && !s.grounded) modes.push(['ETL', GREEN]);
    if (systems?.engineFailed) modes.push(['ENG OUT', RED]);
    if (!s.grounded && (s.rotorSpeed ?? 1) < 0.9) modes.push(['ROTOR LOW', RED]);
    const slot = (W - 20) / Math.max(4, modes.length);
    modes.forEach(([m, c], i) => text(m, 10 + slot * (i + 0.5), 14, { size: 15, color: c, weight: 600 }));
    attitude(s, 92, 150, 72);
    hover(r, 232, 150, 62);
    // Radar altitude and vertical speed.
    const agl = Math.max(0, s.position.y - groundAt(s.position.x, s.position.z) - (f.type.groundClearance ?? 0)) / FEET;
    ctx.fillStyle = '#0b0d10'; ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(W / 2 - 160, 252, 120, 34, 5); ctx.fill(); ctx.stroke();
    text(`${agl < 1000 ? Math.round(agl) : Math.round(agl / 10) * 10} ft`, W / 2 - 100, 270, { size: 19, weight: 600 });
    text('RAD ALT', W / 2 - 100, 244, { size: 11, color: DIM });
    const vs = s.verticalSpeed / FPM;
    text(`${vs >= 0 ? '+' : '−'}${Math.abs(Math.round(vs / 10) * 10)} fpm`, W / 2 + 12, 270, { size: 17, color: r.vrs > 0.05 ? RED : WHITE, weight: 600 });
    text('V/S', W / 2 + 12, 244, { size: 11, color: DIM });
    // Torque (collective, 100% to hover) and rotor RPM.
    gauge(332, 52, 170, 'TRQ', r.torque, { max: 1.3, green: [0.4, 1.0], redAbove: 1.15 });
    gauge(382, 52, 170, 'NR', s.rotorSpeed ?? 1, { max: 1.2, green: [0.95, 1.05], redBelow: 0.9, redAbove: 1.1 });
    text(`GS ${Math.round(Math.hypot(s.velocity.x, s.velocity.z) / KNOT)}`, 300, 270, { size: 13, color: DIM, align: 'left' });
    text(`${Math.round(((s.heading / DEG) + 360) % 360).toString().padStart(3, '0')}°`, 300, 252, { size: 13, color: MAGENTA, align: 'left' });
  }

  function update() {
    const f = flight(), rotor = !!f.type.flight.rotorcraft;
    // Shown by default in rotorcraft (until the pilot closes it with I).
    root.hidden = !rotor || userChoice === false;
    if (!root.hidden) { document.body.classList.add('pfd-open'); draw(); }
  }

  return { element: root, update, toggle: () => { userChoice = userChoice === false; update(); return userChoice; }, get open() { return !root.hidden; } };
}
