// Browser-local history uses the same safe storage boundary as preferences.
import { browserStorage } from './settings.js';
import { FLEET } from './fleet.js';

export const FLIGHTS_KEY = 'aeronaut-flights';
export const MAX_FLIGHTS = 20;
export const OUTCOMES = ['crashed', 'ground', 'air'];
const MAX_LANDINGS = 999;
// A saved flight keeps a small sketch of where it went: whole-metre [x, z] points inside the world, at most this many.
export const ROUTE_POINTS = 48;
const WORLD_HALF = 70400;
const metric = value => Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, value)) : 0;
function dateString(value) {
  // Saved dates are ISO strings. Date.parse alone silently rolls February 30 into March.
  const parts = typeof value === 'string' && /^(\d{4}|[+-]\d{6})-(\d{2})-(\d{2})(?:T|$)/.exec(value);
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  const timestamp = Date.parse(value);
  return day >= 1 && day <= days && Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function normalizeFlight(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || (!Object.hasOwn(value, 'time') && !Object.hasOwn(value, 'distance'))) return null;
  const entry = { date: dateString(value.date), time: metric(value.time), distance: metric(value.distance), maxAltitude: metric(value.maxAltitude) };
  // Older entries predate aircraft ids. Unknown ids must not be attributed to the default jet.
  if (typeof value.aircraft === 'string' && Object.hasOwn(FLEET, value.aircraft)) entry.aircraft = value.aircraft;
  // How the flight ended and its landings arrived later; older entries simply have no outcome.
  if (OUTCOMES.includes(value.outcome)) {
    entry.outcome = value.outcome;
    entry.landings = Number.isFinite(value.landings) ? Math.min(MAX_LANDINGS, Math.max(0, Math.floor(value.landings))) : 0;
  }
  // The gentlest touchdown of the flight (sink, m/s), when it landed at all.
  if (typeof value.bestSink === 'number' && Number.isFinite(value.bestSink) && value.bestSink >= 0 && value.bestSink <= 50) entry.bestSink = value.bestSink;
  const route = normalizeRoute(value.route);
  if (route) entry.route = route;
  return entry;
}

/** Keep the first 20 recoverable flights in their existing newest-first order. */
export function normalizeFlights(value) {
  const flights = [];
  if (!Array.isArray(value)) return flights;
  for (const raw of value) {
    const entry = normalizeFlight(raw);
    if (entry) flights.push(entry);
    if (flights.length === MAX_FLIGHTS) break;
  }
  return flights;
}

export function loadFlights(storage = browserStorage()) {
  try { return normalizeFlights(JSON.parse(storage?.getItem(FLIGHTS_KEY) ?? 'null')); } catch { return []; }
}

/** Normalize on write too; blocked/full storage never interrupts a flight. */
export function saveFlights(flights, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(FLIGHTS_KEY, JSON.stringify(normalizeFlights(flights))); return true; } catch { return false; }
}

/** A completed flight is eligible at ten seconds, just as before. Never mutate the caller's history. */
export function recordFlight(flights, value) {
  const entry = normalizeFlight(value), history = normalizeFlights(flights);
  return entry && entry.time >= 10 ? [entry, ...history].slice(0, MAX_FLIGHTS) : history;
}

export function flightTotals(flights, current = {}) {
  return normalizeFlights(flights).reduce((total, entry) => ({ time: metric(total.time + entry.time), distance: metric(total.distance + entry.distance) }),
    { time: metric(current?.time), distance: metric(current?.distance) });
}

export function formatFlightDate(value, locale) {
  const date = dateString(value);
  return date === null ? 'Unknown date' : new Date(date).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

/** One short phrase for how a flight ended, and its tone: words carry it, colour only repeats it. */
export function flightOutcome(entry) {
  if (!entry?.outcome) return null;
  const n = entry.landings ?? 0;
  if (entry.outcome === 'crashed') return { label: n ? `Crashed after ${n} landing${n === 1 ? '' : 's'}` : 'Crashed', tone: 'danger' };
  if (n) return { label: n === 1 ? 'Landed' : `${n} landings`, tone: 'signal' };
  return { label: entry.outcome === 'air' ? 'Ended in the air' : 'On the ground', tone: 'muted' };
}

/** Saved-history highlights: flight count, landings, the highest altitude reached (metres) and the gentlest touchdown (m/s). */
export function logHighlights(flights) {
  return normalizeFlights(flights).reduce((h, f) => ({ flights: h.flights + 1, landings: h.landings + (f.landings ?? 0), highest: Math.max(h.highest, f.maxAltitude),
    smoothest: f.bestSink === undefined ? h.smoothest : h.smoothest === null ? f.bestSink : Math.min(h.smoothest, f.bestSink) }),
    { flights: 0, landings: 0, highest: 0, smoothest: null });
}

const coord = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= WORLD_HALF;
/** At least two valid [x, z] points (rounded to whole metres), capped at ROUTE_POINTS; anything else is no route. */
export function normalizeRoute(value) {
  if (!Array.isArray(value)) return null;
  const route = [];
  for (const p of value) {
    if (!Array.isArray(p) || p.length !== 2 || !coord(p[0]) || !coord(p[1])) return null;
    route.push([Math.round(p[0]) + 0, Math.round(p[1]) + 0]);
    if (route.length === ROUTE_POINTS) break;
  }
  return route.length >= 2 ? route : null;
}

/** Evenly thin {x, z} trail points to at most `max`, always keeping the first and the last. */
export function sketchRoute(points, max = ROUTE_POINTS) {
  const valid = (points ?? []).filter(p => coord(p?.x) && coord(p?.z));
  if (valid.length < 2) return null;
  const n = Math.min(max, valid.length), out = [];
  for (let i = 0; i < n; i++) { const p = valid[Math.round(i * (valid.length - 1) / (n - 1))]; out.push([Math.round(p.x) + 0, Math.round(p.z) + 0]); }
  return out;
}

/**
 * An SVG path for a route drawn north-up in a w × h box with padding, keeping its proportions. Short hops are drawn
 * at the scale of `minSpan` metres so a circuit does not swell to fill the box. Returns the path and its end points.
 */
export function routeSketch(route, w = 56, h = 36, pad = 5, minSpan = 1500) {
  if (!route || route.length < 2) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of route) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const span = Math.max(maxX - minX, (maxZ - minZ) * (w - 2 * pad) / (h - 2 * pad), minSpan), scale = (w - 2 * pad) / span;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const pt = ([x, z]) => [+(w / 2 + (x - cx) * scale).toFixed(1), +(h / 2 + (z - cz) * scale).toFixed(1)];
  const pts = route.map(pt);
  return { d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(''), start: pts[0], end: pts[pts.length - 1] };
}

/**
 * Chart framing that shows a whole route: its centre and the smallest zoom step (from `spans`, metres across the
 * chart's short side) that covers its larger extent with a margin. A free framing, so the pilot can pan and zoom on.
 */
export function routeFraming(route, spans) {
  if (!route || route.length < 2) return null;
  const xs = route.map(p => p[0]), zs = route.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const need = Math.max(maxX - minX, maxZ - minZ) * 1.35 + 1200;
  let zoom = spans.findIndex(s => s >= need);
  if (zoom < 0) zoom = spans.length - 1;
  return { framing: 'free', cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, zoom };
}
