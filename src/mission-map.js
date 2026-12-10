// The mission underway as the navigation map and chart see it: the route through every positioned objective, each
// with its state, and the target the map's readout points at (the next objective, or the destination field with its
// runway). Pure arithmetic over a MissionRun; nav-map.js draws it.
import { airportById } from './airports.js';
import { resolveAirport, describeField } from './airport-selection.js';
import { navigationDestination } from './navigation.js';

const positioned = o => Number.isFinite(o.x) && Number.isFinite(o.z);
/** Short map identifiers per objective kind; kinds without one are not on the map. */
export const OBJECTIVE_IDENT = Object.freeze({ waypoint: 'WP', gate: 'GATE', hover: 'HOVER', setdown: 'PAD' });

/** The mission as the map draws it, or null when none is underway. */
export function missionMapScene(run) {
  const m = run?.mission;
  if (!m || run.status === 'idle') return null;
  const start = m.start, origin = start.kind === 'air' ? { x: start.x, z: start.z } : airportById(start.airport);
  const objectives = m.objectives.map(o => {
    const field = o.kind === 'land' ? airportById(o.airport) : o.kind === 'divert' ? (o.index === run.next && run.progress?.field ? airportById(run.progress.field.id) ?? run.progress.field : airportById(o.airports[0])) : null, p = field ?? (positioned(o) ? o : null);
    if (!p) return null;
    return { index: o.index, number: o.index + 1, kind: o.kind, name: o.name, x: p.x, z: p.z, heading: o.heading ?? null, width: o.width ?? null,
      radius: o.radius ?? null, airport: field?.id ?? null, state: o.index < run.next ? 'done' : o.index === run.next ? 'next' : 'ahead' };
  }).filter(Boolean);
  return { id: m.id, name: m.name, route: [[origin.x, origin.z], ...objectives.map(o => [o.x, o.z])], objectives, next: run.next, total: m.objectives.length, finished: run.finished };
}

/**
 * What the readout points at during a mission: the next positioned objective as a destination-shaped record
 * ({ id, ident, name, x, z, mission: true, objective: true }), the destination field with its runway for a landing
 * objective, or null when nothing ahead has a position (a figure, a climb).
 */
export function missionNavTarget(run) {
  const scene = missionMapScene(run);
  if (!scene) return null;
  const ahead = run.mission.objectives.slice(run.next);
  const o = ahead.find(x => x.kind === 'land' || x.kind === 'divert' || positioned(x)) ?? null;
  if (!o) return null;
  if (o.kind === 'land') return navigationDestination({ mission: describeField(resolveAirport(o.airport, o.runway ?? undefined).field) });
  if (o.kind === 'divert') return navigationDestination({ mission: describeField(o.index === run.next && run.progress?.field ? run.progress.field : resolveAirport(o.airports[0]).field) });
  return { id: `objective-${o.index}`, ident: o.kind === 'airway' ? o.to : `${OBJECTIVE_IDENT[o.kind] ?? 'OBJ'} ${o.index + 1}`, name: o.name, x: o.x, z: o.z, heading: null, runway: null, threshold: null, mission: true, objective: true };
}
