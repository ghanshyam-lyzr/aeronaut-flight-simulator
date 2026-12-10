// The showroom's data (src/showroom.js draws it): every aircraft with its family, price and whether the career owns it,
// and its specs as bars against the whole fleet. Pure; speeds in m/s and lengths in metres until they are shown.
import { aircraftFamily, ROSTER_FILTERS, matchesFilter } from './fleet-filter.js';
import { RUNWAY_NEEDS } from './airports.js';
import { priceOf, normalizeCareer, formatMoney } from './career.js';
import { measure, unitLabel } from './units.js';

const FAMILY = { jet: 'Jet', prop: 'Propeller', rotor: 'Rotorcraft' };
export const familyName = type => type.flight?.aerobatic ? `Aerobatic ${FAMILY[aircraftFamily(type)].toLowerCase()}` : FAMILY[aircraftFamily(type)];

/** The specs compared across the fleet: how each is read from a type, and whether more is better. */
export const SPECS = Object.freeze([
  Object.freeze({ key: 'cruise', label: 'Cruise speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.cruiseSpeed, higher: true }),
  Object.freeze({ key: 'top', label: 'Top speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.maxSpeed, higher: true }),
  Object.freeze({ key: 'stall', label: 'Stall speed', kind: 'speed', read: t => t.flight.rotorcraft ? null : t.flight.stallSpeed, higher: false }),
  Object.freeze({ key: 'runway', label: 'Runway needed', kind: 'length', read: t => RUNWAY_NEEDS[t.id]?.length ?? null, higher: false }),
]);

/** A spec's value for display: "195 kt", "1,100 m"; rotorcraft read "Hover" and "Vertical". */
export function specText(spec, value, units = 'aviation') {
  if (value === null) return spec.kind === 'length' ? 'Vertical' : spec.key === 'stall' ? 'None' : 'Hover';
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
