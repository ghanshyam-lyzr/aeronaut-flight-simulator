import { LANDMARKS, region } from '../../../src/regions.js';
import { ALPINE_FIELD } from '../../../src/airports.js';
import { navigationReadout } from '../../../src/navigation.js';

// Explicit IDs for this curated, page-local review fixture. No saved names/indexes.
const picks = [
  ['lake-azure', 'Lake Azure'], ['mont-argent', 'Mont Argent'],
  ['lac-serein', 'Lac Serein'], ['lanz-gorge', 'Lanz Gorge'],
  ['glacier-vauclair', 'Glacier de Vauclair'], ['mer-aurin', "Mer d'Aurin"],
];
export const places = picks.map(([id, name]) => {
  const place = LANDMARKS.find(p => p.name === name);
  if (!place) throw new Error(`Review landmark missing: ${name}`);
  return { ...place, id, regionName: region(place.region).name };
});
export const field = ALPINE_FIELD;
export const snapshots = {
  free: { label: 'Free exploration', position: { x: -100, z: 6000 }, groundVelocity: { x: 0, z: -65 } },
  mission: { label: 'Landing mission active', position: { x: -100, z: 6000 }, groundVelocity: { x: 0, z: -65 } },
  away: { label: 'Flying away from Lake Azure', position: { x: -100, z: 6000 }, groundVelocity: { x: 0, z: 65 } },
  near: { label: 'Near Lake Azure', position: { x: -100, z: -2350 }, groundVelocity: { x: 0, z: -65 } },
};
export const createState = (mode = 'free') => ({ mode, chosen: null, queued: null });
export const activeDestination = state => state.mode === 'mission' ? field : places.find(p => p.id === state.chosen) ?? field;
export function choose(state, id) {
  if (!places.some(p => p.id === id)) return state;
  return state.mode === 'mission' ? { ...state, queued: id } : { ...state, chosen: id };
}
export const leaveMission = state => ({ mode: 'free', chosen: state.queued, queued: null });
export const matches = (place, query, regionId) => {
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (!regionId || place.region === regionId) && normalize(`${place.name} ${place.type} ${place.regionName}`).includes(normalize(query.trim()));
};
export function reading(state, target) {
  const snapshot = snapshots[state.mode];
  const data = navigationReadout({ ...snapshot, heading: 0 }, target);
  return { ...data, reason: data.eteState === 'near-destination' ? 'Near destination' : data.eteReason };
}
