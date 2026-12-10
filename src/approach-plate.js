// Approach plates: for every ILS in navaids.js, the chart a pilot flies it from,
// worked out from the world itself and drawn like a paper approach chart. A header
// with the frequencies, the final approach course, the minimums and the minimum
// sector altitude; a plan view, north up, with the terrain, the localizer course,
// the initial and final approach fixes, the radio aids nearby and the highest
// spot heights; a profile of the 3° path over the real ground beneath it; and the
// descent rate for each groundspeed. plateData is pure arithmetic; drawPlate draws.
import { groundHeight } from './terrain.js';
import { airportById } from './airports.js';
import { VORS, NDBS, ILS, NM, bearing, courseText } from './navaids.js';
import { WATER_LEVEL } from './regions.js';

const FT = .3048, TAN = Math.tan(ILS.glideslope * Math.PI / 180);
const up100 = feet => Math.ceil(feet / 100) * 100;
/** A procedure's numbers: where its fixes are and how high, how far it looks for terrain. */
export const PLATE = Object.freeze({ fafAgl: 1500, iaf: 10, gradient: 400, corridor: .3, msa: 10, dh: 200, clearance: 1000, plan: 13, profile: 11.5, groundspeeds: Object.freeze([70, 90, 100, 120, 140, 160]) });

/**
 * Everything an approach plate shows for `ils` (an ILS_APPROACHES entry), in feet
 * and nautical miles: { airport, ils, elevation, faf { distance, altitude }, iaf
 * { distance, altitude }, da, msa, missed { altitude, toward }, steps (DME and
 * altitude on the glide path), profile ([NM, ground feet]), spots, aids, descent }.
 */
export function plateData(ils, ground = groundHeight) {
  const airport = airportById(ils.airport), elevation = Math.round(ils.elevation / FT);
  const s = Math.sin(ils.course), c = Math.cos(ils.course), T = ils.threshold;
  // A point `nm` before the threshold on the extended centreline, `off` metres to the right of it.
  const before = (nm, off = 0) => ({ x: T.x - s * nm * NM + c * off, z: T.z + c * nm * NM + s * off });
  const highestAlong = (from, to, width) => {
    let high = -Infinity;
    for (let d = from; d <= to; d += .05) for (let k = -2; k <= 2; k++) { const p = before(d, k / 2 * width); high = Math.max(high, ground(p.x, p.z)); }
    return high / FT;
  };
  // The final approach fix where the glide path is PLATE.fafAgl over the threshold, rounded up to the hundred feet.
  const fafAltitude = up100(elevation + PLATE.fafAgl), fafDistance = (fafAltitude - elevation) * FT / TAN / NM;
  // The intermediate segment comes down to it from the IAF, a thousand feet over the ground within PLATE.corridor NM across its track.
  // The IAF is as far out as PLATE.iaf NM, but in closer where the ground under a longer segment would
  // ask a descent to the FAF steeper than PLATE.gradient feet a mile.
  let iafDistance = Math.ceil(fafDistance) + 1, iafAltitude = Math.max(fafAltitude, up100(highestAlong(fafDistance, iafDistance, PLATE.corridor * NM) + PLATE.clearance));
  for (let d = PLATE.iaf; d > fafDistance + 1; d -= .5) {
    const altitude = Math.max(fafAltitude, up100(highestAlong(fafDistance, d, PLATE.corridor * NM) + PLATE.clearance));
    if ((altitude - fafAltitude) / (d - fafDistance) <= PLATE.gradient) { iafDistance = d; iafAltitude = altitude; break; }
  }
  // Minimum sector altitude: a thousand feet over everything within 10 NM of the threshold.
  let msaHigh = -Infinity;
  for (let dx = -PLATE.msa; dx <= PLATE.msa; dx += .4) for (let dz = -PLATE.msa; dz <= PLATE.msa; dz += .4) {
    if (Math.hypot(dx, dz) > PLATE.msa) continue;
    msaHigh = Math.max(msaHigh, ground(T.x + dx * NM, T.z + dz * NM));
  }
  const msa = up100(msaHigh / FT + PLATE.clearance);
  const steps = [1, 2, 3, 4, 5].filter(d => d < fafDistance + .05).map(d => ({ distance: d, altitude: Math.round((elevation + d * NM * TAN / FT) / 10) * 10 }));
  const profile = [];
  for (let d = 0; d <= PLATE.profile; d += .1) { const p = before(d); profile.push([d, Math.max(ground(p.x, p.z), WATER_LEVEL) / FT]); }
  // The plan view: a square PLATE.plan NM across, centred halfway out to the IAF.
  const centre = before(PLATE.iaf / 2 + .5), half = PLATE.plan / 2 * NM, inPlan = (x, z) => Math.abs(x - centre.x) < half && Math.abs(z - centre.z) < half;
  const aids = [...VORS, ...NDBS].filter(a => inPlan(a.x, a.z));
  // Spot heights: the highest points of the plan, at least 2.5 NM apart.
  const cells = [];
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
    const x = centre.x + i / 12 * half * .94, z = centre.z + j / 12 * half * .94;
    let best = { x, z, h: ground(x, z) };
    for (const [a, b] of [[.3, 0], [-.3, 0], [0, .3], [0, -.3]]) { const h = ground(x + a * NM, z + b * NM); if (h > best.h) best = { x: x + a * NM, z: z + b * NM, h }; }
    cells.push(best);
  }
  const spots = [];
  for (const p of cells.sort((a, b) => b.h - a.h)) {
    if (spots.length >= 7) break;
    if (p.h < ils.elevation + 150 || spots.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 2.5 * NM)) continue;
    spots.push({ x: p.x, z: p.z, feet: Math.round(p.h / FT) });
  }
  // Missed approach: climb straight ahead, then to the nearest VOR to hold.
  const far = { x: T.x + s * ils.length, z: T.z - c * ils.length }, nearest = [...VORS].sort((a, b) => Math.hypot(a.x - far.x, a.z - far.z) - Math.hypot(b.x - far.x, b.z - far.z))[0];
  const towards = bearing(far.x, far.z, nearest.x, nearest.z), off = Math.atan2(Math.sin(towards - ils.course), Math.cos(towards - ils.course));
  const missed = { altitude: Math.max(up100(elevation + 2000), Math.min(msa, up100(elevation + 4000))), toward: nearest, course: towards,
    turn: Math.abs(off) < 20 * Math.PI / 180 ? null : off > 0 ? 'right' : 'left' };
  return {
    airport, ils, elevation, steps, profile, spots, aids, missed, msa, centre, half,
    faf: { distance: fafDistance, altitude: fafAltitude, ...before(fafDistance) },
    iaf: { distance: iafDistance, altitude: iafAltitude, ...before(iafDistance) },
    da: elevation + PLATE.dh,
    descent: PLATE.groundspeeds.map(kt => ({ kt, fpm: Math.round(kt * NM / 60 * TAN / FT / 10) * 10 })),
  };
}

