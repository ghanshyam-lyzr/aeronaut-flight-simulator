// The charter board: six jobs a day between any two fields, built as missions at run time (mission-catalog.js
// buildCharter) and drawn from the day's key, so everyone sees the same board and the same job is the same mission
// all day. A job names its load (crates or passengers), the aircraft it was written for (one that fits both
// runways), the distance and the pay (by the distance, more for a demanding strip). Flown jobs are kept on this
// browser for the day. Pure: the board, its words and the store; main.js registers the missions and draws it.
import { AIRPORTS, airportById, suitability } from './airports.js';
import { surfaceHeight } from './terrain.js';
import { regionAt, region } from './regions.js';
import { buildCharter } from './mission-catalog.js';
import { aircraftType } from './fleet.js';
import { formatMoney } from './career.js';
import { browserStorage } from './settings.js';
import { formatMissionTime } from './mission.js';

export const CHARTERS = Object.freeze({ jobs: 6, minDistance: 6000, ratePerKm: 55, base: 1800 });
export const CHARTERS_KEY = 'aeronaut-charters';
function hash(key) { let h = 2166136261; for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length)];
export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);

/** The types a charter may be written for, by the distance they suit, each with a cruise speed for the par. */
const CANDIDATES = Object.freeze([
  { id: 'trainer', max: 30000 }, { id: 'bush', max: 35000 }, { id: 'twin', min: 12000, max: 70000 }, { id: 'commuter', min: 20000 },
  { id: 'cityliner', min: 40000 }, { id: 'airliner', min: 60000 }, { id: 'cargo', min: 30000 }, { id: 'helicopter', max: 25000 },
]);
const CARGO = Object.freeze([
  { title: 'Three crates of alpine cheese', fragile: false }, { title: 'Post and parcels', fragile: false }, { title: 'A pallet of ski-lift parts', fragile: false },
  { title: 'Cases of glacier wine', fragile: true }, { title: 'A crate of laboratory glassware', fragile: true }, { title: 'Medical supplies on ice', fragile: true },
  { title: 'Newspapers for the morning', fragile: false }, { title: 'A grand piano, crated', fragile: true }, { title: 'Fresh lake trout', fragile: false },
]);
const PAX = Object.freeze([
  { count: 2, who: 'two anglers', lines: ['is after the big lake trout', 'has new waders and a thermos'] }, { count: 3, who: 'a family of three', lines: ['is going to see the grandparents', 'wants the window seat', 'is asleep before the wheels are up'] },
  { count: 1, who: 'a surveyor', lines: ['is photographing the route for a map'] }, { count: 4, who: 'a wedding party', lines: ['is carrying the cake on their knees', 'has not stopped talking', 'is the best man, rehearsing the speech', 'wants to arrive before the bride'] },
  { count: 2, who: 'a doctor and a nurse', lines: ['is on call at the clinic tonight', 'reads through the whole flight'] }, { count: 3, who: 'three climbers', lines: ['is eyeing the north face', 'has ropes in the hold', 'wants to see the glacier from above'] },
  { count: 1, who: 'a mayor on her way to a meeting', lines: ['is late for the council'] }, { count: 2, who: 'two musicians with a cello', lines: ['will not let the cello out of sight', 'hums the whole way'] },
]);
const short = name => name.replace(/ (Regional|International|Lakeside|Meadow|Field|Estuary)$/, '');
const km = d => `${(d / 1000).toFixed(d < 20000 ? 1 : 0)} km`;
const fits = (a, b, id) => suitability(a, id).rating !== 'unsuitable' && suitability(b, id).rating !== 'unsuitable';

/** The day's jobs: [{ id, from, to, distance, aircraft, load, pay, difficulty, mission }]. `home` (an airport id) puts the first two jobs from home. */
export function charterBoard(day = dayKey(), { home = null, count = CHARTERS.jobs } = {}) {
  const r = rng(hash(`charters:${day}`)), jobs = [], used = new Set();
  for (let n = 0; jobs.length < count && n < 80; n++) {
    const a = jobs.length < 2 && home && airportById(home) ? airportById(home) : pick(r, AIRPORTS), b = pick(r, AIRPORTS);
    if (!a || !b || a.id === b.id) continue;
    const distance = Math.hypot(a.x - b.x, a.z - b.z); if (distance < CHARTERS.minDistance) continue;
    const key = `${a.id}>${b.id}`; if (used.has(key)) continue;
    const types = CANDIDATES.filter(c => distance >= (c.min ?? 0) && distance <= (c.max ?? Infinity) && fits(a, b, c.id)); if (!types.length) continue;
    used.add(key);
    const cargo = r() < 0.5, load = cargo ? { kind: 'cargo', ...pick(r, CARGO) } : { kind: 'passengers', ...pick(r, PAX) };
    const suited = types.filter(c => cargo || c.id !== 'cargo'); if (!suited.length) continue;
    const type = pick(r, suited).id;
    const hard = [a, b].some(f => f.runwayLength < 900 || f.elevation > 1400), difficulty = distance > 60000 || hard ? 3 : distance > 20000 ? 2 : 1;
    const pay = Math.round((CHARTERS.base + distance / 1000 * CHARTERS.ratePerKm * (hard ? 1.35 : 1) * (load.fragile ? 1.15 : 1)) / 100) * 100;
    const cruise = aircraftType(type).flight?.cruiseSpeed || 50, par = Math.round((distance / cruise + 150) / 10) * 10;
    const via = distance > 14000 ? [{ name: `Halfway, over ${region(regionAt((a.x + b.x) / 2, (a.z + b.z) / 2))?.name ?? 'the valley'}`, x: Math.round((a.x + b.x) / 2), z: Math.round((a.z + b.z) / 2), agl: Math.max(500, Math.round(Math.max(a.elevation, b.elevation) + 600 - surfaceHeight((a.x + b.x) / 2, (a.z + b.z) / 2))), radius: 900 }] : [];
    const id = `charter-${day}-${jobs.length + 1}`, what = cargo ? load.title : `${load.who.charAt(0).toUpperCase()}${load.who.slice(1)}`;
    const name = `${what} to ${short(b.name)}`;
    const mission = buildCharter({ id, name, from: a.id, to: b.id, via, aircraft: type, difficulty, par, pay, charter: { from: a.id, to: b.id, load, distance: Math.round(distance), day },
      tagline: `${a.name} to ${b.name}, ${km(distance)}, in the ${aircraftType(type).name}: ${cargo ? load.title.toLowerCase() : load.who} on board.`,
      briefing: [`A charter from ${a.name} to ${b.name}: ${cargo ? `${load.title.toLowerCase()}${load.fragile ? ', fragile,' : ''} in the hold` : `${load.who} in the cabin`}. Take off, ${via.length ? 'fly the halfway beacon, ' : ''}and land at ${b.name} (runway ${b.runway}, ${b.runwayLength.toLocaleString('en')} m${b.surface !== 'asphalt' ? `, ${b.surface}` : ''}).`,
        `The job pays ${formatMoney(pay)} at a perfect score${cargo ? ', 10% more delivered intact' : ', 10% more if they loved the ride'}. Written for the ${aircraftType(type).name}; any aircraft that fits both runways may fly it.`] });
    if (mission) jobs.push({ id, from: a.id, to: b.id, distance: Math.round(distance), aircraft: type, load, pay, difficulty, par, mission });
  }
  return jobs;
}

