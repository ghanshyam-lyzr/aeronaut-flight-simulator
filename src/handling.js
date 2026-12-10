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
  pushpull: 0.45, racer: 0.45, twin: 0.45, warbird: 0.4, jettrainer: 0.35, motorglider: 0.35, amphibian: 0.4, glider: 0.35, jet: 0.4, commuter: 0.35, fighter: 0.35, interceptor: 0.3,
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

/**
 * Weathervaning on the wheels, in rad/s of yaw per m/s of crosswind: the side force on the fin swings a rolling
 * aircraft's nose into the wind. Tailwheel types (fin far behind the main wheels) feel it most; long-wheelbase
 * tricycle jets least. Arcade tuning: a 15 kt crosswind yaws a biplane about 6°/s, a 737 about 1.3°/s.
 */
export const WEATHERVANE = Object.freeze({
  biplane: 0.014, bush: 0.012, motorglider: 0.012, amphibian: 0.006, glider: 0.008, aerobatic: 0.011, racer: 0.01, warbird: 0.01, ultralight: 0.009,
  trainer: 0.005, canard: 0.005, utility: 0.005, pushpull: 0.005, twin: 0.005, gyro: 0.005, jet: 0.004, jettrainer: 0.004,
  commuter: 0.004, fighter: 0.003, interceptor: 0.003, regional: 0.003, cityliner: 0.003, airliner: 0.003,
  cargo: 0.003, widebody: 0.0025,
});

/** A type's weathervane gain; helicopters have none. */
export function weathervane(type) {
  if (type.flight.rotorcraft) return 0;
  return type.flight.weathervane ?? WEATHERVANE[type.id] ?? 0.005;
}

// Above this wheel speed (m/s) the crosswind meets the fin at an ever smaller angle, so weathervaning tapers off.
export const WEATHERVANE_TAPER_SPEED = 12;

/**
 * Heading rate (rad/s) from the wind on the wheels. `windRight` is the wind's velocity component towards the
 * aircraft's right (m/s; positive when the wind blows from the left), so the nose turns into the wind. Like steering,
 * it builds up with wheel speed (a parked aircraft is held by its tyres), strongest from 3 to 12 m/s, then tapers.
 */
export function weathervaneRate(windRight, speed, gain) {
  return -gain * windRight * groundYawShape(speed);
}

/** How strongly an aerodynamic yaw acts on the wheels at a wheel speed: none parked, full from 3 to 12 m/s, then tapering. */
export function groundYawShape(speed) {
  const v = Math.max(0, speed);
  return Math.min(1, v / TAXI_STEER_SPEED, WEATHERVANE_TAPER_SPEED / v);
}

/**
 * Left-turning tendency of a single propeller on the takeoff roll, in rad/s at full power: engine torque, the
 * spiralling slipstream on the fin and P-factor yaw the nose left, so the pilot holds right rudder. Big radials
 * and racing engines swing hardest; twins, push-pull and jets have none. Arcade tuning.
 */
export const PROP_TORQUE = Object.freeze({
  warbird: 0.06, racer: 0.045, aerobatic: 0.04, bush: 0.03, biplane: 0.03, utility: 0.025, trainer: 0.015,
  canard: 0.012, motorglider: 0.01, ultralight: 0.01, gyro: 0.01,
});

/** A type's full-power prop yaw in rad/s; 0 for twins, jets and helicopters. */
export function propTorque(type) {
  if (type.flight.rotorcraft) return 0;
  return type.flight.propTorque ?? PROP_TORQUE[type.id] ?? 0;
}

/**
 * The same left-turning tendency in the air (rad/s, negative = left): P-factor and the slipstream are strongest at
 * high power and low airspeed, so a full-power climb-out drifts left while cruise and approach power do not. It grows
 * from 75% to full spool, is full up to 1.2 × the clean stall speed, then falls with (1.2 × stall / airspeed)⁴.
 */
