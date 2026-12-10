// The career: a pilot profile built on the mission progress (src/mission-progress.js). Rank comes from career
// points (the sum of best mission scores), ratings from what has been flown, money from every mission completed
// in an aircraft the pilot owns, and the hangar from what that money bought. The fleet stays flyable in free
// flight; the career only decides what pays. No DOM; storage is handed in, as for the other records.
import { payloadPayFactor } from './payload.js';
import { racePayFactor } from './race-field.js';
import { FLEET } from './fleet.js';
import { AIRPORTS } from './airports.js';
import { MISSIONS, missionById, missionDestination, missionAvailability } from './mission-catalog.js';
import { suitability } from './airports.js';
import { missionTotals, normalizeProgress } from './mission-progress.js';
import { browserStorage } from './settings.js';

export const CAREER_KEY = 'aeronaut-career';
export const CURRENCY = '₣';
export const formatMoney = v => `${CURRENCY} ${Math.round(v).toLocaleString('en')}`;

/** The hangar every career starts with, and what the rest of the fleet costs. */
export const STARTER_FLEET = Object.freeze(['trainer', 'ultralight', 'gyro']);
export const PRICES = Object.freeze({
  trainer: 0, ultralight: 0, gyro: 0, motorglider: 7000, glider: 8500, amphibian: 52000, biplane: 9500, bush: 13000, canard: 16000, utility: 22000, pushpull: 24000,
  aerobatic: 26000, twin: 28000, helicopter: 36000, racer: 48000, commuter: 60000, warbird: 64000, jettrainer: 70000, tiltrotor: 88000, airship: 120000,
  jet: 104000, transport: 112000, cityliner: 128000, cargo: 152000, tandem: 168000, regional: 192000, airliner: 260000, fighter: 280000,
  interceptor: 340000, widebody: 400000,
});
export const priceOf = id => PRICES[id] ?? 100000;

/** Pay: the kind's rate, the difficulty, and the score out of 1,500 (never under 30% for finishing), to the nearest 100. */
export const PAY_RATES = Object.freeze({ cargo: 9000, tour: 5000, race: 6000, landing: 4000, rescue: 8000, aerobatic: 7000, ifr: 10000, lesson: 3000, emergency: 11000, charter: 6000 });
const DIFFICULTY_PAY = Object.freeze([0, 1, 1.5, 2.2]);
/** Missions that start from the pilot's home base pay this much more. */
export const HOME_BONUS = 0.1;
export const fromHome = (mission, home) => !!home && mission.start.airport === home;
export function payFor(mission, result, home = null) {
  const base = (Number.isFinite(mission.pay) ? mission.pay : PAY_RATES[mission.kind] * DIFFICULTY_PAY[mission.difficulty]) * Math.max(0.3, Math.min(1, (result?.score ?? 0) / 1500));
  return Math.round(base * (fromHome(mission, home) ? 1 + HOME_BONUS : 1) * payloadPayFactor(result) * racePayFactor(result) / 100) * 100;
}
export const maxPay = (mission, home = null) => payFor(mission, { score: 1500 }, home);

/** Whether the pilot owns an aircraft that can fly a mission, and the best-fitting one (the recommended when owned). */
export function ownedAircraftFor(career, mission) {
  const owned = normalizeCareer(career).owned, dest = missionDestination(mission);
  const fits = id => missionAvailability(mission, FLEET[id]).available && (!dest || FLEET[id].flight.rotorcraft || suitability(dest, id).rating !== 'unsuitable');
  if (owned.includes(mission.aircraft.recommended) && fits(mission.aircraft.recommended)) return mission.aircraft.recommended;
  return owned.find(fits) ?? null;
}

/** The jobs board: the missions (no lessons) by pay, each with the owned aircraft that can fly it, best pay first. */
export function jobsBoard(career, progress = {}, { limit = 6, home = normalizeCareer(career).home } = {}) {
  return MISSIONS.filter(m => m.kind !== 'lesson').map(m => ({ mission: m, pay: maxPay(m, home), aircraft: ownedAircraftFor(career, m), home: fromHome(m, home), best: progress[m.id]?.score ?? null }))
    .sort((a, b) => (!!b.aircraft - !!a.aircraft) || b.pay - a.pay || a.mission.name.localeCompare(b.mission.name)).slice(0, limit);
}

/** The ratings earned by `after` that `before` had not. */
export const newRatings = (before, after) => { const had = new Set(ratingsFor(before).filter(r => r.earned).map(r => r.id)); return ratingsFor(after).filter(r => r.earned && !had.has(r.id)); };

