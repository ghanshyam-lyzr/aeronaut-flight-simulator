/**
 * First-order body response, with stronger damping while unloading or opposing a rate.
 * Authority and acceleration keep the type's tuning; the old turn is arrested four times
 * faster. Integrate the exponential exactly so release distance does not depend on dt.
 */
export function angularResponse(current, target, response, dt) {
  const braking = current * target < 0 || Math.abs(target) < Math.abs(current);
  const rate = response * (braking ? 4 : 1);
  if (current * target < 0) {
    const stopTime = Math.log1p(Math.abs(current / target)) / rate;
    if (stopTime < dt) {
      // Brake only until the old rotation stops, then accelerate in the new direction.
      // Splitting here avoids a whole fast-response slice leaking into the reversal.
      const next = angularResponse(0, target, response, dt - stopTime);
      return { rate: next.rate, angle: current / rate + target * stopTime + next.angle };
    }
  }
  const change = -Math.expm1(-rate * dt);
  return {
    rate: current + (target - current) * change,
    angle: target * dt + (current - target) * change / rate,
  };
}

/** Displacement under dv/dt = response * (target - v), with a fixed target during this step. */
export function dampedDisplacement(current, target, response, dt) {
  return response ? target * dt + (current - target) * -Math.expm1(-response * dt) / response : current * dt;
}

/**
 * Fastest ground turn each fixed-wing type reaches while taxiing, in rad/s: light tailwheel and castering-nose types
 * pivot tightly on differential brakes, heavy jets swing a long wheelbase through wide turns. Arcade tuning.
 */
export const GROUND_TURN_RATE = Object.freeze({
  ultralight: 0.6, gyro: 0.5, bush: 0.5, trainer: 0.5, aerobatic: 0.5, biplane: 0.45, canard: 0.45, utility: 0.45,
  pushpull: 0.45, racer: 0.45, twin: 0.45, warbird: 0.4, motorglider: 0.35, jet: 0.4, commuter: 0.35, fighter: 0.35, interceptor: 0.3,
  cityliner: 0.3, regional: 0.3, airliner: 0.25, cargo: 0.25, widebody: 0.2,
});
// Wheel speed (m/s) at which nosewheel steering reaches its full taxi rate; standing still, the aircraft cannot pivot.
export const TAXI_STEER_SPEED = 3;
// Sideways tyre grip (m/s²): at speed, a turn's rate is capped so its lateral acceleration stays within it.
export const GROUND_GRIP = 4;

/** A type's full ground turn rate in rad/s; helicopters have none (they do not taxi on wheels). */
export function groundTurnRate(type) {
  if (type.flight.rotorcraft) return 0;
  return type.flight.groundTurnRate ?? GROUND_TURN_RATE[type.id] ?? 0.4;
}

/**
 * Heading rate (rad/s) on the wheels for a steering command (−1…1) at a wheel speed (m/s). Builds up from nothing at
 * a standstill to the type's taxi rate, then tapers at speed so the takeoff roll and rollout track straight.
 */
export function groundSteerRate(steer, speed, maxRate) {
  const v = Math.max(0, speed);
  if (!v || !maxRate) return 0;
  return steer * Math.min(maxRate * Math.min(1, v / TAXI_STEER_SPEED), GROUND_GRIP / v);
}
