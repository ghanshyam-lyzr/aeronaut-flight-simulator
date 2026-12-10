// The rotor regimes the helicopter flight display (src/hover-display.js) annunciates, from the flight state. Pure.
import { translationalShare, vortexRingLoss } from './handling.js';

/** Full scale of the hover vector (knots of drift at the ring). */
export const HOVER_SCALE_KT = 10;

/** The regimes the display annunciates, from the state: ETL share, VRS loss, and the drift in the cabin frame (m/s). */
export function rotorRegimes(state, type, wind = { x: 0, z: 0 }) {
  const v = state.velocity, airX = v.x - (wind.x ?? 0), airZ = v.z - (wind.z ?? 0), air = Math.hypot(airX, airZ);
  const f = type.flight, c = Math.cos(state.heading), h = Math.sin(state.heading);
  return {
    etl: translationalShare(air),
    vrs: vortexRingLoss(-v.y, air, state.spool, f.hoverCollective),
    // Ground drift: forward along the heading (+) and right (+).
    forward: v.x * h - v.z * c, right: v.x * c + v.z * h,
    torque: state.spool / f.hoverCollective,
  };
}
