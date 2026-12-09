import * as THREE from 'three';

/** Default taildragger nose-up angle at rest on the ground, radians (about 10°). */
export const TAIL_SIT = 0.175;
const X_AXIS = new THREE.Vector3(1, 0, 0), clamp = THREE.MathUtils.clamp;

/**
 * Target ground attitude for a taildragger: the full sit at taxi speeds, the tail lifting between about 40% and 75% of
 * rotation speed on a takeoff roll (and settling back through the same band on a landing roll), level in the air.
 */
export function tailSit(type, state, angle = TAIL_SIT) {
  if (!state.grounded || state.crashed) return 0;
  const r = type.flight.rotateSpeed;
  return angle * clamp((r * 0.75 - (state.speed ?? 0)) / (r * 0.35), 0, 1);
}

/** Tailwheel centre height that touches the runway only at the sit: main axle height, both radii and the axle-to-tailwheel arm. */
export function sitTailwheelY(axleY, mainRadius, tailRadius, arm, angle = TAIL_SIT) {
  return axleY + (tailRadius - mainRadius + arm * Math.sin(angle)) / Math.cos(angle);
}

/**
 * Hangs a built airframe inside a root the flight state positions, and turns it about the main axle line (y, z) on the
 * ground, so the sit never touches the flight attitude. `root` replaces the airframe as the model's group.
 */
export function mountTailSit(airframe, axleY, axleZ, angle = TAIL_SIT) {
  const root = new THREE.Group(); root.name = airframe.name; airframe.name = 'airframe'; root.add(airframe);
  const axle = new THREE.Vector3(0, axleY, axleZ), turned = new THREE.Vector3();
  let sit = 0;
  return {
    root, angle,
    get sit() { return sit; },
    update(dt, type, state) {
      const target = tailSit(type, state, angle);
      sit = (state.flightTime ?? 1) < 0.05 ? target : THREE.MathUtils.lerp(sit, target, 1 - Math.exp(-4 * dt));
      airframe.rotation.x = sit;
      turned.copy(axle).applyAxisAngle(X_AXIS, sit); airframe.position.subVectors(axle, turned);
    },
  };
}
