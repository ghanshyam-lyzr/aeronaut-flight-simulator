// The missions hub's data (src/mission-hub.js): the kind filters, one card per catalog mission (its route, colour,
// length and record), the frame a route is painted in and the route's points on that picture, and the brief's
// objective lines. Pure: no DOM, so tests/mission-hub.test.js runs it in node.
import { MISSION_KINDS, DIFFICULTY, missionLength } from './mission-catalog.js';
import { missionTotals } from './mission-progress.js';
import { missionRoutes, kindStyle } from './world-map.js';
import { aircraftType } from './fleet.js';
import { region } from './regions.js';

/** The filter row's order; a kind the catalog adds later is appended after these. */
export const HUB_KIND_ORDER = Object.freeze(['lesson', 'cargo', 'tour', 'race', 'landing', 'rescue', 'aerobatic', 'ifr', 'emergency', 'charter']);
export const HUB_KIND_LABEL = Object.freeze({ lesson: 'Flight school', cargo: 'Cargo', tour: 'Tours', race: 'Races', landing: 'Landings', rescue: 'Rescue',
  aerobatic: 'Aerobatics', ifr: 'Instrument', emergency: 'Emergencies', charter: "Today's charters" });
export const kindLabel = kind => HUB_KIND_LABEL[kind] ?? MISSION_KINDS[kind]?.label ?? kind;

/** The filter chips: All, then each kind the missions use, with its count and colour. */
export function hubFilters(missions) {
  const counts = new Map();
  for (const m of missions) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
  const kinds = [...HUB_KIND_ORDER.filter(k => counts.has(k)), ...[...counts.keys()].filter(k => !HUB_KIND_ORDER.includes(k))];
  return [{ id: 'all', label: 'All', count: missions.length, colour: null },
    ...kinds.map(k => ({ id: k, label: kindLabel(k), count: counts.get(k), colour: kindStyle(k)[0] }))];
}

const kmText = m => `${(m / 1000).toFixed(m >= 9950 ? 0 : 1)} km`;
export const parText = s => Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : null;

/** One card per mission, in catalog order: what the grid and the detail panel show. */
export function hubCards(missions, progress = {}) {
  const routes = new Map(missionRoutes(missions).map(r => [r.id, r]));
  return missions.map(m => {
    const [colour, letter] = kindStyle(m.kind), best = progress[m.id] ?? null, rec = aircraftType(m.aircraft.recommended);
    return { id: m.id, kind: m.kind, kindLabel: MISSION_KINDS[m.kind]?.label ?? kindLabel(m.kind), name: m.name, tagline: m.tagline,
      region: region(m.region)?.name ?? '', difficulty: m.difficulty, difficultyLabel: DIFFICULTY[m.difficulty] ?? '', km: missionLength(m) < 500 ? 'At the field' : kmText(missionLength(m)),
      par: parText(m.par), aircraft: rec?.name ?? '', aircraftId: rec?.id ?? null, colour, letter, best, stars: best?.stars ?? 0,
      points: routes.get(m.id)?.points ?? [] };
  });
}

/** The cards a filter shows: all, or one kind. */
export const filterCards = (cards, filter) => filter === 'all' ? cards : cards.filter(c => c.kind === filter);

/** The totals line: missions flown, stars earned and the summed best scores. */
export const hubTotals = (progress, missions) => missionTotals(progress, missions);

/**
 * The world rectangle [x0, z0, x1, z1] a route is painted in: its bounding box padded by `pad` of its size on each
 * side, at least `min` metres across, widened to `aspect` (width / height), centred on the route.
 */
export function routeFrame(points, aspect = 16 / 9, { pad = .18, min = 5000 } = {}) {
  if (!points.length) return [-min / 2, -min / 2 / aspect, min / 2, min / 2 / aspect];
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  let w = Math.max(min, (x1 - x0) * (1 + 2 * pad)), h = Math.max(min / aspect, (z1 - z0) * (1 + 2 * pad));
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  return [cx - w / 2, cz - h / 2, cx + w / 2, cz + h / 2];
}

/** Route points [x, z] as pixels on a w × h picture of `frame` (north up: z0 is the top row). */
export const routePixels = (points, frame, w, h) => points.map(([x, z]) => [(x - frame[0]) / (frame[2] - frame[0]) * w, (z - frame[1]) / (frame[3] - frame[1]) * h]);

/**
 * The brief's objectives as short lines, in order: consecutive gates and figures fold into one line ("12 gates",
 * "4 figures: Loop, Roll…"), and every other objective keeps its own name.
 */
export function objectiveLines(mission) {
  const out = [];
  for (const o of mission.objectives) {
    const last = out.at(-1);
    if ((o.kind === 'gate' || o.kind === 'figure') && last?.kind === o.kind) { last.count++; last.names.push(o.name); continue; }
    out.push({ kind: o.kind, count: 1, names: [o.name] });
  }
  return out.map(l => l.count === 1 ? { kind: l.kind, text: l.names[0] }
    : l.kind === 'gate' ? { kind: 'gate', text: `${l.count} gates in order` }
    : { kind: 'figure', text: `${l.count} figures: ${l.names.join(', ')}` });
}

/** Keyboard movement through the grid: the index `step` cards on (wrapping at neither end). */
export const stepIndex = (index, step, length) => length ? Math.max(0, Math.min(length - 1, index + step)) : -1;

const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/**
 * The cards matching a search: every word of `query` (accents and case ignored) must appear in the mission's name,
 * tagline, region, kind or aircraft. An empty query matches everything.
 */
export function searchCards(cards, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return cards;
  return cards.filter(c => { const text = fold(`${c.name} ${c.tagline} ${c.region} ${c.kindLabel} ${kindLabel(c.kind)} ${c.aircraft}`); return words.every(w => text.includes(w)); });
}

/** The board's orders. */
export const HUB_SORTS = Object.freeze([
  Object.freeze({ id: 'catalog', label: 'Suggested' }), Object.freeze({ id: 'unflown', label: 'Not flown yet' }), Object.freeze({ id: 'aircraft', label: 'For my aircraft' }),
  Object.freeze({ id: 'short', label: 'Shortest' }), Object.freeze({ id: 'easy', label: 'Easiest' }), Object.freeze({ id: 'hard', label: 'Hardest' }),
]);
const kmOf = c => parseFloat(c.km) || 0;
/**
 * Cards in a board order (stable: ties keep catalog order). `aircraft` is the selected aircraft's id, for
 * "For my aircraft" (missions written for it first).
 */
export function sortCards(cards, sort = 'catalog', aircraft = null) {
  const by = {
    unflown: c => c.best ? 1 : 0, aircraft: c => c.aircraftId === aircraft ? 0 : 1, short: kmOf,
    easy: c => c.difficulty * 1000 + kmOf(c), hard: c => -c.difficulty * 1000 + kmOf(c),
  }[sort];
  if (!by) return cards;
  return cards.map((c, i) => [by(c), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}

/**
 * Up next: `n` missions not flown yet, for the board's first row. Missions written for the selected aircraft come
 * first, then the easiest; flight school lessons (the school card leads to them) and charters stay out.
 */
export function upNext(cards, aircraft = null, n = 3) {
  return cards.map((c, i) => [c, i]).filter(([c]) => !c.best && c.kind !== 'lesson' && c.kind !== 'charter')
    .sort(([a, i], [b, j]) => (a.aircraftId === aircraft ? 0 : 1) - (b.aircraftId === aircraft ? 0 : 1) || a.difficulty - b.difficulty || i - j)
    .slice(0, n).map(([c]) => c);
}
