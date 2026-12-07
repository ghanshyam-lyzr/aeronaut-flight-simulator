import { FLEET } from '../../../src/fleet.js';

const JET_ENGINES = new Set(['turbofan', 'fighter', 'airliner', 'regional', 'widebody', 'cityliner']);
export const aircraft = Object.values(FLEET);
export const familyOf = type => type.flight.rotorcraft ? 'rotor' : JET_ENGINES.has(type.engine) ? 'jet' : 'prop';
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function findAircraft(query, family) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return aircraft.filter(type => (family === 'all' || familyOf(type) === family) &&
    terms.every(term => normalize(`${type.name} ${type.type} ${type.badge} ${type.choice}`).includes(term)));
}
