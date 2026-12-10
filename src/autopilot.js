// A flight-director autopilot for the fixed-wing fleet. It flies the aircraft the way a pilot does: it reads the state
// and produces stick, rudder and throttle inputs for FlightController.update, so it works identically on the
// JavaScript and WebAssembly engines and never reaches into the flight model.
//
// Lateral modes:  HDG  holds the selected heading.
//                 NAV  steers to the selected destination (direct-to), then holds the last bearing overhead.
//                 LOC  (APR) intercepts and tracks the selected runway's localizer (extended centreline).
// Vertical modes: ALT  holds (or captures) the selected altitude.
//                 V/S  climbs or descends at the selected rate, then captures the selected altitude.
//                 G/S  (APR) captures the 3° glide path from below and flies it down to 200 ft, then hands over.
// Autothrottle:   SPD  holds the selected airspeed with the throttle.
// Units inside: metres, m/s and radians. The panel (src/autopilot-panel.js) shows feet, ft/min and knots.

import { climbCapacity } from './performance.js';

export const FEET = 0.3048;
export const KNOT = 1852 / 3600;
export const FPM = FEET / 60;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = a => ((a % TAU) + TAU) % TAU;
const angleError = (target, current) => Math.atan2(Math.sin(target - current), Math.cos(target - current));

/** Most bank the autopilot uses (rad), within the type's own limit. */
export const AP_MAX_BANK = 25 * Math.PI / 180;
/** Fastest climb or descent the ALT mode uses on its own (m/s, 1,500 ft/min). */
export const AP_MAX_VS = 1500 * FPM;
/** The glide path's angle (rad) and how far past the threshold it meets the runway (m). */
export const GLIDESLOPE = 3 * Math.PI / 180;
export const AIM_POINT = 300;
/** APR hands the aircraft back to the pilot at this height above the runway (m, 200 ft). */
export const APR_MINIMUMS = 200 * FEET;
/** Full-scale ILS deviations (rad), as the needles show them: localizer ±2.5°, glide slope ±0.7°. */
export const LOC_FULL_SCALE = 2.5 * Math.PI / 180;
export const GS_FULL_SCALE = 0.7 * Math.PI / 180;

/**
 * Where an aircraft is relative to a runway's approach: distance along the centreline (negative before the aim
 * point), signed cross-track distance (positive right of the centreline), the glide-path height for a point at that
 * distance and the angular deviations the ILS needles show (positive = aircraft right of / above the path).
 */
export function approachGeometry(position, runway, wheelOffset = 0) {
  const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading), rx = Math.cos(runway.heading), rz = Math.sin(runway.heading);
  const ax = runway.x + fx * AIM_POINT, az = runway.z + fz * AIM_POINT;
  const dx = position.x - ax, dz = position.z - az;
  const along = dx * fx + dz * fz, cross = dx * rx + dz * rz, distance = Math.max(1, -along);
  const pathHeight = runway.elevation + wheelOffset + Math.tan(GLIDESLOPE) * Math.max(0, -along);
  const height = position.y - runway.elevation - wheelOffset;
  return { along, cross, distance, pathHeight, height,
    localizer: Math.atan2(cross, distance), glideslope: Math.atan2(height, distance) - GLIDESLOPE };
}

/** A pilot input beyond this on pitch or roll takes over from the autopilot. */
export const AP_OVERRIDE = 0.2;

/** Whether a type can use the autopilot: every fixed-wing aircraft; helicopters have hover hold instead. */
export function autopilotAvailable(type) {
  return !type.flight.rotorcraft;
}

/** Bearing (rad, true, clockwise from north) from a position to a point: north is −z, east is +x. */
export function bearingTo(from, to) {
  return wrap(Math.atan2(to.x - from.x, -(to.z - from.z)));
}

export class Autopilot {
  constructor() { this.reset(); }

  reset() {
    this.engaged = false;
    this.lateral = 'HDG';
    this.vertical = 'ALT';
    this.autothrottle = false;
    this.targets = { heading: 0, altitude: 0, verticalSpeed: 0, speed: 0 };
    this.destination = null;
    this.runway = null;
    this.glideslopeArmed = false;
    this.lastEvent = '';
    // Flight director: the bank and pitch (rad) the autopilot is commanding, for the PFD's command bars.
    this.director = null;
    this.pitchIntegral = 0;
    this.throttleIntegral = 0;
  }