/** What has been flown today: { day, flown: { [id]: { score, stars, pay } } }. */
export function normalizeCharters(value, day = dayKey()) {
  if (!value || typeof value !== 'object' || value.day !== day || !value.flown || typeof value.flown !== 'object') return { day, flown: {} };
  const flown = {};
  for (const [id, r] of Object.entries(value.flown)) if (typeof id === 'string' && id.startsWith(`charter-${day}-`) && r && Number.isFinite(r.score)) flown[id] = { score: r.score, stars: Number.isFinite(r.stars) ? r.stars : 0, pay: Number.isFinite(r.pay) ? r.pay : 0 };
  return { day, flown };
}
export function loadCharters(storage = browserStorage(), day = dayKey()) { try { return normalizeCharters(JSON.parse(storage?.getItem(CHARTERS_KEY) ?? 'null'), day); } catch { return { day, flown: {} }; } }
export function saveCharters(state, storage = browserStorage()) { if (!storage) return false; try { storage.setItem(CHARTERS_KEY, JSON.stringify(normalizeCharters(state, state.day))); return true; } catch { return false; } }
/** The store with a flown job recorded (the better score kept). */
export function recordCharter(state, id, result, pay = 0) {
  const s = normalizeCharters(state, state?.day ?? dayKey()); if (!id.startsWith(`charter-${s.day}-`) || !result) return s;
  const had = s.flown[id]; if (had && had.score >= result.score) return s;
  return { ...s, flown: { ...s.flown, [id]: { score: result.score, stars: result.stars, pay } } };
}
export const isCharter = id => typeof id === 'string' && id.startsWith('charter-');

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** The board on the Missions screen: six cards, flown ones marked, with the aircraft each needs. */
export function charterBoardMarkup(jobs, state, { typeId = null, owned = [] } = {}) {
  if (!jobs?.length) return '';
  const flownCount = jobs.filter(j => state?.flown?.[j.id]).length, earned = jobs.reduce((n, j) => n + (state?.flown?.[j.id]?.pay ?? 0), 0);
  const cards = jobs.map(j => {
    const a = airportById(j.from), b = airportById(j.to), type = aircraftType(j.aircraft), done = state?.flown?.[j.id], can = owned.includes(j.aircraft) || typeId === j.aircraft;
    const stars = done ? `<span class="mission-stars" aria-label="${done.stars} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < done.stars ? 'earned' : ''}"></i>`).join('')}</span>` : '';
    return `<button class="charter ${done ? 'done' : ''} ${can ? '' : 'unowned'}" data-mission="${j.id}"><span class="charter-top"><span class="mission-kind"><i data-lucide="${j.load.kind === 'cargo' ? 'package' : 'users'}"></i>${j.load.kind === 'cargo' ? 'Freight' : 'Passengers'}</span>${stars || `<span class="charter-pay">${formatMoney(j.pay)}</span>`}</span>`
      + `<strong>${escape(j.mission.name)}</strong><span class="charter-route">${escape(a.name)} <i data-lucide="arrow-right"></i> ${escape(b.name)} · ${km(j.distance)}</span>`
      + `<span class="charter-foot"><span>${escape(type.name)}${typeId === j.aircraft ? ' · selected' : can ? '' : ' · not in your hangar'}</span><span>par ${formatMissionTime(j.par)}</span></span></button>`;
  }).join('');
  return `<section class="charters"><h3 class="dialog-section-title mission-section-title"><i data-lucide="briefcase"></i>Charter board <span>${flownCount ? `${flownCount} of ${jobs.length} flown today · ${formatMoney(earned)} earned` : `${jobs.length} jobs today, between any two fields · new ones tomorrow`}</span></h3><div class="charters-grid">${cards}</div></section>`;
}