/** Ranks, by career points: the sum of the best score of every mission (1,500 each at most). */
export const RANKS = Object.freeze([
  Object.freeze({ id: 'student', title: 'Student pilot', points: 0, text: 'Learning the aircraft and the valley.' }),
  Object.freeze({ id: 'private', title: 'Private pilot', points: 3000, text: 'Licensed to fly the fleet for fun.' }),
  Object.freeze({ id: 'commercial', title: 'Commercial pilot', points: 9000, text: 'Paid to carry freight and passengers.' }),
  Object.freeze({ id: 'atp', title: 'Airline transport pilot', points: 18000, text: 'The jets and the long runways.' }),
  Object.freeze({ id: 'captain', title: 'Captain', points: 30000, text: 'Command of anything in the hangar.' }),
  Object.freeze({ id: 'chief', title: 'Chief pilot', points: 42000, text: 'The whole catalog flown well.' }),
]);
export function rankFor(points) {
  let rank = RANKS[0];
  for (const r of RANKS) if (points >= r.points) rank = r;
  const next = RANKS[RANKS.indexOf(rank) + 1] ?? null;
  return { rank, next, points, progress: next ? (points - rank.points) / (next.points - rank.points) : 1, toNext: next ? next.points - points : 0 };
}

/** Ratings: each earned by something flown, read from the mission progress. */
export const RATINGS = Object.freeze([
  Object.freeze({ id: 'mountain', title: 'Mountain rating', text: 'Two stars or more on an altiport landing challenge.',
    earned: p => ['landing-pic-blanc', 'landing-col-de-brume', 'landing-col-de-vauclair'].some(id => (p[id]?.stars ?? 0) >= 2) }),
  Object.freeze({ id: 'instrument', title: 'Instrument rating', text: 'Over the water: a final with no visual references.', earned: p => !!p['landing-over-the-water'] }),
  Object.freeze({ id: 'helicopter', title: 'Helicopter rating', text: 'A rescue flown to the end.', earned: p => MISSIONS.some(m => m.kind === 'rescue' && p[m.id]) }),
  Object.freeze({ id: 'aerobatic', title: 'Aerobatic rating', text: 'An aerobatic routine completed.', earned: p => MISSIONS.some(m => m.kind === 'aerobatic' && p[m.id]) }),
  Object.freeze({ id: 'racing', title: 'Racing licence', text: 'Three stars on a race.', earned: p => MISSIONS.some(m => m.kind === 'race' && p[m.id]?.stars === 3) }),
  Object.freeze({ id: 'cargo', title: 'Cargo licence', text: 'Three cargo runs delivered.', earned: p => MISSIONS.filter(m => m.kind === 'cargo' && p[m.id]).length >= 3 }),
  Object.freeze({ id: 'tour-guide', title: 'Tour guide', text: 'Every sightseeing tour flown.', earned: p => MISSIONS.filter(m => m.kind === 'tour').every(m => p[m.id]) }),
  Object.freeze({ id: 'ace', title: 'Ace', text: 'Three stars on ten missions.', earned: p => Object.values(p).filter(r => r.stars === 3).length >= 10 }),
  Object.freeze({ id: 'graduate', title: 'Flight school graduate', text: 'Every lesson of the flight school passed.', earned: p => MISSIONS.filter(m => m.kind === 'lesson').every(m => p[m.id]) }),
]);
export const ratingsFor = progress => { const p = normalizeProgress(progress); return RATINGS.map(r => ({ id: r.id, title: r.title, text: r.text, earned: !!r.earned(p) })); };

// ---- The stored career ------------------------------------------------------------------------------------------------

const whole = (v, max = 1e9) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const airportIds = new Set(AIRPORTS.map(a => a.id));
const LEDGER_LIMIT = 30;

export function normalizeCareer(value) {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 24) : 'Pilot';
  const owned = [...new Set([...STARTER_FLEET, ...(Array.isArray(v.owned) ? v.owned : [])])].filter(id => Object.hasOwn(FLEET, id));
  const visited = [...new Set(Array.isArray(v.visited) ? v.visited : [])].filter(id => airportIds.has(id));
  const ledger = (Array.isArray(v.ledger) ? v.ledger : []).filter(e => e && typeof e === 'object' && missionById(e.mission) && whole(e.pay, 1e7))
    .map(e => ({ date: typeof e.date === 'string' && Number.isFinite(Date.parse(e.date)) ? e.date : null, mission: e.mission,
      aircraft: Object.hasOwn(FLEET, e.aircraft) ? e.aircraft : null, pay: e.pay, familiarisation: !!e.familiarisation })).slice(0, LEDGER_LIMIT);
  return { name, balance: whole(v.balance) ? v.balance : 0, earned: whole(v.earned) ? v.earned : 0, spent: whole(v.spent) ? v.spent : 0, owned, visited, ledger, home: airportIds.has(v.home) ? v.home : null };
}

