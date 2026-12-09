// Landing rate: after a free-flight touchdown, the sink rate at contact and a plain grade against the aircraft's own
// touchdown limit (src/touchdown.js severity = sink / maxTouchdownSink), so every type is graded on its own terms.
import { formatMeasure, unitLabel } from './units.js';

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
