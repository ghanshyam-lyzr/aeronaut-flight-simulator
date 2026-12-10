// The share card: a caption laid over a photo (src/photo-mode.js), the same drawing for the live preview and the
// saved PNG. "Postcard" is a band along the bottom with the aircraft, where it is, the date, altitude, speed and
// heading, and a sketch of the flight's route; "Stamp" is a small signature in the corner. Takes a 2D context and plain
// data; no DOM of its own. Positions in metres (+x east, +z south), headings in radians clockwise from north.
import { measure, unitLabel } from './units.js';

export const CARD_STYLES = Object.freeze([
  Object.freeze({ id: 'none', label: 'None' }), Object.freeze({ id: 'postcard', label: 'Postcard' }), Object.freeze({ id: 'stamp', label: 'Stamp' }),
]);

/** Where the photo was taken, in words: over a named place within 1.5 km, near one within 6 km, else the region. */
export function placeLine(places, region, x, z) {
  let best = null, d2 = Infinity;
  for (const p of places) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < d2) { d2 = d; best = p; } }
  const d = Math.sqrt(d2), where = region ? ` · ${region}` : '';
  if (best && d < 1500) return `Over ${best.name}${where}`;
  if (best && d < 6000) return `Near ${best.name}${where}`;
  return region ? `Over the ${region}` : 'Over open country';
}

/** "9 December 2026". */
export const cardDate = date => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** The card's three readings in the pilot's units: [{ label, value, unit }]. */
export function cardStats({ altitude, speed, heading }, units = 'aviation') {
  const hdg = String(Math.round(((heading * 180 / Math.PI) % 360 + 360) % 360) || 360).padStart(3, '0');
  return [{ label: 'Altitude', value: measure('altitude', altitude, units).toLocaleString('en'), unit: unitLabel('altitude', units) },
    { label: 'Speed', value: measure('speed', speed, units).toLocaleString('en'), unit: unitLabel('speed', units) },
    { label: 'Heading', value: hdg, unit: '°' }];
}

/**
 * A route (points { x, z }) fitted north-up into `box` { x, y, w, h } with `pad` pixels to spare, keeping its shape:
 * screen points [[px, py]]. A route shorter than `min` metres is drawn at that scale, so a hover is a dot, not a scribble.
 */