  /** Engages on the current heading and altitude (rounded to 100 ft), holding the current speed. */
  engage(flight) {
    const s = flight.state;
    if (!autopilotAvailable(flight.type) || s.grounded || s.crashed) { this.lastEvent = 'unavailable'; return false; }
    if (s.autopilot) flight.toggleAutopilot();
    this.engaged = true;
    this.lateral = this.lateral === 'NAV' && this.destination ? 'NAV' : 'HDG';
    this.vertical = 'ALT';
    this.targets.heading = s.heading;
    this.targets.altitude = Math.round(s.position.y / FEET / 100) * 100 * FEET;
    this.targets.verticalSpeed = 0;
    if (!this.autothrottle) this.targets.speed = s.speed;
    this.pitchIntegral = 0;
    this.throttleIntegral = 0;
    this.lastEvent = 'engaged';
    return true;
  }

  disengage(reason = 'off') {
    if (!this.engaged && !this.autothrottle) return;
    this.director = null;
    this.engaged = false;
    this.autothrottle = false;
    this.lastEvent = reason;
  }

  toggle(flight) { return this.engaged ? (this.disengage('off'), false) : this.engage(flight); }

  setLateral(mode) { if (mode === 'NAV' && !this.destination) return false; this.lateral = mode; if (mode !== 'LOC') this.glideslopeArmed = false; return true; }

  /** V/S from the current rate (rounded to 100 ft/min), or ALT on the current target. */
  setVertical(mode, flight) {
    this.glideslopeArmed = this.glideslopeArmed && mode !== 'GS';
    if (mode === 'VS' && flight) this.targets.verticalSpeed = Math.round(flight.state.verticalSpeed / FPM / 100) * 100 * FPM;
    this.vertical = mode;
    this.pitchIntegral = 0;
    return true;
  }

  toggleAutothrottle(flight) {
    this.autothrottle = !this.autothrottle;
    if (this.autothrottle && flight) this.targets.speed = Math.round(flight.state.speed / KNOT) * KNOT;
    this.throttleIntegral = 0;
    return this.autothrottle;
  }

  /** The runway APR flies: { x, z, heading, elevation, name, approachSpeed } of the selected runway's threshold. */
  setRunway(runway) { this.runway = runway ? { ...runway } : null; if (!runway && this.lateral === 'LOC') { this.lateral = 'HDG'; this.glideslopeArmed = false; if (this.vertical === 'GS') this.vertical = 'ALT'; } }

  /** APR: track the localizer now and arm the glide slope; the autothrottle slows to the approach speed. */
  setApproach(flight) {
    if (!this.runway) return false;
    if (!this.engaged && !this.engage(flight)) return false;
    this.lateral = 'LOC';
    this.glideslopeArmed = this.vertical !== 'GS';
    if (this.autothrottle && this.runway.approachSpeed) this.targets.speed = this.runway.approachSpeed;
    this.lastEvent = 'approach';
    return true;
  }

  setDestination(point) { this.destination = point ? { x: point.x, z: point.z, name: point.name ?? '' } : null; if (!point && this.lateral === 'NAV') this.lateral = 'HDG'; }

  /** The heading the lateral mode is steering to (rad). */
  steering(state) {
    if (this.lateral === 'LOC' && this.runway) {
      const g = approachGeometry(state.position, this.runway);
      // Intercept at up to 30°, easing onto the centreline as the cross-track error shrinks.
      return wrap(this.runway.heading - clamp(g.cross / Math.max(250, g.distance * 0.12), -0.52, 0.52));
    }
    if (this.lateral === 'NAV' && this.destination) {
      const d = Math.hypot(this.destination.x - state.position.x, this.destination.z - state.position.z);
      // Overhead, keep the last bearing rather than circling the point.
      if (d > 600) this.navHeading = bearingTo(state.position, this.destination);
      return this.navHeading ?? state.heading;
    }
    return this.targets.heading;
  }

  /** The vertical speed (m/s) the vertical mode wants now; V/S hands over to ALT as the target altitude nears. */
  verticalTarget(state, wheelOffset = 0, groundSpeed = state.speed) {
    if (this.runway && (this.vertical === 'GS' || this.glideslopeArmed)) {
      const g = approachGeometry(state.position, this.runway, wheelOffset);
      // Armed: hold the vertical mode until the path comes down to meet the aircraft (within 8 m), before the aim point.
      if (this.glideslopeArmed && g.along < 0 && Math.abs(state.position.y - g.pathHeight) < 8) { this.glideslopeArmed = false; this.vertical = 'GS'; this.lastEvent = 'glideslope'; }
      if (this.vertical === 'GS') return clamp(-Math.tan(GLIDESLOPE) * groundSpeed + (g.pathHeight - state.position.y) * 0.25, -AP_MAX_VS, AP_MAX_VS * 0.5);
    }
    const error = this.targets.altitude - state.position.y;
    if (this.vertical === 'VS') {
      const rate = this.targets.verticalSpeed;
      // Capture: when the selected rate would reach the target within ~6 s, or it points away from it no more.
      if (rate * error > 0 && Math.abs(error) < Math.max(15, Math.abs(rate) * 6)) { this.vertical = 'ALT'; this.lastEvent = 'captured'; }
      else return rate;
    }
    return clamp(error * 0.12, -AP_MAX_VS, AP_MAX_VS);
  }

