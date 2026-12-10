// The showroom's data (src/showroom.js draws it): every aircraft with its family, price and whether the career owns it,
// and its specs as bars against the whole fleet. Pure; speeds in m/s and lengths in metres until they are shown.
import { aircraftFamily, ROSTER_FILTERS, matchesFilter } from './fleet-filter.js';
import { RUNWAY_NEEDS } from './airports.js';
import { priceOf, normalizeCareer, formatMoney } from './career.js';
import { measure, unitLabel } from './units.js';
import { bestClimb, calibrated, PUBLISHED } from './performance.js';

const FAMILY = { jet: 'Jet', prop: 'Propeller', rotor: 'Rotorcraft' };
export const familyName = type => type.flight?.aerobatic ? `Aerobatic ${FAMILY[aircraftFamily(type)].toLowerCase()}` : FAMILY[aircraftFamily(type)];

/** The specs compared across the fleet: how each is read from a type, and whether more is better. */
export const SPECS = Object.freeze([
  Object.freeze({ key: 'cruise', label: 'Cruise speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.cruiseSpeed, higher: true }),
  Object.freeze({ key: 'top', label: 'Top speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.maxSpeed, higher: true }),
  Object.freeze({ key: 'stall', label: 'Stall speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.stallSpeed, higher: false }),
  // Best rate of climb as the model flies it (src/performance.js: the class's published figure in realistic mode).
  Object.freeze({ key: 'climb', label: 'Climb rate', kind: 'climb', read: t => calibrated(t) ? Math.round(bestClimb(t).rate / 0.00508 / 10) * 10 : null, higher: true }),
  // Full-aileron roll rate (the model's rollRate: the class's published figure in realistic mode).
  Object.freeze({ key: 'roll', label: 'Roll rate', kind: 'roll', read: t => t.flight.rotorcraft ? null : Math.round(t.flight.rollRate * 180 / Math.PI), higher: true }),
  Object.freeze({ key: 'runway', label: 'Runway needed', kind: 'length', read: t => RUNWAY_NEEDS[t.id]?.length ?? null, higher: false }),
]);

/** A spec's value for display: "195 kt", "1,100 m"; rotorcraft read "Hover" and "Vertical". */
export function specText(spec, value, units = 'aviation') {
  if (value === null) return spec.kind === 'length' ? 'Vertical' : spec.key === 'stall' ? 'None' : spec.kind === 'climb' || spec.kind === 'roll' ? '—' : 'Hover';
  if (spec.kind === 'climb') return `${value.toLocaleString('en')} ft/min`;
  if (spec.kind === 'roll') return `${value}°/s`;
  if (spec.kind === 'length') return value === 0 ? 'Vertical' : `${value.toLocaleString('en')} m`;
  return `${measure('speed', value, units).toLocaleString('en')} ${unitLabel('speed', units)}`;
}

/** Every aircraft as the showroom lists it, in the fleet's order, with what the career says about it. */
export function showroomEntries(fleet, career, units = 'aviation') {
  const c = normalizeCareer(career), types = Object.values(fleet);
  const max = Object.fromEntries(SPECS.map(s => [s.key, Math.max(1, ...types.map(t => s.read(t) ?? 0))]));
  return types.map(t => {
    const price = priceOf(t.id), owned = c.owned.includes(t.id);
    return { id: t.id, name: t.name, type: t.type, registration: t.registration ?? '', badge: t.badge ?? '', choice: t.choice ?? '', help: t.help ?? '',
      family: aircraftFamily(t), familyName: familyName(t), engine: t.engine, rotorcraft: !!t.flight.rotorcraft,
      price, priceText: price === 0 ? 'Starter' : formatMoney(price), owned,
      specs: SPECS.map(s => { const v = s.read(t); return { key: s.key, label: s.label, value: v, text: specText(s, v, units), fraction: v === null ? 0 : v / max[s.key], higher: s.higher }; }) };
  });
}

/** The filter chips with their counts (empty ones left out), and the entries a filter keeps. */
export function showroomFilters(fleet) {
  const types = Object.values(fleet);
  return [...ROSTER_FILTERS, { id: 'owned', label: 'In my hangar' }].map(f => ({ ...f, count: f.id === 'owned' ? null : types.filter(t => matchesFilter(t, f.id)).length })).filter(f => f.count !== 0);
}
export function filterEntries(entries, fleet, filter) {
  if (filter === 'owned') return entries.filter(e => e.owned);
  return entries.filter(e => matchesFilter(fleet[e.id], filter));
}

/**
 * The turntable camera for an aircraft of bounding radius `r` on a view `aspect` wide per unit tall: the distance at
 * which its span fills `share` of the free width (and never more than 90% of the height), the field of view, and the
 * elevation. Wide screens leave room for the panels either side (share 0.62 of the bounding sphere, which overstates the silhouette); phones fill the width.
 */
export function studioFraming(r, aspect = 16 / 9, share = aspect < 1.2 ? 1.1 : .62) {
  const fov = 30, t = Math.tan(fov / 2 * Math.PI / 180);
  const distance = Math.max(r / (share * t * aspect), r / (.9 * t));
  return { fov, distance, elevation: 12 * Math.PI / 180 };
}

// ---- Walkaround -------------------------------------------------------------------------------------------------

/** Camera stops round an aircraft. Models face -Z (the nose); yaw 0 puts the camera behind, π/2 on the right. */
export const WALKAROUND = Object.freeze([
  Object.freeze({ id: 'overview', label: 'Overview' }), Object.freeze({ id: 'nose', label: 'Nose' }), Object.freeze({ id: 'profile', label: 'Profile' }),
  Object.freeze({ id: 'tail', label: 'Tail' }), Object.freeze({ id: 'above', label: 'Above' }),
]);

/**
 * The camera for a walkaround stop on an aircraft of `dims` { length, span, height, front, rear } (front and rear are
 * the nose's and tail's z, metres): yaw and pitch round the focus point, zoom (times the framing distance) and focus.
 */
export function walkaroundPose(stop, dims) {
  const y = dims.height * .45;
  switch (stop) {
    case 'nose': return { yaw: Math.PI - .65, pitch: .06, zoom: .5, focus: { x: 0, y: dims.height * .4, z: dims.front * .72 } };
    case 'profile': return { yaw: -Math.PI / 2, pitch: .03, zoom: .92, focus: { x: 0, y, z: 0 } };
    case 'tail': return { yaw: .6, pitch: .22, zoom: .52, focus: { x: 0, y: dims.height * .55, z: dims.rear * .72 } };
    case 'above': return { yaw: .35, pitch: 1.22, zoom: 1.08, focus: { x: 0, y: 0, z: 0 } };
    default: return { yaw: .9, pitch: 0, zoom: 1, focus: { x: 0, y, z: 0 } };
  }
}

const ENGINE_WORDS = { turbofan: 'twin turbofans', fighter: 'afterburning turbofan', airliner: 'two high-bypass turbofans', regional: 'rear turbofans',
  widebody: 'two big turbofans', cityliner: 'turbofans', turboprop: 'turboprops', piston: 'a piston engine and propeller', aeroprop: 'an aerobatic piston engine', rotor: 'rotors' };
/** One line under the walkaround: what that stop shows, with real dimensions. */
export function walkaroundCaption(stop, dims, entry) {
  const m = v => `${v.toFixed(v < 10 ? 1 : 0)} m`;
  switch (stop) {
    case 'nose': return `Nose · ${ENGINE_WORDS[entry.engine] ?? 'its engines'}`;
    case 'profile': return `Profile · ${m(dims.length)} long, ${m(dims.height)} tall`;
    case 'tail': return `Tail · ${entry.registration || entry.name}`;
    case 'above': return `From above · ${m(dims.span)} ${entry.rotorcraft ? 'across' : 'wingspan'}`;
    default: return 'Drag to turn · scroll to look closer';
  }
}

/** Dimensions of a model's bounding box (x span, y height, z length), with the nose and tail z about its centre. */
export function modelDims(box, centreZ = (box.min.z + box.max.z) / 2) {
  return { length: box.max.z - box.min.z, span: box.max.x - box.min.x, height: box.max.y - box.min.y, front: box.min.z - centreZ, rear: box.max.z - centreZ };
}

// ---- Compare ----------------------------------------------------------------------------------------------------

/**
 * Two aircraft side by side at true scale, wingtip to wingtip with `gap` metres between: the x of each centre, and
 * the radius that frames the pair.
 */
export function pairLayout(a, b, gap = 4) {
  const total = a.span + gap + b.span;
  return { ax: -total / 2 + a.span / 2, bx: total / 2 - b.span / 2, radius: Math.hypot(total / 2, Math.max(a.length, b.length) / 2, Math.max(a.height, b.height) / 2) };
}

/** Each spec side by side: both texts, both bars, and which aircraft is better ('a', 'b' or ''). */
export function compareSpecs(a, b) {
  return a.specs.map((s, i) => {
    const t = b.specs[i], better = s.value === null || t.value === null || s.value === t.value ? '' : (s.value > t.value) === s.higher ? 'a' : 'b';
    return { key: s.key, label: s.label, a: s.text, b: t.text, fa: s.fraction, fb: t.fraction, better };
  });
}

/** Whether the career can buy an aircraft now: { owned, can, label, note }. */
export function buyState(entry, balance) {
  if (entry.owned) return { owned: true, can: false, label: 'In your hangar', note: 'Missions pay when you fly it' };
  const short = entry.price - balance;
  return short > 0 ? { owned: false, can: false, label: `Buy · ${entry.priceText}`, note: `${formatMoney(short)} short` }
    : { owned: false, can: true, label: `Buy · ${entry.priceText}`, note: `Balance after: ${formatMoney(balance - entry.price)}` };
}

// ---- Pilot's notes ------------------------------------------------------------------------------------------------

/**
 * What a pilot should know about a type, from the game's own data: how to fly it (fleet help), the approach speed,
 * the airfields it suits best (airports.js suitability) and the missions built for it (mission-catalog.js).
 */
export function pilotNotes(type, { airports = [], missions = [], suit = () => ({ rating: 'recommended' }) }, units = 'aviation') {
  const rated = airports.map(a => ({ id: a.id, name: a.name, rating: suit(a, type.id).rating }));
  const best = rated.filter(a => a.rating === 'recommended'), tight = rated.filter(a => a.rating === 'suitable');
  const approach = type.landing?.speed ? `${measure('speed', type.landing.speed, units).toLocaleString('en')} ${unitLabel('speed', units)}` : null;
  return {
    flying: type.help ?? '', approach, gear: type.flight.rotorcraft ? 'Skids' : type.fixedGear ? 'Fixed gear' : 'Retractable gear',
    fields: best.map(a => a.name), tight: tight.map(a => a.name), fieldCount: best.length + tight.length, airportCount: airports.length,
    missions: missions.filter(m => m.aircraft?.recommended === type.id).map(m => ({ id: m.id, name: m.name, kind: m.kind })),
  };
}

// ---- Engine run-up ------------------------------------------------------------------------------------------------

/** The engine preview: start, idle, full power and back, `RUN_UP.length` seconds long. */
export const RUN_UP = Object.freeze({ length: 9, phases: Object.freeze([[0, 'Start'], [1.6, 'Idle'], [4, 'Full power'], [7, 'Back to idle']]) });
/** Throttle, spool and rotor speed at `t` seconds into the run-up, and the phase's name (null once it has ended). */
export function runUp(t) {
  if (t < 0 || t >= RUN_UP.length) return null;
  const ease = (a, b, x) => a + (b - a) * (x * x * (3 - 2 * x)), clamp01 = x => Math.max(0, Math.min(1, x));
  const throttle = t < 4 ? .3 : t < 7 ? 1 : .3;
  const spool = t < 1.6 ? ease(0, .3, clamp01(t / 1.6)) : t < 4 ? .3 : t < 7 ? ease(.3, 1, clamp01((t - 4) / 1.4)) : ease(1, .3, clamp01((t - 7) / 1.4));
  const fade = t > RUN_UP.length - .8 ? (RUN_UP.length - t) / .8 : 1;
  return { throttle, spool, rotorSpeed: Math.min(1, t / 2.5), fade, phase: [...RUN_UP.phases].reverse().find(([at]) => t >= at)[1] };
}
