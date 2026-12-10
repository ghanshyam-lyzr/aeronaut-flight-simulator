// Aircraft systems and failures: fuel that burns with engine power, engine failure (commanded, random, or fuel
// exhaustion), stuck flaps, a restart procedure, and the glide range that matters once the engine stops. Like the
// autopilot, it works at the input level: a failed engine holds the throttle lever at idle, so both flight engines
// behave identically and the flight model is untouched.

/** Usable fuel per type (hours at cruise power), so endurance is believable without per-tank detail. */
export const ENDURANCE_HOURS = Object.freeze({
  ultralight: 2, gyro: 2.5, motorglider: 4, glider: 10, amphibian: 5, trainer: 4.5, bush: 5, biplane: 2.5, aerobatic: 2, racer: 2, canard: 5,
  utility: 6, pushpull: 5, twin: 5, warbird: 2.5, commuter: 5, jet: 4, cityliner: 5, regional: 5, airliner: 6,
  widebody: 12, cargo: 8, fighter: 1.5, interceptor: 1.2, helicopter: 2.5, transport: 3, tandem: 3, tiltrotor: 3, jettrainer: 2, airship: 30,
});
/** Best glide ratio per type (distance per height), the basis of the glide range ring. */
export const GLIDE_RATIO = Object.freeze({
  motorglider: 19, glider: 40, amphibian: 8, ultralight: 7, gyro: 3, trainer: 9, bush: 8, biplane: 7, aerobatic: 8, racer: 10, canard: 11,
  utility: 9, pushpull: 10, twin: 10, warbird: 9, commuter: 13, jet: 15, cityliner: 15, regional: 16, airliner: 17,
  widebody: 18, cargo: 15, fighter: 8, interceptor: 7, helicopter: 4, transport: 4, tandem: 4, tiltrotor: 5, jettrainer: 12, airship: 3,
});
/**
 * Engines per type as their lateral arms (−1 the left wingtip side, +1 the right): one engine sits on the centreline.
 * A dead engine off the centreline leaves the live ones yawing the aircraft towards it (asymmetric thrust).
 * Rotorcraft count as one engine (their engines drive one rotor system) and the push-pull twin has no asymmetry.
 */
export const ENGINES = Object.freeze({
  jet: [-0.45, 0.45], airliner: [-1, 1], commuter: [-1, 1], regional: [-0.45, 0.45], widebody: [-1, 1],
  cityliner: [-1, -0.5, 0.5, 1], cargo: [-1, -0.5, 0.5, 1], pushpull: [0, 0], interceptor: [-0.3, 0.3], twin: [-1, 1],
});
/** Yaw input per unit of unbalanced thrust (at full spool, one wing engine of a twin out): the rudder needed to hold it. */
export const ASYMMETRIC_YAW = 0.32;
/** Seconds the restart procedure takes once started, and the most spool that counts as idle. */
export const RESTART_TIME = 8;
/** Seconds the battery carries the avionics after the alternator fails. */
export const BATTERY_SECONDS = 120;
/** Fuel fraction below which the low-fuel caution comes on. */
export const LOW_FUEL = 0.1;
/** A failed attitude gyro drifts (rad/s in bank, in pitch) up to a limit; the cross-check flags it past ATT_FLAG. */
export const GYRO_DRIFT = Object.freeze({ bank: 1.6 * Math.PI / 180, pitch: 0.45 * Math.PI / 180, maxBank: 40 * Math.PI / 180, maxPitch: 12 * Math.PI / 180 });
export const ATT_FLAG = 6 * Math.PI / 180;
const CRUISE = 0.72;

