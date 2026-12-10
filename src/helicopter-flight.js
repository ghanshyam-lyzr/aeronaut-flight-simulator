import { Vector3, MathUtils } from 'three';
import { angularResponse, translationalLift, translationalShare, vortexRingLoss } from './handling.js';

const { clamp, lerp } = MathUtils;
const mix = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const g = 9.81, tau = 2 * Math.PI;
const up = new Vector3(), local = new Vector3(), air = new Vector3();
const angleError = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Rotor and fuselage drag on the velocity through the air (m/s²), the same law for translation and for wind.
const dragRate = (x, z) => 0.08 + Math.hypot(x, z) * 0.0012;

/**
 * Autorotation. Air flowing up through a descending disc drives the rotor: it reaches flight RPM from this descent
 * rate (m/s), so a rotor with the collective at idle keeps turning in a descent instead of running down.
 */
export const AUTOROTATION_INFLOW = 6;
/**
 * Below half the hover collective, a windmilling disc brakes the descent like a parachute (per second, scaled by
 * RPM²): a steady autorotation settles near 8.5 m/s (about 1,700 fpm) instead of falling freely.
 */
export const AUTOROTATION_DRAG = 0.354;
/**
 * With the engine out (state.engineOut), the rotor is a windmill the pilot flies: its RPM is driven by the air through
 * the disc and spent by blade pitch, and the disc lifts from that air. AUTOROTATION_THRUST is the inflow (m/s) that
 * holds the aircraft up at flight RPM; FORWARD_INFLOW the share of horizontal airspeed that reaches the disc as fresh
 * air (why a forward autorotation descends slower than a vertical one).
 */
export const AUTOROTATION_THRUST = 8, FORWARD_INFLOW = 0.3;
export const ROTOR_ENERGY = Object.freeze({ drive: 0.06, load: 0.08, friction: 0.05, max: 1.1 });

/** The air flowing up through a disc (m/s) with axis `up`, for the air velocity (ground velocity minus wind). */
export function discInflow(airX, airY, airZ, up) {
  return Math.max(0, -(airX * up.x + airY * up.y + airZ * up.z) + FORWARD_INFLOW * Math.hypot(airX, airZ));
}

/** Rotor RPM's rate of change (1/s) with the engine out: driven by the inflow, loaded by the collective. */
export function rotorEnergyRate(inflow, spool, hoverCollective, rpm) {
  const e = ROTOR_ENERGY;
  return e.drive * Math.min(1.6, inflow / AUTOROTATION_INFLOW) - e.load * Math.max(0, spool) / hoverCollective * rpm * rpm - e.friction * rpm;
}

/** The rotor RPM (0–1) a descent at verticalSpeed m/s drives in the air; none on the ground or climbing. */
export function windmillSpeed(verticalSpeed, grounded) {
  return grounded ? 0 : clamp(-verticalSpeed / AUTOROTATION_INFLOW, 0, 1);
}

/** How much of the parachute braking acts at a collective (spool): all at idle, none from half the hover setting. */
export function autorotationShare(spool, hoverCollective) {
  return clamp(1 - spool / (0.5 * hoverCollective), 0, 1);
}

/**
 * Rotor lift and world-space momentum: no minimum airspeed or fixed-wing turn/lift terms. state.velocity is the
 * ground velocity; drag acts on the velocity through the air (ground velocity minus the wind), so a level disc
 * drifts downwind, and state.speed is the airspeed. Hover hold keeps its ground-fixed point by leaning into the wind.
 */
