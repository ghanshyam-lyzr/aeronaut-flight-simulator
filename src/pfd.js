// Primary flight display: an airliner-style PFD drawn on a canvas. Attitude with pitch ladder and bank scale, speed and
// altitude tapes with the autopilot's bugs, a vertical-speed scale, a heading strip, ILS diamonds, magenta
// flight-director command bars and the autopilot's mode annunciator. Opens with I, and by itself when the autopilot
// engages. It only reads the flight state and the Autopilot (src/autopilot.js).
import './pfd.css';
import { stallSpeed } from './stall.js';
import { bestClimb } from './performance.js';
import { stallCharacter } from './stall-behaviour.js';
import { FEET, KNOT, FPM, approachGeometry, LOC_FULL_SCALE, GS_FULL_SCALE, APR_MINIMUMS, autopilotAvailable } from './autopilot.js';

const DEG = Math.PI / 180;
const W = 420, H = 300;
const SKY = '#2f6fb6', SKY_TOP = '#1f4f8c', GROUND = '#7a5230', GROUND_LOW = '#5c3c22';
const RED = '#ff5a4f', WHITE = '#f4f4ee', MAGENTA = '#ff6cf0', GREEN = '#b8f15a', AMBER = '#ffbf3c', CYAN = '#6fe3ff', TAPE = 'rgba(28,32,38,0.86)';
const PX_PER_DEG = 4.2;

