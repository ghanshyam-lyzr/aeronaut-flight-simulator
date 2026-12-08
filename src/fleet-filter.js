// Explore roster filters: every aircraft falls in one family (jet, prop or rotorcraft) from its engine and flight
// model, and the free-attitude types also count as aerobatic, so new types sort themselves without a list.
const JET_ENGINES = new Set(['turbofan', 'fighter', 'airliner', 'regional', 'widebody', 'cityliner']);

export const ROSTER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'jet', label: 'Jets' },
  { id: 'prop', label: 'Props' },
  { id: 'rotor', label: 'Rotorcraft' },
  { id: 'aerobatic', label: 'Aerobatic' },
];

export function aircraftFamily(type) {
  if (type.flight?.rotorcraft || type.engine === 'rotor' || /gyro/i.test(type.type ?? '')) return 'rotor';
  return JET_ENGINES.has(type.engine) ? 'jet' : 'prop';
}

export function matchesFilter(type, filter) {
  if (filter === 'aerobatic') return !!type.flight?.aerobatic;
  return filter === 'all' || aircraftFamily(type) === filter;
}

/** Filters with their counts; empty ones are left out so a chip never shows nothing. */
export function rosterFilters(types) {
  return ROSTER_FILTERS.map(f => ({ ...f, count: types.filter(t => matchesFilter(t, f.id)).length })).filter(f => f.count > 0);
}