export function propTorqueAirRate(spool, airspeed, stallSpeed, gain) {
  if (!gain || !(airspeed > 0)) return 0;
  return -gain * climbPower(spool) * Math.min(1, (1.2 * stallSpeed / airspeed) ** 4);
}

/** Share of climb power (0–1): none up to 75% spool (every type cruises at 72%), full at 100%. */
export function climbPower(spool) {
  return Math.min(1, Math.max(0, (spool - 0.75) / 0.25));
}

/** Heading rate (rad/s, negative = left) from the propeller at an engine spool (0–1) and wheel speed (m/s). */
export function propTorqueRate(spool, speed, gain) {
  return -gain * Math.max(0, spool) * groundYawShape(speed);
}

/** Wingspan in metres, for ground effect. Close to each type's real-world class; arcade tuning, not certified data. */
export const WINGSPAN = Object.freeze({
  ultralight: 10, gyro: 0, bush: 12, trainer: 11, aerobatic: 8, biplane: 9, canard: 8, utility: 16, pushpull: 12,
  racer: 8, warbird: 12, twin: 12, jettrainer: 9.4, motorglider: 18, glider: 15, amphibian: 15, jet: 14, commuter: 17, fighter: 10, interceptor: 13, cityliner: 28,
  regional: 26, airliner: 36, cargo: 40, widebody: 60,
});
// Within a quarter wingspan of the runway, the wing cushions up to this fraction of the sink it would otherwise settle to.
export const GROUND_EFFECT_CUSHION = 0.35;

/** A type's wingspan in metres (0 = no ground effect): helicopters and the rotor-lifted autogyro have none. */
export function wingspan(type) {
  if (type.flight.rotorcraft) return 0;
  return type.flight.wingspan ?? WINGSPAN[type.id] ?? 12;
}

/**
 * Ground effect: the target vertical speed (m/s) after the cushion of air under a wing `height` metres above the
 * ground. Sink is reduced smoothly from a quarter span up down to the wheels; a climb is unchanged.
 */
export function groundEffect(targetVerticalSpeed, height, span) {
  return targetVerticalSpeed >= 0 ? targetVerticalSpeed : targetVerticalSpeed * groundEffectFactor(height, span);
}

/** The fraction of sink left at `height` metres above the ground (1 clear of ground effect, 0.65 on the wheels). */
export function groundEffectFactor(height, span) {
  if (!(span > 0)) return 1;
  const near = Math.min(1, Math.max(0, 1 - height / (span * 0.25)));
  return 1 - GROUND_EFFECT_CUSHION * near * near;
}

/** Nose-up attitude (rad) that full back stick holds on the wheels once the elevator has full authority. */
export const ROTATION_PITCH = 0.12;
/** Lowest nose attitude (rad) a conventional aircraft leaves the runway with; a higher rotation is kept. */
export const LIFTOFF_PITCH = 0.10;

/**
 * Elevator authority on the wheels (0–1): the tail needs airflow to lift the nose, so it grows with dynamic
 * pressure, (airspeed / rotate speed)², reaching full authority at the speed the aircraft can rotate.
 */
export function rotationAuthority(airspeed, rotateSpeed) {
  if (!(rotateSpeed > 0)) return 1;
  const ratio = Math.max(0, airspeed) / rotateSpeed;
  return Math.min(1, ratio * ratio);
}

/**
 * Extra sink (m/s) per unit of extra load factor a level turn needs: a bank tilts the lift, so holding height takes
 * 1 / cos(bank) of it. Unless the pilot adds back pressure, a steep turn descends.
 */
export const TURN_SINK_PER_G = 3;

/**
 * Sink (m/s) of a conventional aircraft's banked turn with the nose held where it is: the existing gentle term plus
 * the lift a level turn would need. About 0.9 m/s at 30°, 1.9 at 45° and 3.8 at 60°; the cosine is floored so a
 * knife-edge never divides by zero.
 */
