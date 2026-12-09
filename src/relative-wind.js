// The wind as the pilot meets it: its speed, an arrow drawn nose-up pointing where the air is going (a headwind
// points down the screen at the pilot), and head / cross components for the aircraft's own heading.
import { windComponents, KNOT } from './wind.js';
import { measure, unitLabel } from './units.js';

export const CALM_WIND = 1 * KNOT;

/** windVelocity {x, z} (m/s) and heading (rad) → speed (m/s), arrow rotation (rad) or null when calm, components. */
export function relativeWind(windVelocity, heading) {
  const x = windVelocity?.x ?? 0, z = windVelocity?.z ?? 0, speed = Math.hypot(x, z);
  if (!(speed >= CALM_WIND)) return { speed, calm: true, arrow: null, headwind: 0, crosswind: 0 };
  const { headwind, crosswind } = windComponents({ x, z }, heading);
  return { speed, calm: false, arrow: Math.atan2(x, -z) - heading, headwind, crosswind };
}

/** "Head 8 · Cross 6 R", "Tail 4", "Cross 12 L" in the pilot's units (numbers only; the cell shows the unit). */
export function relativeWindText(w, units = 'aviation') {
  if (w.calm) return 'Calm';
  const h = measure('speed', Math.abs(w.headwind), units), c = measure('speed', Math.abs(w.crosswind), units);
  const parts = [h ? `${w.headwind > 0 ? 'Head' : 'Tail'} ${h}` : null, c ? `Cross ${c} ${w.crosswind > 0 ? 'R' : 'L'}` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Light';
}

/** Words for assistive technology: "Wind 12 kt, headwind 8, crosswind 6 from the right". */
export function relativeWindLabel(w, units = 'aviation') {
  if (w.calm) return 'Wind calm';
  const u = unitLabel('speed', units), h = measure('speed', Math.abs(w.headwind), units), c = measure('speed', Math.abs(w.crosswind), units);
  return `Wind ${measure('speed', w.speed, units)} ${u}${h ? `, ${w.headwind > 0 ? 'headwind' : 'tailwind'} ${h}` : ''}${c ? `, crosswind ${c} from the ${w.crosswind > 0 ? 'right' : 'left'}` : ''}`;
}