// ---- Drawing ---------------------------------------------------------------------------------------------------

const PAPER = '#f6f3ea', INK = '#1d2024', FAINT = 'rgba(29, 32, 36, .55)', WATER = '#bfd8e6', MAGENTA = '#a4307c', BLUE = '#1f5f9e';
// Terrain tints by height over the field, as plates shade the ground that matters.
const TINTS = [[1000, '#f6f3ea'], [2000, '#ece2c8'], [3500, '#e0cfa6'], [5500, '#d2b985'], [Infinity, '#c0a06c']];
const comma = n => Math.round(n).toLocaleString('en');

/** The plate's size in CSS pixels: drawPlate fills a canvas this big (times the device pixel ratio). */
export const PLATE_SIZE = Object.freeze({ width: 720, height: 900 });

/** Draws `data` (plateData) into a 2D context of PLATE_SIZE. `ground` samples the terrain for the plan's shading. */
export function drawPlate(ctx, data, ground = groundHeight) {
  const { width: W, height: H } = PLATE_SIZE, { airport, ils, elevation } = data, font = (weight, size, family = 'DM Sans') => `${weight} ${size}px '${family}', sans-serif`;
  ctx.save();
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 1; ctx.textBaseline = 'alphabetic';
  const text = (t, x, y, f, align = 'left', color = INK) => { ctx.font = f; ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(t, x, y); };
  const box = (x, y, w, h) => { ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w, h); };

  // ---- Header: the field, the procedure, and a row of boxes with what the pilot sets and checks.
  text(airport.name.toUpperCase(), 20, 34, font(700, 22, 'Barlow Condensed'));
  text(`${airport.ident} · ELEV ${comma(elevation)}'`, 20, 54, font(500, 13));
  text(`ILS RWY ${ils.runway}`, W - 20, 34, font(700, 24, 'Barlow Condensed'), 'right');
  text(`${courseText(ils.course)}° · GS ${ILS.glideslope.toFixed(2)}°`, W - 20, 54, font(500, 13), 'right');
  const cells = [
    ['LOC', `${ils.ident}  ${ils.freq.toFixed(2)}`], ['FINAL APCH CRS', `${courseText(ils.course)}°`],
    ['GS INTCP · FAF', `${comma(data.faf.altitude)}'`], ['DA(H)', `${comma(data.da)}' (${'200'}')`], ['MSA 10 NM', `${comma(data.msa)}'`],
  ];
  const cw = (W - 40) / cells.length;
  cells.forEach(([label, value], i) => {
    const x = 20 + i * cw; box(x, 66, cw, 46);
    text(label, x + 8, 82, font(600, 10), 'left', FAINT);
    text(value, x + 8, 104, font(700, 17, 'Barlow Condensed'), 'left', i === 0 ? MAGENTA : INK);
  });
  const m = data.missed;
  text(`MISSED APCH: Climb straight ahead to ${comma(m.altitude)}', then ${m.turn ? `turn ${m.turn.toUpperCase()} ` : ''}direct ${m.toward.name.toUpperCase()} VOR (${m.toward.ident}), ${courseText(m.course)}°, and hold.`, 20, 132, font(500, 11.5));

  // ---- Plan view: north up, PLATE.plan NM across.
  const PX = 20, PY = 144, PS = W - 40, PH = 470, mpp = data.half * 2 / Math.min(PS, PH);
  const project = (x, z) => [PX + PS / 2 + (x - data.centre.x) / mpp, PY + PH / 2 + (z - data.centre.z) / mpp];
  ctx.save(); ctx.beginPath(); ctx.rect(PX, PY, PS, PH); ctx.clip();
  // Terrain tints and water, sampled every 4 px.
  const cell = 4;
  for (let y = PY; y < PY + PH; y += cell) for (let x = PX; x < PX + PS; x += cell) {
    const wx = data.centre.x + (x + cell / 2 - PX - PS / 2) * mpp, wz = data.centre.z + (y + cell / 2 - PY - PH / 2) * mpp, h = ground(wx, wz);
    ctx.fillStyle = h < WATER_LEVEL ? WATER : TINTS.find(([over]) => h / FT - elevation < over)[1];
    ctx.fillRect(x, y, cell, cell);
  }
  // Spot heights: a dot and the figure.
  for (const s of data.spots) { const [x, y] = project(s.x, s.z); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); text(comma(s.feet), x + 5, y + 4, font(600, 11)); }
  // The runway, the localizer course out to the IAF and its feather.
  const th = project(ils.threshold.x, ils.threshold.z), far = project(ils.threshold.x + Math.sin(ils.course) * ils.length, ils.threshold.z - Math.cos(ils.course) * ils.length);
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(...th); ctx.lineTo(...far); ctx.stroke();
  const iaf = project(data.iaf.x, data.iaf.z), faf = project(data.faf.x, data.faf.z);
  ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(...iaf); ctx.lineTo(...th); ctx.stroke();
  const ux = (th[0] - iaf[0]) / Math.hypot(th[0] - iaf[0], th[1] - iaf[1]), uy = (th[1] - iaf[1]) / Math.hypot(th[0] - iaf[0], th[1] - iaf[1]);
  const fe = [th[0] - ux * ILS.feather / mpp, th[1] - uy * ILS.feather / mpp], fw = 9;
  ctx.beginPath(); ctx.moveTo(...th); ctx.lineTo(fe[0] - uy * fw, fe[1] + ux * fw); ctx.lineTo(fe[0] - ux * 8, fe[1] - uy * 8); ctx.lineTo(fe[0] + uy * fw, fe[1] - ux * fw); ctx.closePath();
  ctx.lineWidth = 1; ctx.stroke(); ctx.beginPath(); ctx.moveTo(...th); ctx.lineTo(fe[0] - uy * fw, fe[1] + ux * fw); ctx.lineTo(fe[0] - ux * 8, fe[1] - uy * 8); ctx.closePath(); ctx.fillStyle = 'rgba(29, 32, 36, .35)'; ctx.fill();
  // The course, written along the inbound track with an arrow toward the runway.
  ctx.save(); const mid = [(iaf[0] + faf[0]) / 2, (iaf[1] + faf[1]) / 2]; ctx.translate(...mid); let a = Math.atan2(uy, ux); const flip = Math.abs(a) > Math.PI / 2; ctx.rotate(flip ? a + Math.PI : a);
  text(`${courseText(ils.course)}°`, 0, -8, font(700, 15, 'Barlow Condensed'), 'center'); ctx.restore();
  ctx.beginPath(); ctx.moveTo(mid[0] + ux * 20, mid[1] + uy * 20); ctx.lineTo(mid[0] + ux * 8 - uy * 6, mid[1] + uy * 8 + ux * 6); ctx.lineTo(mid[0] + ux * 8 + uy * 6, mid[1] + uy * 8 - ux * 6); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
  // Missed approach: a dashed arrow straight on past the far end.
  const ma = [far[0] + ux * 2.5 * NM / mpp, far[1] + uy * 2.5 * NM / mpp];
  ctx.setLineDash([6, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(...far); ctx.lineTo(...ma); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(ma[0] + ux * 8, ma[1] + uy * 8); ctx.lineTo(ma[0] - uy * 5, ma[1] + ux * 5); ctx.lineTo(ma[0] + uy * 5, ma[1] - ux * 5); ctx.closePath(); ctx.fill();
  // The fixes: FAF a Maltese cross, IAF a triangle, each with its DME and altitude.
  const label = (lines, x, y) => lines.forEach((l, i) => text(l, x, y + i * 14, font(i ? 500 : 700, i ? 11 : 12)));
  ctx.save(); ctx.translate(...faf); ctx.beginPath();
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.moveTo(0, 0); ctx.lineTo(-4, -9); ctx.lineTo(4, -9); ctx.closePath(); }
  ctx.fillStyle = INK; ctx.fill(); ctx.restore();
  label(['FAF', `D${data.faf.distance.toFixed(1)} ${ils.ident}`, `${comma(data.faf.altitude)}'`], faf[0] + 12, faf[1] - 6);
  ctx.beginPath(); ctx.moveTo(iaf[0], iaf[1] - 8); ctx.lineTo(iaf[0] + 7, iaf[1] + 5); ctx.lineTo(iaf[0] - 7, iaf[1] + 5); ctx.closePath(); ctx.lineWidth = 1.6; ctx.stroke();
  label(['IAF', `D${data.iaf.distance.toFixed(1)} ${ils.ident}`, `${comma(data.iaf.altitude)}'`], iaf[0] + 12, iaf[1] - 6);
  // The radio aids nearby, in their chart colours.
  for (const aid of data.aids) {
    const [x, y] = project(aid.x, aid.z);
    if (aid.kind === 'vor') {
      ctx.strokeStyle = BLUE; ctx.lineWidth = 1.5; ctx.strokeRect(x - 6, y - 6, 12, 12); ctx.beginPath();
      for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; i ? ctx.lineTo(x + Math.cos(t) * 4.5, y + Math.sin(t) * 4.5) : ctx.moveTo(x + 4.5, y); }
      ctx.closePath(); ctx.stroke();
      text(`${aid.name.toUpperCase()} ${aid.freq.toFixed(1)} ${aid.ident}`, x + 10, y - 8, font(700, 11), 'left', BLUE);
    } else {
      ctx.fillStyle = MAGENTA;
      for (const [r, n] of [[0, 1], [4, 8], [7, 12]]) for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; ctx.beginPath(); ctx.arc(x + Math.cos(t) * r, y + Math.sin(t) * r, r ? .9 : 2, 0, Math.PI * 2); ctx.fill(); }
      text(`${aid.ident} ${aid.freq}`, x + 10, y - 6, font(700, 11), 'left', MAGENTA);
    }
  }
  ctx.restore();
  box(PX, PY, PS, PH);
  // North arrow and scale bar.
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(PX + 22, PY + 14); ctx.lineTo(PX + 28, PY + 30); ctx.lineTo(PX + 22, PY + 26); ctx.lineTo(PX + 16, PY + 30); ctx.closePath(); ctx.fill();
  text('N', PX + 22, PY + 44, font(700, 12), 'center');
  const bar = 2 * NM / mpp; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PX + PS - 20 - bar, PY + PH - 16); ctx.lineTo(PX + PS - 20, PY + PH - 16); ctx.stroke();
  text('2 NM', PX + PS - 20 - bar / 2, PY + PH - 22, font(600, 11), 'center');

  // ---- Profile: the threshold on the right, distance out to the left; heights in feet.
  const QX = 20, QY = PY + PH + 14, QW = W - 40, QH = 190, maxNm = PLATE.profile, top = up100(Math.max(data.iaf.altitude, ...data.profile.map(p => p[1])) * 1.1 + 300), bottom = Math.max(0, Math.floor((Math.min(...data.profile.map(p => p[1])) - 400) / 500) * 500);
  const qx = nm => QX + QW - 30 - nm / maxNm * (QW - 50), qy = ft => QY + QH - 24 - (ft - bottom) / (top - bottom) * (QH - 44);
  box(QX, QY, QW, QH);
  ctx.save(); ctx.beginPath(); ctx.rect(QX + 1, QY + 1, QW - 1, QH - 1); ctx.clip();
  ctx.beginPath(); ctx.moveTo(qx(maxNm), qy(bottom));
  for (const [nm, ft] of data.profile) ctx.lineTo(qx(nm), qy(ft));
  ctx.lineTo(qx(0), qy(bottom)); ctx.closePath(); ctx.fillStyle = TINTS[2][1]; ctx.fill(); ctx.strokeStyle = FAINT; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  // The level segment from the IAF to the FAF, then down the glide path to the threshold.
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(qx(data.iaf.distance), qy(data.iaf.altitude));
  if (data.iaf.altitude > data.faf.altitude) { const d = (data.iaf.altitude - elevation) * FT / TAN / NM; ctx.lineTo(qx(Math.min(data.iaf.distance, d)), qy(data.iaf.altitude)); }
  else ctx.lineTo(qx(data.faf.distance), qy(data.faf.altitude));
  ctx.lineTo(qx(0), qy(elevation + 50)); ctx.stroke();
  // Missed approach climb, dashed, past the threshold.
  ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(qx(0), qy(data.da)); ctx.lineTo(QX + QW - 6, qy(Math.min(top, data.missed.altitude))); ctx.stroke(); ctx.setLineDash([]);
  // DA: a bar across the path with its figure.
  const daNm = (data.da - elevation) * FT / TAN / NM; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(qx(daNm) - 10, qy(data.da)); ctx.lineTo(qx(daNm) + 10, qy(data.da)); ctx.stroke();
  text(`DA ${comma(data.da)}'`, qx(daNm) - 12, qy(data.da) - 6, font(700, 11), 'right');
  // The fixes on the profile, and DME ticks along the bottom.
  ctx.save(); ctx.translate(qx(data.faf.distance), qy(data.faf.altitude)); ctx.beginPath();
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.moveTo(0, 0); ctx.lineTo(-3.5, -8); ctx.lineTo(3.5, -8); ctx.closePath(); }
  ctx.fillStyle = INK; ctx.fill(); ctx.restore();
  text(`FAF ${comma(data.faf.altitude)}'`, qx(data.faf.distance), qy(data.faf.altitude) - 14, font(700, 12), 'center');
  text(`GS ${ILS.glideslope.toFixed(2)}°`, qx(data.faf.distance / 2) + 6, qy((data.faf.altitude + elevation) / 2) - 10, font(600, 11), 'left');
  text(`IAF ${comma(data.iaf.altitude)}'`, qx(data.iaf.distance), qy(data.iaf.altitude) - 10, font(700, 12), 'center');
  text(`TDZE ${comma(elevation)}'`, qx(0) + 4, qy(elevation) + 16, font(600, 11), 'right');
  ctx.lineWidth = 1; ctx.strokeStyle = INK;
  for (let nm = 0; nm <= maxNm; nm++) { ctx.beginPath(); ctx.moveTo(qx(nm), QY + QH - 24); ctx.lineTo(qx(nm), QY + QH - 18); ctx.stroke(); if (nm) text(String(nm), qx(nm), QY + QH - 6, font(500, 10), 'center', FAINT); }
  text(`NM from THR (${ils.ident} DME)`, QX + 8, QY + 16, font(500, 10), 'left', FAINT);

  // ---- Tables: altitudes on the glide path by DME, and the descent rate for each groundspeed.
  const TY = QY + QH + 10, half = (W - 50) / 2;
  const table = (x, y, w, rows) => {
    const colW = (w - 92) / (rows[0].length - 1);
    rows.forEach((row, r) => { box(x, y + r * 22, w, 22); row.forEach((v, i) => text(String(v), i ? x + 92 + colW * (i - .5) : x + 8, y + r * 22 + 15, font(i ? 600 : 500, 11.5), i ? 'center' : 'left', i ? INK : FAINT)); });
  };
  table(20, TY, half, [['DME', ...data.steps.map(s => s.distance)], ['ALT (ft)', ...data.steps.map(s => comma(s.altitude))]]);
  table(30 + half, TY, half, [['GS (kt)', ...data.descent.map(d => d.kt)], ['ft/min', ...data.descent.map(d => comma(d.fpm))]]);
  text('Aeronaut · fictional procedure for the simulator · not for real-world navigation', W / 2, H - 10, font(500, 10), 'center', FAINT);
  ctx.restore();
}