export function turnSink(bank) {
  const loadFactor = 1 / Math.max(0.2, Math.cos(bank));
  return Math.abs(Math.sin(bank)) * 0.9 + TURN_SINK_PER_G * (loadFactor - 1);
}

/** Vertical-speed change (m/s) per unit of extra lift a flap selection makes at the same speed and attitude. */
export const FLAP_BALLOON_GAIN = 6;
/** How fast (per second) a flap balloon or sink fades as the aircraft settles to its new configuration. */
export const FLAP_BALLOON_RATE = 0.5;

/** Lift available at a flap setting relative to clean, at the same speed: (clean stall / flapped stall)². */
export function flapLift(type, flaps) {
  const f = type.flight, clean = f.stallSpeed;
  if (!(clean > 0)) return 1;
  const ratio = clean / Math.max(1, clean - flaps * (f.flapStallGain ?? 0));
  return ratio * ratio;
}

/**
 * The vertical-speed kick (m/s) of moving the flaps from one setting to another in flight: extending them makes
 * extra lift, so the aircraft balloons upward unless the nose is lowered; retracting them sinks it.
 */
export function flapBalloon(type, from, to) {
  if (type.flight.rotorcraft || type.noFlaps) return 0;
  return FLAP_BALLOON_GAIN * (flapLift(type, to) - flapLift(type, from));
}

/** Yaw rate (rad/s) of a fully developed spin: about 2.9 s per turn. */
export const SPIN_RATE = 2.2;
/** Nose attitude (rad below the horizon) a developed spin settles to. */
export const SPIN_PITCH = -0.75;
/** A spin holds the airspeed at this fraction of the stall speed: the wing stays stalled until recovery. */
export const SPIN_SPEED = 0.85;

/**
 * Where a free-attitude aircraft's spin rate (rad/s, positive = right) is heading, and how fast (per second).
 * Entry: stalled with at least 60% rudder held. Pro-spin rudder keeps it going; opposite rudder recovers within about
 * a turn; neutral rudder lets it wind down slowly; flight assist recovers it quickly.
 */
export function spinTarget(spin, stalled, yaw, autopilot) {
  if (autopilot) return { target: 0, rate: 3 };
  const direction = Math.sign(spin);
  if (!direction) return stalled && Math.abs(yaw) >= 0.6 ? { target: Math.sign(yaw) * SPIN_RATE, rate: 1.2 } : { target: 0, rate: 0 };
  if (yaw * direction <= -0.3) return { target: 0, rate: 1.6 };
  if (yaw * direction >= 0.3 && stalled) return { target: direction * SPIN_RATE, rate: 1.2 };
  return { target: 0, rate: 0.35 };
}

/** The next spin rate after dt seconds; it ends (exactly 0) once it has wound down below 0.05 rad/s. */
export function stepSpin(spin, stalled, yaw, autopilot, dt) {
  const { target, rate } = spinTarget(spin, stalled, yaw, autopilot);
  const next = target + (spin - target) * Math.exp(-rate * dt);
  return target === 0 && Math.abs(next) < 0.05 ? 0 : next;
}

/** Seconds a gust's lift change lasts before the airspeed and attitude settle again. */
export const GUST_LIFT_TIME = 1.5;

/**
 * The vertical-speed kick (m/s) of a gust that raises the airspeed along the flight path by `airspeedChange` m/s:
 * lift goes with airspeed², so the load changes by 2 × change / airspeed g for about GUST_LIFT_TIME. Slow, light
 * aircraft bounce most; fast jets ride through. A falling gust (negative change) drops the aircraft.
 */
export function gustLift(airspeedChange, airspeed) {
  return 2 * 9.81 * airspeedChange / Math.max(10, airspeed) * GUST_LIFT_TIME;
}

/**
 * Translational lift: extra rotor lift (a fraction of hover lift) once a rotorcraft moves through clean air instead
 * of its own downwash. The Corvara V2's wing adds more on top. Arcade tuning.
 */