  /**
   * Inputs for one physics slice. A pilot stick input beyond AP_OVERRIDE disengages the autopilot (and returns the
   * pilot's inputs); a throttle input disengages the autothrottle only. Grounded, crashed or stalled: off.
   */
  command(flight, dt, pilot = {}) {
    const s = flight.state, f = flight.type.flight;
    if (!this.engaged && !this.autothrottle) return pilot;
    if (s.crashed || s.grounded || s.stalled || !autopilotAvailable(flight.type)) { this.disengage(s.stalled ? 'stall' : 'off'); return pilot; }
    if (this.engaged && (Math.abs(pilot.pitch ?? 0) > AP_OVERRIDE || Math.abs(pilot.roll ?? 0) > AP_OVERRIDE)) {
      this.engaged = false; this.director = null; this.lastEvent = 'override'; return pilot;
    }
    if (this.autothrottle && Math.abs(pilot.throttle ?? 0) > 0.05) { this.autothrottle = false; this.lastEvent = 'throttle'; }
    const out = { ...pilot };
    if (this.engaged) {
      // Lateral: bank towards the steering heading, then roll at a gentle rate to that bank.
      const maxBank = Math.min(AP_MAX_BANK, f.bankLimit > 0 ? f.bankLimit * 0.8 : AP_MAX_BANK);
      const bankTarget = clamp(angleError(this.steering(s), s.heading) * 2.5, -maxBank, maxBank);
      const rollRate = clamp((bankTarget - s.bank) * 1.6, -0.25, 0.25) - (flight.rollRate ?? 0) * 0.15;
      out.roll = clamp(rollRate / f.rollRate, -1, 1);
      out.yaw = 0;
      // Vertical: an attitude for the wanted vertical speed, trimmed by an integrator for sink terms, then a pitch rate.
      const wheel = flight.type.groundClearance ?? 2.8;
      if (this.runway && this.vertical === 'GS' && approachGeometry(s.position, this.runway, wheel).height < APR_MINIMUMS) {
        this.disengage('minimums');
        return pilot;
      }
      // Never ask for more climb than the type can sustain (src/performance.js): a trainer climbs 730 ft/min, not 1,500.
      const speed = Math.max(s.speed, 20), wanted = Math.min(this.verticalTarget(s, wheel, s.speed * Math.cos(s.pitch)), climbCapacity(flight.type, s.spool));
      this.pitchIntegral = clamp(this.pitchIntegral + (wanted - s.verticalSpeed) / speed * 0.5 * dt, -0.12, 0.12);
      const pitchTarget = clamp(Math.asin(clamp(wanted / speed, -0.4, 0.4)) + this.pitchIntegral, -0.2, 0.25);
      const pitchRate = clamp((pitchTarget - s.pitch) * 1.5 + (wanted - s.verticalSpeed) / speed * 0.6, -0.1, 0.1);
      out.pitch = clamp(pitchRate / f.pitchRate, -1, 1);
      this.director = { bank: bankTarget, pitch: pitchTarget };
    }
    if (this.autothrottle) {
      // Throttle is a lever-rate input: steer the lever towards the setting the speed error asks for.
      const error = this.targets.speed - s.speed;
      this.throttleIntegral = clamp(this.throttleIntegral + error * 0.004 * dt, -0.4, 0.4);
      // Feed-forward: the lever whose thrust balances the drag terms at the target speed (src/flight.js speed model).
      const drag = s.flaps * f.flapDrag + (s.gearDown ? f.gearDrag : 0) + Math.abs(Math.sin(s.bank)) * f.bankDrag
        + Math.max(0, Math.sin(s.pitch)) * f.climbDrag - Math.max(0, -Math.sin(s.pitch)) * f.diveGain;
      const balance = (this.targets.speed - f.idleSpeed + drag) / f.thrustSpeed;
      const lever = clamp(balance + error * 0.03 + this.throttleIntegral, 0, 1);
      out.throttle = clamp((lever - s.throttle) * 3, -1, 1);
    }
    return out;
  }

  /** A frozen summary for the panel and tests. */
  snapshot(state) {
    return Object.freeze({ engaged: this.engaged, lateral: this.lateral, vertical: this.vertical, autothrottle: this.autothrottle,
      targets: { ...this.targets }, destination: this.destination ? { ...this.destination } : null, runway: this.runway ? { ...this.runway } : null,
      glideslopeArmed: this.glideslopeArmed,
      steering: state ? this.steering(state) : null, lastEvent: this.lastEvent });
  }
}