export const engineArms = type => (type.flight?.rotorcraft ? null : ENGINES[type.id]) ?? [0];
export const engineCount = type => engineArms(type).length;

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
    this.failures = { engine: false, flaps: false, electrical: false, attitude: false };
    this.battery = BATTERY_SECONDS;
    this.gyro = { bank: 0, pitch: 0, sense: 1 };
    this.lowFuelWarned = false;
    this.cause = '';
    this.restart = null;
    this.events = [];
    this.random = null;
    // Per-engine failures (index from the left); `failures.engine` is true once every engine has stopped.
    this.engineCount = 1;
    this.dead = [false];
    this.lever = null;
    this.pilotYaw = 0;
    this.asymmetry = 0;
  }

  /** Sizes the engine list for a type (call on aircraft change; keeps failures when the count is unchanged). */
  configure(type) {
    const n = engineCount(type);
    if (n !== this.engineCount) { this.engineCount = n; this.dead = Array(n).fill(false); }
    return this;
  }

  get deadEngines() { return this.dead.filter(Boolean).length; }
  /** Some but not all engines out: the aircraft still has power, asymmetric on a wing-engined type. */
  get partialFailure() { return !this.failures.engine && this.deadEngines > 0; }

  /** Fails one engine (index from the left, 0-based). The last one to stop is a full engine failure. */
  failEngine(index, cause = 'failure') {
    if (!(index >= 0 && index < this.engineCount) || this.dead[index] || this.failures.engine) return false;
    if (this.engineCount === 1) return this.fail('engine', cause);
    this.dead[index] = true;
    if (this.dead.every(Boolean)) { this.dead.fill(true); return this.fail('engine', cause); }
    this.restart = null;
    this.events.push({ system: 'engine', engine: index + 1, cause: `engine-${index + 1}` });
    return true;
  }

  get engineFailed() { return this.failures.engine; }
  get anyFailure() { return Object.values(this.failures).some(Boolean) || this.deadEngines > 0; }
  /** The avionics have power: the alternator works, or the battery still carries them. */
  get powered() { return !this.failures.electrical || this.battery > 0; }
  get lowFuel() { return this.fuel < LOW_FUEL; }
  /** The attitude gyro's error has grown enough for the cross-check to flag it. */
  get attitudeFlagged() { return this.failures.attitude && Math.max(Math.abs(this.gyro.bank), Math.abs(this.gyro.pitch)) > ATT_FLAG; }

  /** The attitude the displays show: the truth, plus a failed gyro's drift. */
  indicatedAttitude(state) { return { bank: state.bank + this.gyro.bank, pitch: state.pitch + this.gyro.pitch }; }

  fail(system, cause = 'failure') {
    if (!(system in this.failures) || this.failures[system]) return false;
    this.failures[system] = true;
    if (system === 'engine') { this.cause = cause; this.restart = null; this.dead.fill(true); }
    if (system === 'attitude') this.gyro.sense = Math.random() < 0.5 ? -1 : 1;
    this.events.push({ system, cause });
    return true;
  }

  /** Arms a random failure some time in the next `withinSeconds` (deterministic when given a seed). */
  armRandom(withinSeconds = 120, seed = Math.random()) {
    this.random = { at: 10 + seed * Math.max(0, withinSeconds - 10), system: seed < 0.6 ? 'engine' : seed < 0.75 ? 'flaps' : seed < 0.88 ? 'electrical' : 'attitude', pick: (seed * 7.31) % 1, elapsed: 0 };
  }

  /** Starts the restart procedure; it succeeds after RESTART_TIME seconds if fuel remains. */
  beginRestart() {
    if (!this.deadEngines || this.restart) return false;
    this.restart = { elapsed: 0 };
    this.events.push({ system: 'engine', cause: 'restart-started' });
    return true;
  }

  /** Fixes everything and refuels (a reset of the failure, as on the ground). */
  repair() { const fuel = this.fuel, n = this.engineCount; this.reset(); this.fuel = Math.max(fuel, 0); this.engineCount = n; this.dead = Array(n).fill(false); this.lowFuelWarned = this.lowFuel; }

  /**
   * Advances fuel, the random failure and the restart by dt, and returns the inputs the aircraft actually gets:
   * with the engine failed, the throttle lever is driven to idle whatever the pilot (or autothrottle) asks.
   */
  step(state, type, dt, inputs = {}) {
    this.configure(type);
    if (!state.crashed) this.fuel = Math.max(0, this.fuel - (this.failures.engine ? 0 : burnRate(type, state.spool)) * dt);
    if (this.fuel <= 0 && !this.failures.engine) this.fail('engine', 'fuel');
    if (this.random) {
      this.random.elapsed += dt;
      if (this.random.elapsed >= this.random.at) {
        // On a multi-engine type a random engine failure takes one engine (the seed picks which).
        if (this.random.system === 'engine' && this.engineCount > 1) this.failEngine(Math.min(this.engineCount - 1, Math.floor(this.random.pick * this.engineCount)), 'random');
        else this.fail(this.random.system, 'random');
        this.random = null;
      }
    }
    if (this.restart) {
      this.restart.elapsed += dt;
      if (this.restart.elapsed >= RESTART_TIME) {
        this.restart = null;
        if (this.fuel > 0) { this.failures.engine = false; this.cause = ''; this.dead.fill(false); this.lever = null; this.events.push({ system: 'engine', cause: 'restarted' }); }
        else this.events.push({ system: 'engine', cause: 'restart-failed' });
      }
    }
    // The battery runs down while the alternator is out; a gyro off its vacuum or power wanders away from the truth.
    if (this.failures.electrical && this.battery > 0) {
      this.battery = Math.max(0, this.battery - dt);
      if (this.battery === 0) this.events.push({ system: 'electrical', cause: 'battery-flat' });
    }
    if (this.failures.attitude) {
      this.gyro.bank = Math.max(-GYRO_DRIFT.maxBank, Math.min(GYRO_DRIFT.maxBank, this.gyro.bank + this.gyro.sense * GYRO_DRIFT.bank * dt));
      this.gyro.pitch = Math.max(-GYRO_DRIFT.maxPitch, Math.min(GYRO_DRIFT.maxPitch, this.gyro.pitch + GYRO_DRIFT.pitch * dt));
    }
    if (this.lowFuel && !this.lowFuelWarned && !this.failures.engine) { this.lowFuelWarned = true; this.events.push({ system: 'fuel', cause: 'low-fuel' }); }
    this.pilotYaw = Number(inputs.yaw) || 0;
    this.asymmetry = 0;
    // A rotorcraft keeps its collective: its failed engine leaves the rotor windmilling (state.engineOut,
    // src/helicopter-flight.js) and the pilot flies the autorotation; the hover assist cannot hold it.
    if (type.flight?.rotorcraft) {
      const out = this.failures.engine;
      if (out && !state.engineOut) state.autopilot = false;
      state.engineOut = out;
      return inputs;
    }
    if (this.failures.engine) return { ...inputs, throttle: -1 };
    if (!this.deadEngines || type.flight?.rotorcraft) { this.lever = null; return inputs; }
    // Some engines out: the lever still moves, but only the live engines' share of it makes thrust, and the live ones
    // off the centreline yaw the aircraft towards the dead side until rudder holds it.
    const arms = engineArms(type), live = arms.filter((_, i) => !this.dead[i]);
    const rate = type.flight?.throttleRate ?? 0.5;
    this.lever = Math.min(1, Math.max(0, (this.lever ?? state.throttle) + (Number(inputs.throttle) || 0) * rate * dt));
    const effective = this.lever * live.length / arms.length;
    this.asymmetry = -live.reduce((sum, arm) => sum + arm, 0) / arms.length * Math.max(0, state.spool) * ASYMMETRIC_YAW;
    return { ...inputs, throttle: Math.min(1, Math.max(-1, (effective - state.throttle) * 6)),
      yaw: Math.min(1, Math.max(-1, this.pilotYaw + this.asymmetry)) };
  }

  /** Whether the flap lever may move. */
  flapsWork() { return !this.failures.flaps; }

  snapshot() {
    return Object.freeze({ fuel: this.fuel, failures: { ...this.failures }, cause: this.cause, restarting: !!this.restart,
      engines: this.dead.map(dead => ({ failed: dead })), powered: this.powered, battery: this.battery, lowFuel: this.lowFuel,
      attitudeFlagged: this.attitudeFlagged, gyro: { bank: this.gyro.bank, pitch: this.gyro.pitch }, lever: this.lever, asymmetry: this.asymmetry,
      restartProgress: this.restart ? this.restart.elapsed / RESTART_TIME : 0, randomArmed: !!this.random });
  }
}