export const TRANSLATIONAL_LIFT = Object.freeze({ helicopter: 0.12, transport: 0.1, tandem: 0.1, tiltrotor: 0.3, airship: 0.08 });

/** A rotorcraft's translational-lift gain; fixed-wing types have none. */
export function translationalLift(type) {
  if (!type.flight.rotorcraft) return 0;
  return type.flight.translationalLift ?? TRANSLATIONAL_LIFT[type.id] ?? 0.1;
}

/** How much of the translational lift acts at a horizontal airspeed (m/s): none in the hover, smoothly full by 12 m/s (23 kt). */
export function translationalShare(airspeed) {
  const x = Math.min(1, Math.max(0, (airspeed - 4) / 8));
  return x * x * (3 - 2 * x);
}

/** Most of the rotor's lift a fully developed vortex ring state takes away. */
export const VORTEX_RING_LOSS = 0.3;

const smoothstep = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Vortex ring state: the share of rotor lift lost (0–VORTEX_RING_LOSS) when a powered rotor settles into its own
 * downwash. It needs all three: a descent building from 3 to 6 m/s, little horizontal airspeed (gone from 12 m/s),
 * and real power (collective from 30% to 70% of hover). Autorotation with the collective down never enters it;
 * forward speed or less collective flies out of it, and more collective does not.
 */
export function vortexRingLoss(descent, airspeed, collective, hoverCollective) {
  const sinking = smoothstep((descent - 3) / 3);
  const slow = 1 - smoothstep((airspeed - 5) / 7);
  const powered = smoothstep((collective / hoverCollective - 0.3) / 0.4);
  return VORTEX_RING_LOSS * sinking * slow * powered;
}

/** Control surfaces keep full authority down to this multiple of the stall speed (about approach speed). */
export const FULL_AUTHORITY_STALL = 1.3;
/** The least authority they keep in slow flight, near and below the stall. */
export const MIN_AUTHORITY = 0.35;

/**
 * Share of commanded rotation rate the control surfaces deliver at an airspeed: they work on dynamic pressure, so
 * near the stall the controls go mushy, (airspeed / (1.3 × stall))², floored at 35%. Full from approach speed up.
 */
export function controlAuthority(airspeed, stall) {
  if (!(stall > 0)) return 1;
  const ratio = Math.max(0, airspeed) / (FULL_AUTHORITY_STALL * stall);
  return Math.min(1, Math.max(MIN_AUTHORITY, ratio * ratio));
}

/**
 * Dihedral effect: rudder yaw makes the outer wing meet the air faster and at a higher angle, so a conventional
 * aircraft rolls into the yaw at this fraction of the rudder's yaw rate (bank per unit of yaw, airborne only).
 */
export const RUDDER_ROLL = 0.6;

/** Heading the nose swings away from an aileron roll, per unit of bank the ailerons add (adverse yaw). */
export const ADVERSE_YAW = 0.15;
/** Seconds over which directional stability swings the nose back (the offset fades as e^(−t / this)). */
export const ADVERSE_YAW_TIME = 1.5;

/**
 * One step of adverse yaw: the down-going aileron's extra drag kicks the nose away from the roll, and the fin then
 * weathervanes it back, so it is a brief wrong-way swing at roll entry, never a lasting heading change.
 * Returns the new offset and the heading change to apply this step.
 */
export function stepAdverseYaw(offset, aileronRoll, dt, airspeed = Infinity, stall = 0) {
  // Strongest in slow flight (high lift coefficient): full up to 1.3 × stall, then falling with (1.3 × stall / v)².
  const slow = stall > 0 && airspeed > 0 ? Math.min(1, (1.3 * stall / airspeed) ** 2) : 0;
  const kicked = offset - ADVERSE_YAW * slow * aileronRoll;
  const next = kicked * Math.exp(-dt / ADVERSE_YAW_TIME);
  return { offset: next, heading: next - offset };
}