export function loadCareer(storage = browserStorage()) {
  try { return normalizeCareer(JSON.parse(storage?.getItem(CAREER_KEY) ?? 'null')); } catch { return normalizeCareer(null); }
}
export function saveCareer(career, storage = browserStorage()) {
  if (!storage) return false;
  try { storage.setItem(CAREER_KEY, JSON.stringify(normalizeCareer(career))); return true; } catch { return false; }
}

/** The home base: a field of the world, or null for none. */
export function setHome(career, id) { const c = normalizeCareer(career); return { ...c, home: airportIds.has(id) ? id : null }; }

/** The pilot's own name, trimmed to 24 characters; blank keeps the old one. */
export function renamePilot(career, name) {
  const c = normalizeCareer(career), next = typeof name === 'string' ? name.trim().slice(0, 24) : '';
  return next ? { ...c, name: next } : c;
}

/**
 * A completed mission settles into the career: pay when the aircraft is in the hangar (a familiarisation flight
 * otherwise, scored but unpaid), the fields it started from and landed at visited, and a ledger line. Returns the
 * new career (never mutating), the pay, whether it was a familiarisation flight and the fields newly visited.
 */
export function settleMission(career, mission, result, aircraftId, date = new Date().toISOString()) {
  const c = normalizeCareer(career);
  if (!mission || !result || !whole(result.score, 1500)) return { career: c, pay: 0, familiarisation: false, visited: [] };
  const owned = c.owned.includes(aircraftId), pay = owned ? payFor(mission, result, c.home) : 0, homeBonus = owned && fromHome(mission, c.home);
  const fields = [...new Set([mission.start.airport, missionDestination(mission)?.id].filter(id => id && airportIds.has(id)))];
  const visited = fields.filter(id => !c.visited.includes(id));
  const ledger = [{ date, mission: mission.id, aircraft: Object.hasOwn(FLEET, aircraftId) ? aircraftId : null, pay, familiarisation: !owned }, ...c.ledger].slice(0, LEDGER_LIMIT);
  return { career: { ...c, balance: c.balance + pay, earned: c.earned + pay, visited: [...c.visited, ...visited], ledger }, pay, familiarisation: !owned, visited, homeBonus };
}

/** Buying an aircraft: refused when unknown, already owned or unaffordable (with the reason). */
export function buyAircraft(career, id) {
  const c = normalizeCareer(career);
  if (!Object.hasOwn(FLEET, id)) return { career: c, ok: false, reason: 'Unknown aircraft' };
  if (c.owned.includes(id)) return { career: c, ok: false, reason: 'Already in your hangar' };
  const price = priceOf(id);
  if (c.balance < price) return { career: c, ok: false, reason: `${formatMoney(price - c.balance)} short` };
  return { career: { ...c, balance: c.balance - price, spent: c.spent + price, owned: [...c.owned, id] }, ok: true, reason: '' };
}

/** Every aircraft with its price and whether it is owned or affordable, cheapest first. */
export function hangar(career) {
  const c = normalizeCareer(career);
  return Object.values(FLEET).map(t => ({ id: t.id, name: t.name, type: t.type, badge: t.badge, price: priceOf(t.id), owned: c.owned.includes(t.id), affordable: c.balance >= priceOf(t.id), rotorcraft: !!t.flight.rotorcraft }))
    .sort((a, b) => (b.owned - a.owned) || a.price - b.price || a.name.localeCompare(b.name));
}

/** The profile the Career screen and the main menu show. */
export function careerView(career, progress) {
  const c = normalizeCareer(career), totals = missionTotals(progress), r = rankFor(totals.score), ratings = ratingsFor(progress);
  return { name: c.name, rank: r.rank, next: r.next, points: totals.score, progress: r.progress, toNext: r.toNext, ratings, ratingsEarned: ratings.filter(x => x.earned).length,
    balance: c.balance, earned: c.earned, spent: c.spent, owned: c.owned.length, fleetSize: Object.keys(FLEET).length, visited: c.visited.length, airports: AIRPORTS.length,
    missions: totals.completed, missionsTotal: totals.total, stars: totals.stars, maxStars: totals.maxStars, ledger: c.ledger, home: c.home, homeName: AIRPORTS.find(a => a.id === c.home)?.name ?? null };
}