export function fitRoute(points, box, pad = 8, min = 2000) {
  if (!points.length) return [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const span = Math.max(x1 - x0, z1 - z0, min), k = Math.min(box.w - pad * 2, box.h - pad * 2) / span, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return points.map(p => [box.x + box.w / 2 + (p.x - cx) * k, box.y + box.h / 2 + (p.z - cz) * k]);
}

/**
 * Where everything goes on a w × h photo: the unit `s` (1 at 720 px tall), the band, the text block, the stats and the
 * route box. Wide photos keep the stats beside the text; narrow ones stack them above it.
 */
export function cardLayout(w, h) {
  const s = Math.max(.5, Math.min(w, h * 1.6) / 1152), pad = Math.round(36 * s), wide = w / h >= 1.3;
  const route = Math.round(Math.min(h * .2, 132 * s)), band = Math.round(wide ? Math.max(route + pad * 2, 190 * s) : 300 * s);
  const routeBox = { x: w - pad - route, y: h - pad - route, w: route, h: route };
  const text = { x: pad, bottom: h - pad, width: wide ? w - pad * 3 - route - 360 * s : w - pad * 3 - route };
  const stats = wide ? { x: routeBox.x - pad * .8, y: h - pad - 8 * s, align: 'right' } : { x: pad, y: h - pad - 118 * s, align: 'left' };
  return { s, pad, wide, band, routeBox, text, stats };
}

const brandmark = (c, x, y, size) => {
  // The Aeronaut mark (index.html's 40-unit path), scaled to `size` px tall.
  const k = size / 22; c.save(); c.translate(x, y); c.scale(k, k); c.translate(-6, -7);
  c.beginPath(); c.moveTo(6, 29); c.lineTo(19, 7); c.lineTo(23, 7); c.lineTo(12, 29); c.closePath();
  c.moveTo(19, 29); c.lineTo(28, 14); c.lineTo(36, 29); c.closePath(); c.fill(); c.restore();
};

/**
 * Draw the card in `style` over a w × h photo on context `c`. `info`: { aircraft, type, place, date (Date), weather,
 * altitude (m), speed (m/s), heading, units, route [{ x, z }], here { x, z } }.
 */
export function drawShareCard(c, w, h, info, style = 'postcard') {
  if (style === 'none' || !info) return;
  const L = cardLayout(w, h), s = L.s, ivory = '#f5f5ef', signal = '#c9f461';
  c.save(); c.textBaseline = 'alphabetic';
  if (style === 'stamp') {
    const label = `AERONAUT  ·  ${info.aircraft}  ·  ${info.place.split(' · ')[0]}`;
    c.font = `600 ${Math.round(14 * s)}px 'DM Sans', sans-serif`;
    const tw = c.measureText(label).width, ph = Math.round(36 * s), pw = tw + 58 * s, x = w - L.pad - pw, y = h - L.pad - ph;
    c.fillStyle = 'rgba(8, 12, 16, .55)'; roundRect(c, x, y, pw, ph, ph / 2); c.fill();
    c.fillStyle = signal; brandmark(c, x + 14 * s, y + ph / 2 - 8 * s, 16 * s);
    c.fillStyle = ivory; c.fillText(label, x + 40 * s, y + ph / 2 + 5 * s);
    c.restore(); return;
  }
  // Postcard: a dark band rising from the bottom edge.
  const g = c.createLinearGradient(0, h - L.band, 0, h); g.addColorStop(0, 'rgba(8, 12, 16, 0)'); g.addColorStop(.45, 'rgba(8, 12, 16, .55)'); g.addColorStop(1, 'rgba(8, 12, 16, .86)');
  c.fillStyle = g; c.fillRect(0, h - L.band, w, L.band);
  const t = L.text;
  c.fillStyle = ivory; c.globalAlpha = .82; c.font = `500 ${Math.round(17 * s)}px 'DM Sans', sans-serif`;
  c.fillText(`${info.place}${info.weather ? `  ·  ${info.weather}` : ''}`, t.x, t.bottom, t.width);
  c.globalAlpha = 1; c.font = `500 ${Math.round(46 * s)}px 'DM Sans', sans-serif`;
  c.fillText(info.aircraft, t.x, t.bottom - 30 * s, t.width);
  c.fillStyle = signal; brandmark(c, t.x, t.bottom - 104 * s, 15 * s);
  c.font = `600 ${Math.round(12.5 * s)}px 'DM Sans', sans-serif`;
  const kicker = `AERONAUT   ·   ${cardDate(info.date).toUpperCase()}${info.type ? `   ·   ${info.type.toUpperCase()}` : ''}`;
  if ('letterSpacing' in c) c.letterSpacing = `${(1.6 * s).toFixed(1)}px`;
  c.fillText(kicker, t.x + 24 * s, t.bottom - 91 * s, t.width - 24 * s);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  // Readings: label above a big number, columns from the stats anchor.
  const stats = cardStats(info, info.units), col = 118 * s;
  stats.forEach((st, i) => {
    const x = L.stats.align === 'right' ? L.stats.x - (stats.length - 1 - i) * col - col : L.stats.x + i * col;
    c.fillStyle = 'rgba(245, 245, 239, .62)'; c.font = `500 ${Math.round(12 * s)}px 'DM Sans', sans-serif`; c.fillText(st.label, x, L.stats.y - 40 * s);
    c.fillStyle = ivory; c.font = `500 ${Math.round(36 * s)}px 'Barlow Condensed', sans-serif`; c.fillText(st.value, x, L.stats.y);
    const vw = c.measureText(st.value).width; c.fillStyle = 'rgba(245, 245, 239, .62)'; c.font = `500 ${Math.round(15 * s)}px 'Barlow Condensed', sans-serif`; c.fillText(st.unit, x + vw + 4 * s, L.stats.y);
  });
  // The route, north up, in a frosted square; the photo's moment as a ringed dot.
  const box = L.routeBox;
  c.fillStyle = 'rgba(245, 245, 239, .1)'; roundRect(c, box.x, box.y, box.w, box.h, 12 * s); c.fill();
  c.strokeStyle = 'rgba(245, 245, 239, .22)'; c.lineWidth = 1; c.stroke();
  const route = info.route?.length ? info.route : [info.here], pts = fitRoute([...route, info.here], box, 14 * s);
  if (pts.length > 2) {
    c.beginPath(); pts.slice(0, -1).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = signal; c.lineWidth = 2.4 * s; c.stroke();
    const [sx, sy] = pts[0]; c.fillStyle = ivory; c.beginPath(); c.arc(sx, sy, 3 * s, 0, Math.PI * 2); c.fill();
  }
  const [hx, hy] = pts.at(-1);
  c.fillStyle = signal; c.beginPath(); c.arc(hx, hy, 4.5 * s, 0, Math.PI * 2); c.fill();
  c.strokeStyle = signal; c.lineWidth = 1.5 * s; c.beginPath(); c.arc(hx, hy, 9 * s, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(245, 245, 239, .7)'; c.font = `600 ${Math.round(10 * s)}px 'DM Sans', sans-serif`; c.textAlign = 'center'; c.fillText('N', box.x + box.w - 12 * s, box.y + 16 * s);
  c.restore();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