export function createPfd({ flight, autopilot, runway = () => null, extras = [], systems = null, atmosphere = null, stall = null }) {
  const root = document.createElement('section');
  root.className = 'pfd';
  root.setAttribute('aria-label', 'Primary flight display');
  root.hidden = true;
  const canvas = document.createElement('canvas');
  root.append(canvas);
  // Further displays (the navigation display) stack under the PFD in the same bezel.
  for (const extra of extras) root.append(extra.element);
  const ctx = canvas.getContext('2d');
  let dpr = 0, userChoice = null, wasEngaged = false, wasShear = false, trend = 0, lastSpeed = null, lastTime = 0;

  function size() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (ratio === dpr) return;
    dpr = ratio;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  }

  function text(str, x, y, { size = 13, color = WHITE, align = 'center', weight = 500, base = 'middle' } = {}) {
    ctx.font = `${weight} ${size}px 'Barlow Condensed', sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.fillText(str, x, y);
  }

  // Attitude: horizon, pitch ladder and bank scale inside a rounded window centred at (cx, cy).
  function attitude(s, cx, cy, w, h, director) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 10); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-s.bank);
    const offset = s.pitch / DEG * PX_PER_DEG;
    const sky = ctx.createLinearGradient(0, -400 + offset, 0, offset);
    sky.addColorStop(0, SKY_TOP); sky.addColorStop(1, SKY);
    ctx.fillStyle = sky; ctx.fillRect(-400, -800 + offset, 800, 800);
    const ground = ctx.createLinearGradient(0, offset, 0, 400 + offset);
    ground.addColorStop(0, GROUND); ground.addColorStop(1, GROUND_LOW);
    ctx.fillStyle = ground; ctx.fillRect(-400, offset, 800, 800);
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-400, offset); ctx.lineTo(400, offset); ctx.stroke();
    // Pitch ladder every 2.5°, labelled every 10°.
    for (let p = -40; p <= 40; p += 2.5) {
      if (!p) continue;
      const y = offset - p * PX_PER_DEG;
      if (Math.abs(y) > h) continue;
      const major = p % 10 === 0, half = major ? 34 : p % 5 === 0 ? 20 : 9;
      ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
      if (major) { text(String(Math.abs(p)), -half - 12, y, { size: 12 }); text(String(Math.abs(p)), half + 12, y, { size: 12 }); }
    }
    ctx.restore();
    // Bank scale: fixed ticks, a pointer that turns with the horizon.
    ctx.save(); ctx.translate(cx, cy);
    const r = h / 2 - 14;
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2 - 60 * DEG, -Math.PI / 2 + 60 * DEG); ctx.stroke();
    for (const b of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const a = -Math.PI / 2 + b * DEG, long = Math.abs(b) === 30 || Math.abs(b) === 60;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * (r + (long ? 10 : 6)), Math.sin(a) * (r + (long ? 10 : 6))); ctx.stroke();
    }
    ctx.fillStyle = WHITE;
    ctx.beginPath(); ctx.moveTo(0, -r - 1); ctx.lineTo(-6, -r - 11); ctx.lineTo(6, -r - 11); ctx.closePath(); ctx.fill();
    ctx.rotate(-s.bank);
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.moveTo(0, -r + 1); ctx.lineTo(-7, -r + 12); ctx.lineTo(7, -r + 12); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Flight director: magenta command bars, offset by the difference between commanded and actual attitude.
    if (director) {
      const dx = Math.max(-1, Math.min(1, (director.bank - s.bank) / (20 * DEG))) * 56;
      const dy = Math.max(-1, Math.min(1, (director.pitch - s.pitch) / (8 * DEG))) * -50;
      ctx.strokeStyle = MAGENTA; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 60, cy + dy); ctx.lineTo(cx + 60, cy + dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + dx, cy - 54); ctx.lineTo(cx + dx, cy + 54); ctx.stroke();
      ctx.lineCap = 'butt';
    }
    // The aircraft symbol: amber wings and a centre square, fixed to the display.
    ctx.fillStyle = '#111'; ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
    for (const sign of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + sign * 70, cy); ctx.lineTo(cx + sign * 34, cy); ctx.lineTo(cx + sign * 34, cy + 9); ctx.stroke();
    }
    ctx.fillStyle = AMBER; ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
  }

  // A vertical tape: values scroll past a fixed readout box; `bug` marks the autopilot target.
  function tape(x, y, w, h, value, step, pxPerStep, label, { bug = null, align = 'left', format = v => String(v), bands = [], marks = [] } = {}) {
    ctx.save();
    ctx.fillStyle = TAPE; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); ctx.clip();
    const cy = y + h / 2, first = Math.floor((value - (h / 2) / pxPerStep * step) / step) * step;
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.2;
    for (let v = first; v <= value + (h / 2) / pxPerStep * step + step; v += step) {
      const ty = cy - (v - value) / step * pxPerStep, edge = align === 'left' ? x + w : x;
      const major = Math.round(v / step) % 2 === 0;
      ctx.beginPath(); ctx.moveTo(edge, ty); ctx.lineTo(edge + (align === 'left' ? -1 : 1) * (major ? 12 : 6), ty); ctx.stroke();
      if (major && v >= 0) text(format(v), align === 'left' ? x + w - 18 : x + 18, ty, { size: 13, align: align === 'left' ? 'right' : 'left', color: 'rgba(244,244,238,.85)' });
    }
    // Speed bands on the tape's inner edge (the stall's red, the low-speed amber) and labelled marks (Vy).
    const at = v => cy - (v - value) / step * pxPerStep, inner = align === 'left' ? x + w - 5 : x;
    for (const band of bands) {
      const top = Math.max(y, at(band.to)), bottom = Math.min(y + h, at(band.from));
      if (bottom <= top) continue;
      ctx.fillStyle = band.color; ctx.fillRect(inner, top, 5, bottom - top);
    }
    if (bug !== null) {
      const by = Math.max(y + 6, Math.min(y + h - 6, cy - (bug - value) / step * pxPerStep)), edge = align === 'left' ? x + w : x;
      ctx.fillStyle = MAGENTA; ctx.beginPath();
      ctx.moveTo(edge, by - 7); ctx.lineTo(edge + (align === 'left' ? -9 : 9), by - 7); ctx.lineTo(edge + (align === 'left' ? -9 : 9), by + 7); ctx.lineTo(edge, by + 7);
      ctx.lineTo(edge + (align === 'left' ? -4 : 4), by); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Readout box.
    ctx.fillStyle = '#0b0d10'; ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x - 2, cy - 15, w + 4, 30, 5); ctx.fill(); ctx.stroke();
    text(format(Math.round(value)), x + w / 2, cy + 1, { size: 21, weight: 500 });
    text(label, x + w / 2, y - 9, { size: 12, color: 'rgba(244,244,238,.7)' });
    for (const mark of marks) {
      const my = at(mark.value);
      if (my < y + 4 || my > y + h - 4) continue;
      // Drawn outside the tape, beside the attitude display, so it never covers the scale's numbers.
      const edge = align === 'left' ? x + w : x, dir = align === 'left' ? 1 : -1;
      ctx.strokeStyle = mark.color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(edge - dir * 8, my); ctx.lineTo(edge + dir * 8, my); ctx.stroke();
      text(mark.label, edge + dir * 11, my, { size: 13, color: mark.color, weight: 700, align: dir > 0 ? 'left' : 'right' });
    }
  }

  function draw() {
    const f = flight(), s = f.state, a = autopilot;
    size();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // No electrical power (the alternator failed and the battery is flat): the screen goes dark.
    if (systems && !systems.powered) {
      ctx.fillStyle = '#050607'; ctx.fillRect(0, 0, W, H);
      text('NO POWER', W / 2, H / 2 - 8, { size: 20, color: 'rgba(244,244,238,.28)', weight: 600 });
      text('alternator failed · battery flat', W / 2, H / 2 + 16, { size: 13, color: 'rgba(244,244,238,.22)' });
      return;
    }
    const director = a.engaged ? a.director : null;
    // Annunciator.
    const modes = a.engaged
      ? [['AP', GREEN], [a.lateral === 'LOC' ? 'LOC' : a.lateral, GREEN], [a.vertical === 'GS' ? 'G/S' : a.vertical === 'VS' ? 'V/S' : 'ALT', GREEN], ...(a.glideslopeArmed ? [['G/S', WHITE]] : []), ...(a.autothrottle ? [['SPD', GREEN]] : [])]
      : [['AP OFF', 'rgba(244,244,238,.55)'], ...(a.autothrottle ? [['SPD', GREEN]] : [])];
    if (systems?.engineFailed) modes.push([systems.restart ? 'RESTART' : 'ENG FAIL', '#ff5a4f']);
    else if (systems?.partialFailure) modes.push([systems.restart ? 'RESTART' : `ENG ${systems.dead.map((d, i) => d ? i + 1 : 0).filter(Boolean).join('+')} FAIL`, '#ff5a4f']);
    else if (systems?.failures?.flaps) modes.push(['FLAPS', AMBER]);
    if (systems?.failures?.electrical) { const t = Math.ceil(systems.battery); modes.push([`BATT ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, AMBER]); }
    if (systems?.lowFuel && !systems.engineFailed) modes.push(['LOW FUEL', AMBER]);
    const slot = (W - 20) / Math.max(4, modes.length);
    modes.forEach(([m, c], i) => text(m, 10 + slot * (i + 0.5), 14, { size: 15, color: c, weight: 600 }));
    // Attitude, tapes, vertical speed.
    // A failed gyro shows its drifted attitude; once the cross-check catches it, a red ATT flag covers the display.
    const shown = systems ? { ...s, ...systems.indicatedAttitude(s) } : s;
    attitude(shown, W / 2, 140, 230, 200, systems?.failures?.attitude ? null : director);
    if (systems?.attitudeFlagged) {
      ctx.fillStyle = 'rgba(11,13,16,.8)'; ctx.strokeStyle = RED; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(W / 2 - 30, 52, 60, 26, 4); ctx.fill(); ctx.stroke();
      text('ATT', W / 2, 65, { size: 20, color: RED, weight: 600 });
    }
    // Fuel: the quantity under the speed tape, amber when low.
    if (systems) text(`FUEL ${Math.round(systems.fuel * 100)}%`, 12, 239, { size: 12, align: 'left', color: systems.lowFuel ? AMBER : 'rgba(244,244,238,.75)', weight: 600 });
    // The type's own speeds (src/stall.js, src/performance.js): red below the stall at this flap setting, amber to 1.2×,
    // and a green Vy at the best-climb speed.
    // Speed trend: where the airspeed will be in 10 s at its present rate of change (smoothed), as a green arrow.
    // Sim time, not wall time: the trend is the aircraft's, whatever the frame rate.
    const now = s.flightTime ?? 0, speedKt = (s.airspeed ?? s.speed) / KNOT;
    if (now < lastTime) trend = 0;
    if (lastSpeed !== null && now > lastTime) trend += ((speedKt - lastSpeed) / (now - lastTime) * 10 - trend) * Math.min(1, (now - lastTime) / 1.5);
    lastSpeed = speedKt; lastTime = now;
    const stallKt = stallSpeed(f.type, s.flaps, s) / KNOT, climbKt = bestClimb(f.type).speed / KNOT;
    tape(14, 50, 62, 180, (s.airspeed ?? s.speed) / KNOT, 10, 26, 'KT', { bug: a.autothrottle ? a.targets.speed / KNOT : null, align: 'left',
      bands: [{ from: 0, to: stallKt, color: '#e0362c' }, { from: stallKt, to: stallKt * 1.2, color: AMBER }],
      marks: s.flaps || f.type.noEngine ? [] : [{ value: climbKt, label: 'Vy', color: GREEN }] });
    if (Math.abs(trend) > 2 && !s.grounded) {
      const tip = 140 - Math.max(-88, Math.min(88, trend * 2.6)), x = 14 + 62 + 4;
      ctx.strokeStyle = GREEN; ctx.fillStyle = GREEN; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x, trend > 0 ? 125 : 155); ctx.lineTo(x, tip); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, tip); ctx.lineTo(x - 5, tip + (trend > 0 ? 8 : -8)); ctx.lineTo(x + 5, tip + (trend > 0 ? 8 : -8)); ctx.closePath(); ctx.fill();
    }
    tape(W - 92, 50, 70, 180, s.position.y / FEET, 100, 26, 'FT', { bug: a.engaged ? a.targets.altitude / FEET : null, align: 'right', format: v => String(Math.round(v / 10) * 10) });
    // Vertical speed: a needle on a ±2,000 ft/min scale beside the altitude tape.
    const vx = W - 14, vy = 140, vs = Math.max(-2000, Math.min(2000, s.verticalSpeed / FPM));
    ctx.strokeStyle = 'rgba(244,244,238,.5)'; ctx.lineWidth = 1;
    for (const t of [-2000, -1000, -500, 0, 500, 1000, 2000]) { const ty = vy - Math.sign(t) * Math.sqrt(Math.abs(t) / 2000) * 80; ctx.beginPath(); ctx.moveTo(vx - 4, ty); ctx.lineTo(vx + 2, ty); ctx.stroke(); }
    ctx.strokeStyle = WHITE; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(vx - 8, vy); ctx.lineTo(vx, vy - Math.sign(vs) * Math.sqrt(Math.abs(vs) / 2000) * 80); ctx.stroke();
    // Heading strip with the heading bug.
    const hy = 262, heading = (s.heading / DEG + 360) % 360;
    ctx.fillStyle = TAPE; ctx.beginPath(); ctx.roundRect(W / 2 - 150, hy - 16, 300, 34, 6); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - 150, hy - 16, 300, 34); ctx.clip();
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.2;
    for (let d = Math.floor(heading / 5) * 5 - 35; d <= heading + 35; d += 5) {
      const x = W / 2 + (d - heading) * 4.3, label = ((d % 360) + 360) % 360;
      ctx.beginPath(); ctx.moveTo(x, hy - 16); ctx.lineTo(x, hy - 16 + (label % 10 === 0 ? 9 : 5)); ctx.stroke();
      if (label % 10 === 0) text(label === 0 ? 'N' : label === 90 ? 'E' : label === 180 ? 'S' : label === 270 ? 'W' : String(label / 10), x, hy + 5, { size: 13 });
    }
    if (a.engaged) {
      const target = (a.steering(s) / DEG + 360) % 360;
      let d = target - heading; d = ((d + 540) % 360) - 180;
      const x = Math.max(W / 2 - 146, Math.min(W / 2 + 146, W / 2 + d * 4.3));
      ctx.fillStyle = MAGENTA; ctx.fillRect(x - 6, hy - 16, 12, 6);
    }
    ctx.restore();
    ctx.fillStyle = '#0b0d10'; ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(W / 2 - 22, hy - 30, 44, 18, 4); ctx.fill(); ctx.stroke();
    text(String(Math.round(heading) % 360).padStart(3, '0'), W / 2, hy - 20, { size: 15 });
    // ILS diamonds on the attitude's right and bottom edges when the selected runway is ahead.
    const rw = runway();
    const g = rw ? approachGeometry(s.position, rw, f.type.groundClearance ?? 2.8) : null;
    if (g && g.along < 0 && g.distance < 20000 && Math.abs(g.localizer) < 0.6 && !s.grounded) {
      const loc = Math.max(-1, Math.min(1, g.localizer / LOC_FULL_SCALE)), gs = Math.max(-1, Math.min(1, g.glideslope / GS_FULL_SCALE));
      ctx.strokeStyle = 'rgba(244,244,238,.8)'; ctx.lineWidth = 1.3;
      for (const k of [-2, -1, 1, 2]) {
        ctx.beginPath(); ctx.arc(W / 2 + k * 22, 232, 3, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2 + 126, 140 + k * 20, 3, 0, Math.PI * 2); ctx.stroke();
      }
      const diamond = (x, y) => { ctx.fillStyle = MAGENTA; ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill(); };
      diamond(W / 2 - loc * 44, 232);
      diamond(W / 2 + 126, 140 + gs * 40);
      text(rw.name || 'ILS', W / 2 - 104, 232, { size: 12, color: a.lateral === 'LOC' && a.engaged ? GREEN : CYAN });
    }
    // STALL (src/stall-behaviour.js): the warning ahead of the stall, named for the aircraft's device, flashing red.
    if (stall?.warning && !s.grounded) {
      const flash = Math.floor(performance.now() / 300) % 2 === 0, device = stallCharacter(f.type).device;
      ctx.fillStyle = flash ? 'rgba(170,20,20,.92)' : 'rgba(11,13,16,.85)'; ctx.strokeStyle = RED; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(W / 2 - 62, 58, 124, 40, 6); ctx.fill(); ctx.stroke();
      text('STALL', W / 2, 73, { size: 22, color: flash ? WHITE : RED, weight: 700 });
      text(device === 'shaker' ? 'STICK SHAKER' : 'STALL HORN', W / 2, 90, { size: 11, color: flash ? WHITE : RED, weight: 600 });
    }
    // WINDSHEAR (src/atmosphere.js): a red warning across the attitude display, and the recovery's pitch target: full
    // power and 15° nose up, held until the shear is flown out of.
    if (atmosphere?.windshear) {
      const flash = Math.floor(performance.now() / 400) % 2 === 0;
      ctx.fillStyle = flash ? 'rgba(170,20,20,.92)' : 'rgba(11,13,16,.85)'; ctx.strokeStyle = RED; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(W / 2 - 80, 176, 160, 32, 6); ctx.fill(); ctx.stroke();
      text('WINDSHEAR', W / 2, 193, { size: 25, color: flash ? WHITE : RED, weight: 700 });
      const shownPitch = systems ? systems.indicatedAttitude(s).pitch : s.pitch;
      const ty = 140 - (15 * DEG - shownPitch) / DEG * PX_PER_DEG;
      if (ty > 46 && ty < 172) {
        ctx.strokeStyle = MAGENTA; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(W / 2 - 58, ty); ctx.lineTo(W / 2 - 22, ty); ctx.lineTo(W / 2 - 14, ty + 8); ctx.moveTo(W / 2 + 58, ty); ctx.lineTo(W / 2 + 22, ty); ctx.lineTo(W / 2 + 14, ty + 8); ctx.stroke();
      }
      text('TOGA · PITCH 15°', W / 2, 222, { size: 14, color: MAGENTA, weight: 600 });
    }
    // MINIMUMS: below decision height on the approach, a big amber callout across the attitude display.
    if (!atmosphere?.windshear && g && g.along < 0 && g.height < APR_MINIMUMS && g.height > 3 && !s.grounded && Math.abs(g.localizer) < 0.3) {
      ctx.fillStyle = 'rgba(11,13,16,.75)'; ctx.beginPath(); ctx.roundRect(W / 2 - 74, 66, 148, 30, 6); ctx.fill();
      text('MINIMUMS', W / 2, 81, { size: 24, color: AMBER, weight: 600 });
    }
  }

  function update() {
    const f = flight(), available = autopilotAvailable(f.type);
    // Opens by itself when the autopilot engages (unless the pilot closed it), and follows the pilot's I key otherwise.
    if (autopilot.engaged && !wasEngaged && userChoice !== false) userChoice = true;
    // A windshear warning opens it too: the recovery is flown on its pitch cue.
    if (atmosphere?.windshear && !wasShear && userChoice !== false) userChoice = true;
    wasShear = !!atmosphere?.windshear;
    wasEngaged = autopilot.engaged;
    root.hidden = !available || !userChoice;
    document.body.classList.toggle('pfd-open', !root.hidden);
    if (!root.hidden) { draw(); for (const extra of extras) extra.draw(); }
    // Buffet (and a stick shaker) shake the panel.
    const shake = stall && !root.hidden ? stall.buffet * 2.5 + (stall.warning && stallCharacter(flight().type).device === 'shaker' ? 1.2 : 0) : 0;
    root.style.translate = shake ? `${((Math.random() - 0.5) * shake).toFixed(1)}px ${((Math.random() - 0.5) * shake).toFixed(1)}px` : '';
  }

  return { element: root, update, toggle: () => { userChoice = !userChoice; update(); return userChoice; }, get open() { return !root.hidden; } };
}
