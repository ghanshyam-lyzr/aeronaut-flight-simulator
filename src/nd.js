// Navigation display (ND) in arc mode, under the primary flight display: a compass arc ±45° around the heading with
// range rings, the selected runway drawn to scale with its extended centreline, a course pointer with a deviation bar
// (CDI) on the localizer, the destination's bearing and distance, nearby airfields, groundspeed, true airspeed, wind and
// the autopilot's heading bug. It only reads the flight state, the Autopilot and the airport list.
import { KNOT, approachGeometry, LOC_FULL_SCALE } from './autopilot.js';
import { glideRange } from './systems.js';

const DEG = Math.PI / 180, NM = 1852;
const W = 420, H = 172;
const WHITE = '#f4f4ee', MAGENTA = '#ff6cf0', GREEN = '#b8f15a', CYAN = '#6fe3ff', DIM = 'rgba(244,244,238,.55)';
const RANGES = [5, 10, 20, 40];

/** Signed angle (rad, −π..π) from a to b. */
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const AIR_NAMES = { thermal: 'THERMAL', sink: 'SINK', ridge: 'RIDGE', wave: 'WAVE', rotor: 'ROTOR', shear: 'SHEAR' };

export function createNd({ flight, autopilot, airports = () => [], systems = null, groundAt = () => 0, atmosphere = null }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'nd';
  const ctx = canvas.getContext('2d');
  let dpr = 0;

  function text(str, x, y, { size = 13, color = WHITE, align = 'center', weight = 500 } = {}) {
    ctx.font = `${weight} ${size}px 'Barlow Condensed', sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function draw() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (ratio !== dpr) { dpr = ratio; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // No electrical power: a dark screen.
    if (systems && !systems.powered) { ctx.fillStyle = '#050607'; ctx.fillRect(0, 0, W, H); return; }
    const f = flight(), s = f.state, a = autopilot, cx = W / 2, cy = H - 14, r = 140;
    const heading = s.heading;
    const runway = a.runway, dest = a.destination;
    // Range: the smallest that shows the destination (or the runway) inside the arc, else 10 NM.
    const target = runway ?? dest;
    const targetNm = target ? Math.hypot(target.x - s.position.x, target.z - s.position.z) / NM : 10;
    // Engine out: the glide range (still air) decides the scale, and the ring shows where the aircraft can reach.
    const engineOut = !!systems?.engineFailed;
    const glide = engineOut ? glideRange(f.type, s.position.y - groundAt(s.position.x, s.position.z) - (f.type.groundClearance ?? 2.8)) : 0;
    const range = engineOut ? (RANGES.find(v => v >= glide / NM * 1.15) ?? RANGES.at(-1)) : (RANGES.find(v => v >= targetNm * 1.1) ?? RANGES.at(-1));
    const scale = r / (range * NM);
    // World point → display, heading up: ahead is up the screen.
    const project = (x, z) => {
      const dx = x - s.position.x, dz = z - s.position.z;
      const along = dx * Math.sin(heading) - dz * Math.cos(heading), right = dx * Math.cos(heading) + dz * Math.sin(heading);
      return [cx + right * scale, cy - along * scale];
    };
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    // Range rings and the compass arc.
    ctx.strokeStyle = 'rgba(244,244,238,.18)'; ctx.lineWidth = 1; ctx.setLineDash([3, 5]);
    for (const k of [0.5]) { ctx.beginPath(); ctx.arc(cx, cy, r * k, Math.PI + 0.35, -0.35); ctx.stroke(); }
    ctx.setLineDash([]);
    text(String(range / 2), cx - r * 0.5 * Math.cos(0.5) - 6, cy - r * 0.5 * Math.sin(0.5) - 2, { size: 11, color: DIM });
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2 - 48 * DEG, -Math.PI / 2 + 48 * DEG); ctx.stroke();
    const hdgDeg = heading / DEG;
    for (let d = Math.ceil((hdgDeg - 48) / 5) * 5; d <= hdgDeg + 48; d += 5) {
      const ang = -Math.PI / 2 + (d - hdgDeg) * DEG, major = ((d % 10) + 10) % 10 === 0;
      const r0 = r, r1 = r - (major ? 10 : 5);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); ctx.stroke();
      const label = ((d % 360) + 360) % 360;
      if (label % 30 === 0) text(String(label / 10), cx + Math.cos(ang) * (r - 20), cy + Math.sin(ang) * (r - 20), { size: 13 });
    }
    if (engineOut) {
      ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.setLineDash([8, 5]);
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(glide * scale, r * 1.4), Math.PI, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      text('GLIDE', cx + Math.min(glide * scale, r * 1.4) * 0.7 + 4, cy - Math.min(glide * scale, r * 1.4) * 0.72, { size: 11, color: GREEN, align: 'left', weight: 600 });
    }
    // Thermals (src/atmosphere.js): a green ring the size of each core under the clouds, with its climb in m/s.
    if (atmosphere?.enabled) {
      for (const t of atmosphere.thermalMarks()) {
        const [x, y] = project(t.x, t.z), rad = Math.max(5, t.radius * scale);
        if (Math.hypot(x - cx, y - cy) > r + rad || y > cy + rad) continue;
        ctx.strokeStyle = 'rgba(184,241,90,.75)'; ctx.fillStyle = 'rgba(184,241,90,.12)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        text(`↑${t.strength.toFixed(1)}`, x, y, { size: 11, color: GREEN, weight: 600 });
      }
    }
    // Nearby airfields (cyan; green when they are inside the glide ring) and the destination (magenta).
    for (const ap of airports()) {
      const [x, y] = project(ap.x, ap.z);
      if (Math.hypot(x - cx, y - cy) > r || y > cy) continue;
      const isDest = dest && Math.hypot(ap.x - dest.x, ap.z - dest.z) < 3000;
      const reach = engineOut && Math.hypot(ap.x - s.position.x, ap.z - s.position.z) < glide;
      const color = reach ? GREEN : isDest ? MAGENTA : CYAN;
      ctx.strokeStyle = color; ctx.lineWidth = reach ? 2.4 : 1.6;
      ctx.beginPath(); ctx.arc(x, y, reach ? 6 : 5, 0, Math.PI * 2); ctx.stroke();
      text(ap.ident ?? '', x + 9, y - 1, { size: 12, color, align: 'left', weight: reach ? 600 : 500 });
    }
    // The selected runway to scale, with its extended centreline (the localizer course) 10 NM out.
    if (runway) {
      const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading);
      const len = runway.length ?? 1500;
      const [x0, y0] = project(runway.x, runway.z), [x1, y1] = project(runway.x + fx * len, runway.z + fz * len);
      const [xf, yf] = project(runway.x - fx * 10 * NM, runway.z - fz * 10 * NM);
      ctx.strokeStyle = 'rgba(244,244,238,.45)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(xf, yf); ctx.lineTo(x0, y0); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = WHITE; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      // Course pointer through the aircraft symbol, with the CDI bar displaced by the localizer deviation.
      const g = approachGeometry(s.position, runway, f.type.groundClearance ?? 2.8);
      if (g.along < 0 && Math.abs(g.localizer) < 0.6) {
        const courseAng = turn(heading, runway.heading);
        const ux = Math.sin(courseAng), uy = -Math.cos(courseAng), px = Math.cos(courseAng), py = Math.sin(courseAng);
        const ccx = cx, ccy = cy - 58, dev = Math.max(-1, Math.min(1, g.localizer / LOC_FULL_SCALE)) * -36;
        ctx.strokeStyle = MAGENTA; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ccx - ux * 50, ccy - uy * 50); ctx.lineTo(ccx - ux * 24, ccy - uy * 24); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ccx + ux * 24, ccy + uy * 24); ctx.lineTo(ccx + ux * 50, ccy + uy * 50); ctx.stroke();
        ctx.fillStyle = MAGENTA; ctx.beginPath();
        ctx.moveTo(ccx + ux * 56, ccy + uy * 56); ctx.lineTo(ccx + ux * 46 + px * 6, ccy + uy * 46 + py * 6); ctx.lineTo(ccx + ux * 46 - px * 6, ccy + uy * 46 - py * 6); ctx.closePath(); ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(ccx + px * dev - ux * 20, ccy + py * dev - uy * 20); ctx.lineTo(ccx + px * dev + ux * 20, ccy + py * dev + uy * 20); ctx.stroke();
        ctx.strokeStyle = 'rgba(244,244,238,.7)'; ctx.lineWidth = 1.2;
        for (const k of [-2, -1, 1, 2]) { ctx.beginPath(); ctx.arc(ccx + px * k * 18, ccy + py * k * 18, 2.5, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
    // Autopilot heading (or steering) bug on the arc, and a track line ahead.
    if (a.engaged) {
      const ang = -Math.PI / 2 + turn(heading, a.steering(s));
      if (Math.abs(ang + Math.PI / 2) < 50 * DEG) {
        ctx.fillStyle = MAGENTA;
        ctx.save(); ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.rotate(ang + Math.PI / 2);
        ctx.fillRect(-7, -2, 14, 7); ctx.restore();
      }
    }
    ctx.strokeStyle = WHITE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy - r + 12); ctx.stroke();
    // Aircraft symbol.
    ctx.strokeStyle = '#ffbf3c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 8); ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy); ctx.moveTo(cx - 4, cy + 7); ctx.lineTo(cx + 4, cy + 7); ctx.stroke();
    ctx.restore();
    // Corner data: ground speed / true airspeed, wind, destination bearing and distance.
    const w = s.windVelocity ?? { x: 0, z: 0 };
    const gs = Math.hypot(Math.sin(heading) * s.speed + (w.x ?? 0), -Math.cos(heading) * s.speed + (w.z ?? 0));
    text(`GS ${Math.round(gs / KNOT)}  TAS ${Math.round(s.speed / KNOT)}`, 10, 12, { size: 13, align: 'left' });
    const windSpeed = Math.hypot(w.x ?? 0, w.z ?? 0);
    if (windSpeed > 0.5) {
      const from = (Math.atan2(-(w.x ?? 0), w.z ?? 0) / DEG + 360) % 360;
      text(`${String(Math.round(from)).padStart(3, '0')}° / ${Math.round(windSpeed / KNOT)}`, 10, 28, { size: 12, color: DIM, align: 'left' });
    } else text('WIND CALM', 10, 28, { size: 12, color: DIM, align: 'left' });
    if (target) {
      const brg = (Math.atan2(target.x - s.position.x, -(target.z - s.position.z)) / DEG + 360) % 360;
      text(target.name || '', W - 10, 12, { size: 14, color: MAGENTA, align: 'right', weight: 600 });
      text(`${String(Math.round(brg)).padStart(3, '0')}°  ${targetNm.toFixed(1)} NM`, W - 10, 28, { size: 13, align: 'right' });
    }
    text(`${range} NM`, W - 10, H - 12, { size: 11, color: DIM, align: 'right' });
    if (runway && a.engaged && a.lateral === 'LOC') text('LOC', 10, H - 12, { size: 12, color: GREEN, align: 'left', weight: 600 });
    else if (atmosphere?.enabled && atmosphere.last.kind !== 'still') {
      const air = atmosphere.last;
      text(`${AIR_NAMES[air.kind] ?? ''} ${air.lift >= 0 ? '+' : '−'}${Math.abs(air.lift).toFixed(1)} m/s`, 10, H - 12, { size: 12, color: air.lift >= 0 ? GREEN : '#ff8a5c', align: 'left', weight: 600 });
    }
  }

  return { element: canvas, draw };
}
