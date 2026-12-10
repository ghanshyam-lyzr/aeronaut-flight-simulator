// How each class stalls: the warning before it (a horn in light aircraft, a stick shaker in jets), the buffet as the
// wing runs out of lift, and the wing drop at the stall itself: gentle and straight ahead in a Cessna-class trainer, a
// sharp roll off in a P-51-class warbird or a swept-wing jet. Like the atmosphere, it works between physics updates
// on the roll and pitch rates (which cross the WASM bridge), so both flight engines behave the same; the flight model's
// own stall (the nose drop, the spin) is untouched. Buffet and wing drop apply in realistic performance only; the
// warning always shows.
import { stallSpeed } from './stall.js';

/** Stall character per class: warning margin (× Vs), the warning device, buffet strength and wing-drop rate (rad/s²). */
export const STALL_CHARACTER = Object.freeze({
  gentle: Object.freeze({ warn: 1.12, device: 'horn', buffet: 0.25, drop: 0.35 }),
  sharp: Object.freeze({ warn: 1.12, device: 'horn', buffet: 0.5, drop: 3.6 }),
  canard: Object.freeze({ warn: 1.12, device: 'horn', buffet: 0.2, drop: 0 }),
  twin: Object.freeze({ warn: 1.12, device: 'horn', buffet: 0.4, drop: 1.1 }),
  swept: Object.freeze({ warn: 1.1, device: 'shaker', buffet: 0.6, drop: 2.4 }),
  fighter: Object.freeze({ warn: 1.1, device: 'shaker', buffet: 0.75, drop: 1.8 }),
});
/** Which character each type has (anything unlisted stalls gently). */
export const STALL_CLASS = Object.freeze({
  trainer: 'gentle', bush: 'gentle', biplane: 'gentle', ultralight: 'gentle', gyro: 'gentle', amphibian: 'gentle',
  motorglider: 'gentle', glider: 'gentle', aerobatic: 'sharp', racer: 'sharp', warbird: 'sharp', canard: 'canard',
  utility: 'twin', pushpull: 'twin', twin: 'twin', commuter: 'twin', cityliner: 'twin', cargo: 'twin',
  jet: 'swept', jettrainer: 'swept', regional: 'swept', airliner: 'swept', widebody: 'swept',
  fighter: 'fighter', interceptor: 'fighter',
});
/** Buffet starts this far above the stall (× Vs). */
export const BUFFET_FROM = 1.04;

export const stallCharacter = type => STALL_CHARACTER[STALL_CLASS[type.id] ?? 'gentle'];

const noise = (t, k) => Math.sin(t * 23 + k) * 0.6 + Math.sin(t * 37 + k * 1.7) * 0.4;

export class StallBehaviour {
  constructor() { this.reset(); }

  reset() { this.time = 0; this.warning = false; this.buffet = 0; this.dropSide = 0; this.margin = Infinity; this.events = []; }

  /**
   * Before a physics update of dt: the warning (always) and, when `realistic`, the buffet and wing drop. Returns the
   * state for the displays: { warning, device, buffet, stalled, margin }.
   */
  apply(flight, dt, realistic = true) {
    const s = flight.state, type = flight.type, c = stallCharacter(type);
    this.time += dt;
    const airborne = !s.grounded && !s.crashed && !type.flight.rotorcraft;
    const vs = stallSpeed(type, s.flaps, s);
    this.margin = airborne && vs > 0 ? s.speed / vs : Infinity;
    const warning = airborne && this.margin < c.warn;
    if (warning && !this.warning) this.events.push({ kind: 'warning', device: c.device });
    this.warning = warning;
    this.buffet = airborne ? Math.max(0, Math.min(1, (BUFFET_FROM - this.margin) / 0.12)) : 0;
    if (!s.stalled) this.dropSide = 0;
    if (realistic && airborne) {
      // Buffet: the airframe shakes as the flow separates, harder the deeper into it.
      if (this.buffet > 0) {
        flight.rollRate = (flight.rollRate ?? 0) + c.buffet * this.buffet * noise(this.time, 0.3) * dt * 9;
        flight.pitchRate = (flight.pitchRate ?? 0) + c.buffet * this.buffet * noise(this.time, 2.9) * dt * 5;
      }
      // Wing drop: one wing lets go first (the one already low, else the one the slip favours) and keeps rolling.
      if (s.stalled && c.drop > 0) {
        if (!this.dropSide) this.dropSide = Math.sign(s.bank || flight.yawRate || Math.sin(this.time * 7.3)) || 1;
        flight.rollRate = (flight.rollRate ?? 0) + this.dropSide * c.drop * dt;
      }
    }
    return this.snapshot(s);
  }

  snapshot(s = {}) {
    return { warning: this.warning, buffet: this.buffet, margin: this.margin, dropSide: this.dropSide, stalled: !!s.stalled };
  }
}
