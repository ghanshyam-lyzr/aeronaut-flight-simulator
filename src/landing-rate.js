// Landing rate: after a free-flight touchdown, the sink rate at contact and a plain grade against the aircraft's own
// touchdown limit (src/touchdown.js severity = sink / maxTouchdownSink), so every type is graded on its own terms.
import { formatMeasure, unitLabel } from './units.js';
import { localCoordinates } from './airports.js';

export const LANDING_GRADES = Object.freeze([
  { below: 0.2, label: 'Butter', tone: 'signal' },
  { below: 0.4, label: 'Smooth', tone: 'signal' },
  { below: 0.7, label: 'Firm', tone: 'neutral' },
  { below: Infinity, label: 'Hard', tone: 'caution' },
]);

export function landingGrade(severity) {
  const s = Number.isFinite(severity) ? Math.max(0, severity) : 1;
  return LANDING_GRADES.find(g => s < g.below);
}

/** "Touchdown 180 fpm · Smooth" (sink in the pilot's units; climb units, shown unsigned). */
export function landingReport(sink, severity, units = 'aviation') {
  const g = landingGrade(severity);
  return { text: `Touchdown ${formatMeasure('climb', Math.abs(sink), units)} ${unitLabel('climb', units)} · ${g.label}`, ...g };
}

const TAU = Math.PI * 2;
const angleBetween = (a, b) => Math.abs(((a - b) % TAU + TAU + Math.PI) % TAU - Math.PI);

/**
 * Where on a runway a touchdown at {x, z} with `heading` landed: the airport, the runway in use (the reciprocal when
 * landing the other way), metres past its threshold and metres right of its centreline (negative is left), or null
 * when the contact is not on any runway surface.
 */
export function runwayTouchdown(airports, position, heading) {
  for (const a of airports) {
    const l = localCoordinates(a, position.x, position.z);
    if (l.along < 0 || l.along > a.runwayLength || Math.abs(l.cross) > a.runwayWidth / 2) continue;
    const reverse = angleBetween(heading, a.heading) > Math.PI / 2;
    return { airport: a, runway: reverse ? a.reciprocal : a.runway, along: reverse ? a.runwayLength - l.along : l.along,
      cross: reverse ? -l.cross : l.cross, length: a.runwayLength };
  }
  return null;
}

/** "Runway 36 · 320 m past the threshold · on the centreline" / "· 4 m left of the centreline". */
export function runwayTouchdownText(t) {
  if (!t) return '';
  const off = Math.round(Math.abs(t.cross));
  return `Runway ${t.runway} · ${Math.round(t.along / 10) * 10} m past the threshold · ${off < 2 ? 'on the centreline' : `${off} m ${t.cross > 0 ? 'right' : 'left'} of the centreline`}`;
}
