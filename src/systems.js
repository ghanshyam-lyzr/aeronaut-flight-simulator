// Aircraft systems and failures: fuel that burns with engine power, engine failure (commanded, random, or fuel
// exhaustion), stuck flaps, a restart procedure, and the glide range that matters once the engine stops. Like the
// autopilot, it works at the input level: a failed engine holds the throttle lever at idle, so both flight engines
// behave identically and the flight model is untouched.

/** Usable fuel per type (hours at cruise power), so endurance is believable without per-tank detail. */
export const ENDURANCE_HOURS = Object.freeze({
  ultralight: 2, gyro: 2.5, motorglider: 4, trainer: 4.5, bush: 5, biplane: 2.5, aerobatic: 2, racer: 2, canard: 5,
  utility: 6, pushpull: 5, twin: 5, warbird: 2.5, commuter: 5, jet: 4, cityliner: 5, regional: 5, airliner: 6,
  widebody: 12, cargo: 8, fighter: 1.5, interceptor: 1.2, helicopter: 2.5, transport: 3, tandem: 3, tiltrotor: 3, jettrainer: 2,
});
/** Best glide ratio per type (distance per height), the basis of the glide range ring. */
export const GLIDE_RATIO = Object.freeze({
  motorglider: 19, ultralight: 7, gyro: 3, trainer: 9, bush: 8, biplane: 7, aerobatic: 8, racer: 10, canard: 11,
  utility: 9, pushpull: 10, twin: 10, warbird: 9, commuter: 13, jet: 15, cityliner: 15, regional: 16, airliner: 17,
  widebody: 18, cargo: 15, fighter: 8, interceptor: 7, helicopter: 4, transport: 4, tandem: 4, tiltrotor: 5, jettrainer: 12,
});
/** Seconds the restart procedure takes once started, and the most spool that counts as idle. */
export const RESTART_TIME = 8;
const CRUISE = 0.72;

export const enduranceHours = type => type.flight?.enduranceHours ?? ENDURANCE_HOURS[type.id] ?? 4;
export const glideRatio = type => type.flight?.glideRatio ?? GLIDE_RATIO[type.id] ?? 10;

/** Distance (m) a type can glide from a height above the ground (m), engine out, in still air. */
export function glideRange(type, height) {
  return Math.max(0, height) * glideRatio(type);
}

/** Fuel fraction burned per second at a spool (0–1): idle burns a fifth of cruise, full power about 1.6×. */
export function burnRate(type, spool) {
  const perSecondAtCruise = 1 / (enduranceHours(type) * 3600);
  return perSecondAtCruise * (0.2 + 0.8 * Math.max(0, spool) / CRUISE);
}

export class Systems {
  constructor() { this.reset(); }

  /** Full tanks, everything working. */
  reset() {
    this.fuel = 1;
    this.failures = { engine: false, flaps: false };
    this.cause = '';
    this.restart = null;
    this.events = [];
    this.random = null;
  }

  get engineFailed() { return this.failures.engine; }
  get anyFailure() { return this.failures.engine || this.failures.flaps; }

  fail(system, cause = 'failure') {
    if (!(system in this.failures) || this.failures[system]) return false;
    this.failures[system] = true;
    if (system === 'engine') { this.cause = cause; this.restart = null; }
    this.events.push({ system, cause });
    return true;
  }

  /** Arms a random failure some time in the next `withinSeconds` (deterministic when given a seed). */
  armRandom(withinSeconds = 120, seed = Math.random()) {
    this.random = { at: 10 + seed * Math.max(0, withinSeconds - 10), system: seed < 0.75 ? 'engine' : 'flaps', elapsed: 0 };
  }

  /** Starts the restart procedure; it succeeds after RESTART_TIME seconds if fuel remains. */
  beginRestart() {
    if (!this.failures.engine || this.restart) return false;
    this.restart = { elapsed: 0 };
    this.events.push({ system: 'engine', cause: 'restart-started' });
    return true;
  }

  /** Fixes everything and refuels (a reset of the failure, as on the ground). */
  repair() { const fuel = this.fuel; this.reset(); this.fuel = Math.max(fuel, 0); }

  /**
   * Advances fuel, the random failure and the restart by dt, and returns the inputs the aircraft actually gets:
   * with the engine failed, the throttle lever is driven to idle whatever the pilot (or autothrottle) asks.
   */
  step(state, type, dt, inputs = {}) {
    if (!state.crashed) this.fuel = Math.max(0, this.fuel - (this.failures.engine ? 0 : burnRate(type, state.spool)) * dt);
    if (this.fuel <= 0 && !this.failures.engine) this.fail('engine', 'fuel');
    if (this.random) {
      this.random.elapsed += dt;
      if (this.random.elapsed >= this.random.at) { this.fail(this.random.system, 'random'); this.random = null; }
    }
    if (this.restart) {
      this.restart.elapsed += dt;
      if (this.restart.elapsed >= RESTART_TIME) {
        this.restart = null;
        if (this.fuel > 0) { this.failures.engine = false; this.cause = ''; this.events.push({ system: 'engine', cause: 'restarted' }); }
        else this.events.push({ system: 'engine', cause: 'restart-failed' });
      }
    }
    if (!this.failures.engine) return inputs;
    return { ...inputs, throttle: -1 };
  }

  /** Whether the flap lever may move. */
  flapsWork() { return !this.failures.flaps; }

  snapshot() {
    return Object.freeze({ fuel: this.fuel, failures: { ...this.failures }, cause: this.cause, restarting: !!this.restart,
      restartProgress: this.restart ? this.restart.elapsed / RESTART_TIME : 0, randomArmed: !!this.random });
  }
}