export function stepHelicopter(flight, dt, controls) {
  const s = flight.state, f = flight.type.flight, v = s.velocity;
  flight.previousVelocity.copy(v);
  const w = flight.advanceWind(dt);
  s.flightTime += dt;
  s.gearDown = true;
  s.flaps = 0;
  s.stalled = s.afterburner = false;
  s.throttle = clamp(s.throttle + controls.throttle * dt * f.throttleRate, 0, 1);

  const translation = 1 + translationalLift(flight.type) * translationalShare(Math.hypot(v.x - w.x, v.z - w.z));
  let pitchTarget, rollTarget, yawTarget;
  if (s.autopilot) {
    // Brake into the captured hover point. Desired acceleration is rotated into the cabin frame.
    // Wind feed-forward: the tilt that cancels the wind's drag at the hold point (zero in calm air).
    const windDrag = w.x || w.z ? dragRate(w.x, w.z) : 0;
    const ax = clamp((flight.holdPosition.x - s.position.x) * 0.18 - v.x * 0.85 - w.x * windDrag, -3, 3);
    const az = clamp((flight.holdPosition.z - s.position.z) * 0.18 - v.z * 0.85 - w.z * windDrag, -3, 3);
    const c = Math.cos(s.heading), h = Math.sin(s.heading);
    local.set(c * ax + h * az, 0, -h * ax + c * az);
    pitchTarget = (Math.atan2(local.z, g) - s.pitch) * 3;
    rollTarget = (Math.atan2(local.x, g) - s.bank) * 3;
    yawTarget = clamp(angleError(flight.holdHeading, s.heading) * 1.5, -f.yawRate, f.yawRate);
    const verticalAcceleration = clamp((flight.holdAltitude - s.position.y) * 0.36 - v.y * 0.95, -3, 3);
    // Feed-forward: the extra lift of translation (and of the wind over a held hover) needs less collective.
    const collective = f.hoverCollective * (1 + verticalAcceleration / g) / translation;
    // Lead the slower rotor's lift response, but move the lever continuously from its
    // current setting. Engaging assist must not snap collective by tens of percent.
    const target = clamp(collective + (collective - s.spool) / f.collectiveResponse, 0.2, 0.9);
    s.throttle += clamp(target - s.throttle, -2 * f.throttleRate * dt, 2 * f.throttleRate * dt);
  } else {
    // Blend disc stability continuously: a small held cyclic produces a small tilt,
    // full cyclic retains authority. Translation still needs time or counter-cyclic to stop.
    const level = f.levelRate ?? 1.6;
    pitchTarget = controls.pitch * f.pitchRate - s.pitch * level * (1 - Math.abs(controls.pitch));
    rollTarget = controls.roll * f.rollRate - s.bank * level * (1 - Math.abs(controls.roll));
    yawTarget = controls.yaw * f.yawRate;
  }
  // Assist keeps its existing 3/s attitude servo, with a damped rate handover.
  const pitchLimit = s.autopilot ? 1.8 : f.pitchRate, rollLimit = s.autopilot ? 1.8 : f.rollRate;
  const pitch = angularResponse(flight.pitchRate, clamp(pitchTarget, -pitchLimit, pitchLimit), s.autopilot ? 12 : f.pitchResponse, dt);
  const roll = angularResponse(flight.rollRate, clamp(rollTarget, -rollLimit, rollLimit), s.autopilot ? 12 : f.rollResponse, dt);
  const yaw = angularResponse(flight.yawRate, yawTarget, f.yawResponse ?? 6, dt);
  flight.pitchRate = pitch.rate; flight.rollRate = roll.rate; flight.yawRate = yaw.rate;
  s.pitch += pitch.angle;
  s.bank += roll.angle;
  s.pitch = clamp(s.pitch, ...f.pitchLimits);
  s.bank = clamp(s.bank, -f.bankLimit, f.bankLimit);
  if (!s.grounded) s.heading = (s.heading + yaw.angle + tau) % tau;
  flight.setQuaternion();
  Object.assign(s.bodyRates, { pitch: flight.pitchRate, roll: flight.rollRate, yaw: flight.yawRate });
  s.spool = mix(s.spool, s.throttle, f.collectiveResponse, dt);
  // A governed rotor stays at flight RPM above idle. Collective changes blade pitch, not RPM. At idle, a descent
  // still drives the rotor (autorotation), so lowering the collective in flight never strands it without RPM.
  up.set(0, 1, 0).applyQuaternion(s.quaternion);
  const engineOut = !!s.engineOut;
  const inflow = engineOut ? discInflow(v.x - w.x, v.y, v.z - w.z, up) : 0;
  if (engineOut) {
    // No governor: the rotor keeps what the air gives it and the collective spends.
    s.rotorSpeed = s.grounded ? Math.max(0, s.rotorSpeed - f.rotorSpinDown * 0.35 * dt)
      : clamp(s.rotorSpeed + rotorEnergyRate(inflow, s.spool, f.hoverCollective, s.rotorSpeed) * dt, 0, ROTOR_ENERGY.max);
  } else {
    const rotorTarget = Math.max(s.throttle > 0.02 ? 1 : 0, windmillSpeed(v.y, s.grounded));
    s.rotorSpeed = mix(s.rotorSpeed, rotorTarget, rotorTarget >= s.rotorSpeed ? f.rotorSpinUp : f.rotorSpinDown, dt);
  }
  // Modest tilt compensation keeps every helicopter accessible while translating.
  // A powered rotor sinking straight down into its own downwash loses lift (vortex ring state).
  const vortexRing = vortexRingLoss(-v.y, Math.hypot(v.x - w.x, v.z - w.z), s.spool, f.hoverCollective);
  const lift = g * s.spool / f.hoverCollective * s.rotorSpeed ** 2 / Math.max(0.6, up.y) * (1 - vortexRing);
  // Moving through clean air (translational lift; the tiltrotor's wing too) lifts the aircraft, never pushes it:
  // accelerating out of the hover climbs unless the collective comes down.
  const extraLift = g * s.spool / f.hoverCollective * s.rotorSpeed ** 2 * (translation - 1);
  const ground = flight.groundAt(s.position.x, s.position.z) + f.groundClearance;
  if (s.grounded) {
    v.set(0, 0, 0);
    s.speed = s.verticalSpeed = 0;
    s.gForce = 1;
    s.pitch = s.bank = 0;
    flight.pitchRate = flight.rollRate = flight.yawRate = 0;
    s.bodyRates.pitch = s.bodyRates.roll = s.bodyRates.yaw = 0;
    up.set(0, 1, 0);
    s.position.y = ground;
    flight.setQuaternion();
    if (lift > g + 0.15) {
      s.grounded = false;
      s.position.y += 0.02;
    } else return;
  }

  const airX = v.x - w.x, airZ = v.z - w.z, drag = dragRate(airX, airZ);
  v.x += (up.x * lift - airX * drag) * dt;
  v.z += (up.z * lift - airZ * drag) * dt;
  if (engineOut) {
    // The windmilling disc lifts along its axis from the air through it; it, not a damping term, brakes the descent.
    const windmill = g * s.rotorSpeed ** 2 * inflow / AUTOROTATION_THRUST;
    v.x += up.x * windmill * dt; v.z += up.z * windmill * dt;
    v.y += (up.y * (lift + windmill) + extraLift - g) * dt;
  } else {
    const parachute = AUTOROTATION_DRAG * s.rotorSpeed ** 2 * autorotationShare(s.spool, f.hoverCollective) * Math.max(0, -v.y);
    v.y += (up.y * lift + extraLift - g - v.y * 0.8 + parachute) * dt;
  }
  s.position.addScaledVector(v, dt);
  s.distance += Math.hypot(v.x, v.z) * dt;
  s.speed = air.copy(v).sub(w).length(); // true airspeed, including sideways/backwards/vertical flight
  s.verticalSpeed = v.y;
  flight.acceleration.copy(v).sub(flight.previousVelocity).divideScalar(dt);
  flight.acceleration.y += g;
  s.gForce = flight.acceleration.dot(up) / g;

  const surface = flight.groundAt(s.position.x, s.position.z) + f.groundClearance;
  if (s.position.y <= surface) {
    const penetration = surface - s.position.y;
    s.position.y = surface;
    flight.recordTouchdown();
    // Skids or wheels: sample the corners of the type's footprint (the Laret H4's skids by default).
    // The footprint follows the cabin's heading, not the world's east/north axes.
    const [halfWidth, halfLength] = f.footprint ?? [1.2, 1.2];
    const c = Math.cos(s.heading), h = Math.sin(s.heading);
    const contacts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => flight.groundAt(
      s.position.x + x * halfWidth * c - z * halfLength * h,
      s.position.z + x * halfWidth * h + z * halfLength * c));
    const levelGround = Math.max(...contacts) - Math.min(...contacts) < 0.8;
    const water = flight.heightAt(s.position.x, s.position.z) <= 10.2;
    const gentle = !water && levelGround && penetration < 0.3 && Math.abs(v.y) < f.maxTouchdownSink
      && Math.hypot(v.x, v.z) < f.maxTouchdownSpeed && Math.abs(s.bank) < 0.22 && Math.abs(s.pitch) < 0.22;
    s.grounded = gentle;
    s.crashed = !gentle;
    s.crashReason = gentle ? '' : water ? 'Water collision' : 'Hard landing';
    s.autopilot = false;
    s.speed = s.verticalSpeed = 0;
    s.gForce = gentle ? 1 : s.gForce;
    v.set(0, 0, 0);
  }
}
