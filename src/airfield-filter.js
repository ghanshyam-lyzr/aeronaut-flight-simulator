// Explore airfield filters: fields this aircraft can land on (a good or tight fit), and runway surface.
import { suitability } from './airports.js';

export const AIRFIELD_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'land', label: 'Can land' },
  { id: 'paved', label: 'Paved' },
  { id: 'grass', label: 'Grass' },
];

export function matchesAirfield(airport, filter, aircraftId) {
  if (filter === 'land') return suitability(airport, aircraftId).rating !== 'unsuitable';
  if (filter === 'paved') return airport.surface !== 'grass';
  if (filter === 'grass') return airport.surface === 'grass';
  return true;
}

/** Filters with their counts for this aircraft; empty ones are left out so a chip never shows nothing. */
export function airfieldFilters(airports, aircraftId) {
  return AIRFIELD_FILTERS.map(f => ({ ...f, count: airports.filter(a => matchesAirfield(a, f.id, aircraftId)).length })).filter(f => f.count > 0);
}
