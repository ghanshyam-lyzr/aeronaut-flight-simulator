import * as THREE from 'three';

/** Seconds for a bubble canopy to run fully open or closed. */
export const CANOPY_TRAVEL_TIME = 2;
/** Seconds for a cabin door to swing fully open or shut, and how far it swings, radians (about 70°). */
export const DOOR_SWING_TIME = 1.5, DOOR_SWING = 1.2;

/**
 * Canopies and cabin doors stand open only when the aircraft is parked at idle on the ground: stopped, engine below 30%
 * and intact. Off the ground they are always shut at once (an in-air start never shows one swinging closed).
 */
export function parkedAtIdle(state = {}) {
  return !!state.grounded && !state.crashed && (state.speed ?? 0) < 1 && (state.spool ?? state.throttle ?? 0) < 0.3;
}

/**
 * Moves a bubble canopy group aft along its rails (`slide` metres, lifting `lift` metres to clear the sills). A fresh
 * flight places it at once; otherwise it travels at a steady rate. Returns the new opening, 0 closed to 1 open.
 */
export function slideCanopy(canopy, position, state, dt, slide, lift = 0.05) {
  const target = parkedAtIdle(state) ? 1 : 0;
  const next = (state.flightTime ?? 1) < 0.05 || !state.grounded ? target : position + THREE.MathUtils.clamp(target - position, -dt / CANOPY_TRAVEL_TIME, dt / CANOPY_TRAVEL_TIME);
  canopy.position.set(0, next * lift, next * slide);
  return next;
}
export { parkedAtIdle as canopyOpen };

/** Swings a cabin door about its front hinge, outward on the `side` it hangs on. Returns the new opening, 0 shut to 1 open. */
export function swingDoor(door, position, state, dt, side) {
  const target = parkedAtIdle(state) ? 1 : 0;
  const next = (state.flightTime ?? 1) < 0.05 || !state.grounded ? target : position + THREE.MathUtils.clamp(target - position, -dt / DOOR_SWING_TIME, dt / DOOR_SWING_TIME);
  door.rotation.y = side * next * DOOR_SWING;
  return next;
}

/** Seconds for an airstair door to fold down or up, and how far it folds about its bottom hinge, radians (about 100°). */
export const AIRSTAIR_TIME = 2.5, AIRSTAIR_DROP = 1.75;

/** Folds a left-side airstair door outward and down about its bottom hinge (an axis along the fuselage). Returns 0 shut to 1 down. */
export function lowerAirstair(stair, position, state, dt) {
  const target = parkedAtIdle(state) ? 1 : 0;
  const next = (state.flightTime ?? 1) < 0.05 || !state.grounded ? target : position + THREE.MathUtils.clamp(target - position, -dt / AIRSTAIR_TIME, dt / AIRSTAIR_TIME);
  stair.rotation.z = next * AIRSTAIR_DROP;
  return next;
}
