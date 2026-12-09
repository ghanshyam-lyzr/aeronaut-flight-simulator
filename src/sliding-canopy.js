import * as THREE from 'three';

/** Seconds for a bubble canopy to run fully open or closed. */
export const CANOPY_TRAVEL_TIME = 2;

/** A canopy stands open only when the aircraft is parked at idle on the ground: stopped, engine below 30% and intact. */
export function canopyOpen(state = {}) {
  return !!state.grounded && !state.crashed && (state.speed ?? 0) < 1 && (state.spool ?? state.throttle ?? 0) < 0.3;
}

/**
 * Moves a bubble canopy group aft along its rails (`slide` metres, lifting `lift` metres to clear the sills). A fresh
 * flight places it at once; otherwise it travels at a steady rate. Returns the new opening, 0 closed to 1 open.
 */
export function slideCanopy(canopy, position, state, dt, slide, lift = 0.05) {
  const target = canopyOpen(state) ? 1 : 0;
  const next = (state.flightTime ?? 1) < 0.05 ? target : position + THREE.MathUtils.clamp(target - position, -dt / CANOPY_TRAVEL_TIME, dt / CANOPY_TRAVEL_TIME);
  canopy.position.set(0, next * lift, next * slide);
  return next;
}
