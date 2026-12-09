// The IMC overcast's geometry, free of the DOM and three.js so the flight tests can use it (see src/imc.js).
import { FEET } from './autopilot.js';

/** The overcast's base and tops above the field (m): breaking out at 400 ft, tops about 3,300 ft. */
export const IMC_BASE = 400 * FEET;
export const IMC_TOPS = 3300 * FEET;
/** Metres over which the veil fades in and out at the base and the tops. */
const EDGE = 25;

/** How deep inside the layer an altitude is (0 outside, 1 well inside), easing over EDGE at both boundaries. */
export function cloudDepth(altitude, base, tops) {
  if (altitude <= base || altitude >= tops) return 0;
  return Math.min(1, (altitude - base) / EDGE, (tops - altitude) / EDGE);
}
