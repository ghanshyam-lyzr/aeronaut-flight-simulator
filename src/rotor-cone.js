import * as THREE from 'three';

/** Blade droop at rest and coning at full rotor speed with hover collective, radians (about 2.6° and 3.4°). */
export const BLADE_DROOP = 0.045, BLADE_CONE = 0.06;
const clamp = THREE.MathUtils.clamp;

/**
 * The flap angle a main-rotor blade settles at: long blades sag at rest, straighten as centrifugal force builds with rotor
 * speed, and cone upward with the lift collective asks for (more collective, more coning). A crashed rotor sags.
 */
export function bladeCone(state = {}, collective = 0, hoverCollective = 0.6) {
  if (state.crashed) return -BLADE_DROOP;
  const rpm = clamp(state.rotorSpeed ?? 1, 0, 1), load = clamp(collective / hoverCollective, 0, 1.4);
  return rpm * rpm * BLADE_CONE * load - (1 - rpm) ** 2 * BLADE_DROOP;
}

/**
 * Flaps every blade group (each turned to its azimuth about Y) about its own root: with Euler XYZ, rotation.z acts in
 * the blade's frame before the azimuth turn. A fresh flight places the blades at once; otherwise they ease there.
 */
export function createBladeCone(blades, hoverCollective) {
  let angle = 0, started = false;
  return {
    update(dt, collective, state = {}) {
      const target = bladeCone(state, collective, hoverCollective);
      angle = !started || (state.flightTime ?? 1) < 0.05 ? target : THREE.MathUtils.lerp(angle, target, 1 - Math.exp(-5 * dt));
      started = true;
      for (const blade of blades) blade.rotation.z = angle;
    },
    get angle() { return angle; },
  };
}
