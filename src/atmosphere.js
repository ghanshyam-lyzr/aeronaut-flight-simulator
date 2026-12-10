// The air you fly through: thermals under the cumulus, ridge lift on windward slopes, mountain waves above and rotor
// below the lee of a ridge, mechanical turbulence near the ground, and the wind falling off near the ground (shear)
// on an approach. It works on the flight state between physics updates, the way the wind's own gusts do: vertical air
// feeds `gustLift` (which the flight model adds to its vertical speed and fades over GUST_LIFT_TIME), shear changes
// airspeed, and turbulence kicks the roll and pitch rates. Both flight engines carry those fields across the WASM
// bridge, so the native and JS engines fly the same air and the flight model itself is untouched.
import { GUST_LIFT_TIME } from './handling.js';

/** Lift under a cloud: peak (m/s) and core radius as a share of the cloud's width. Stratus sheets make none. */
export const THERMAL = Object.freeze({ cumulus: Object.freeze({ strength: 2.6, radius: 0.1 }), towering: Object.freeze({ strength: 4.2, radius: 0.12 }) });
/** How much the weather lets the sun build thermals. */
export const WEATHER_LIFT = Object.freeze({ clear: 1, golden: 0.5, overcast: 0 });
/** Thermals fade out in the lowest metres above the ground (and stop at the cloud base). */
export const THERMAL_FLOOR = 120;
/** Ridge, lee and wave need at least this wind (m/s); a lee needs a ridge this much higher upwind (m). */
export const WAVE_WIND = 6, LEE_DROP = 220;
/** Shear: below this height above the ground the wind falls off towards the surface. */
export const SHEAR_HEIGHT = 150, SHEAR_SURFACE = 0.55;
/**
 * A microburst: a downdraft under a storm cell that spreads out along the ground. Flying through it at low level the
 * aircraft meets a headwind (airspeed rises), then the downdraft, then a tailwind (airspeed falls): the classic
 * approach accident. Outflow peaks at the burst's radius and fades above OUTFLOW_TOP.
 */
export const MICROBURST = Object.freeze({ radius: 900, outflow: 16, down: 8, outflowTop: 700 });
/** Reactive windshear warning: the F-factor (loss of climb performance, in g) above this, below WINDSHEAR_HEIGHT. */
export const WINDSHEAR_F = 0.105, WINDSHEAR_HEIGHT = 1500 * 0.3048;
/** Turbulence labels by intensity (0–1). */
export const TURBULENCE_LEVELS = Object.freeze([[0.12, 'Smooth'], [0.35, 'Light'], [0.65, 'Moderate'], [Infinity, 'Severe']]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The share of the wind left at `height` metres above the ground (a log-like profile under SHEAR_HEIGHT). */
export function windProfile(height) {
  if (height >= SHEAR_HEIGHT) return 1;
  return SHEAR_SURFACE + (1 - SHEAR_SURFACE) * Math.log1p(Math.max(0, height) / 10) / Math.log1p(SHEAR_HEIGHT / 10);
}

/** Vertical air (m/s) of one thermal at distance r: a rising core with a ring of sink around it. */
export function thermalLift(strength, radius, r) {
  const q = (r / radius) ** 2;
  return strength * (1 - q) * Math.exp(-q);
}

export const turbulenceLabel = level => TURBULENCE_LEVELS.find(([limit]) => level < limit)[1];

// Smooth, deterministic noise from a few incommensurate sines (−1..1).
const noise = (t, k) => (Math.sin(t * 1.7 + k) * 0.5 + Math.sin(t * 3.1 + k * 2.3) * 0.3 + Math.sin(t * 5.3 + k * 4.1) * 0.2);

export class Atmosphere {
  /**
   * `groundAt(x, z)` gives the terrain height; `thermals()` the clouds that feed thermals ({ x, z, base, width, kind });
   * `weather()` the weather preset ('clear', 'golden', 'overcast').
   */
  constructor({ groundAt = () => 0, thermals = () => [], weather = () => 'clear' } = {}) {
    this.groundAt = groundAt; this.thermals = thermals; this.weather = weather;
    this.enabled = true;
    this.time = 0;
    this.last = Atmosphere.still();
    this.profile = null;
    this.bursts = [];
    this.burstAlong = null;
    this.fFactor = 0;
    this.windshear = false;
    this.windshearHold = 0;
  }

  /** Places a microburst ({ x, z } and optionally radius, outflow, down) and returns it. */
  addMicroburst(burst) {
    const b = { ...MICROBURST, ...burst };
    this.bursts.push(b);
    return b;
  }

  clearMicrobursts() { this.bursts.length = 0; this.burstAlong = null; this.fFactor = 0; this.windshear = false; this.windshearHold = 0; }

  static still() { return Object.freeze({ lift: 0, turbulence: 0, kind: 'still', shear: 0, thermal: null }); }

  /** The air at a position, for a wind of velocity (x, z) m/s. */
  sample(position, wind) {
    const ground = this.groundAt(position.x, position.z), height = position.y - ground;
    const speed = Math.hypot(wind.x, wind.z);
    let lift = 0, turbulence = 0, kind = 'still', best = 0, thermal = null;
    // Thermals under the clouds, strongest in sunshine; a ring of sink around each.
    const sun = WEATHER_LIFT[this.weather()] ?? 1;
    if (sun > 0) {
      for (const c of this.thermals()) {
        const spec = THERMAL[c.kind]; if (!spec) continue;
        const radius = c.width * spec.radius, r = Math.hypot(position.x - c.x, position.z - c.z);
        if (r > radius * 3) continue;
        const w = thermalLift(spec.strength * sun, radius, r) * smooth(0, THERMAL_FLOOR, height) * (position.y < c.base ? 1 : 0);
        lift += w;
        turbulence += Math.min(0.35, Math.abs(w) * 0.06 + (r > radius * 0.8 && r < radius * 2 ? 0.12 * sun : 0));
        if (Math.abs(w) > Math.abs(best)) { best = w; thermal = { x: c.x, z: c.z, radius, strength: spec.strength * sun }; }
      }
      if (best > 0.4) kind = 'thermal'; else if (best < -0.25) kind = 'sink';
    }
    if (speed > 0.5) {
      const dx = wind.x / speed, dz = wind.z / speed;
      // Ridge lift: the wind meets rising ground and is pushed up the slope.
      const slope = (this.groundAt(position.x + dx * 300, position.z + dz * 300) - this.groundAt(position.x - dx * 300, position.z - dz * 300)) / 600;
      if (slope > 0.04 && height < 700) {
        const w = speed * Math.min(slope, 0.5) * 1.1 * (1 - smooth(300, 700, height));
        lift += w; if (w > 0.6 && w > Math.abs(best)) { kind = 'ridge'; best = w; }
      }
      // The lee of a ridge: rotor and sink below its crest, standing waves above it.
      if (speed > WAVE_WIND) {
        // Rotor sits close behind the crest; the waves stand in the lee for many kilometres downwind.
        const upwind = d => this.groundAt(position.x - dx * d, position.z - dz * d);
        const crest = Math.max(upwind(900), upwind(1800)), far = Math.max(crest, upwind(3000), upwind(4500), upwind(6000));
        const strength = clamp((speed - WAVE_WIND) / 10, 0, 1.2);
        if (crest - ground > LEE_DROP || far - ground > LEE_DROP) {
          if (crest - ground > LEE_DROP && position.y < crest + 150) {
            const w = -speed * 0.18 * strength;
            lift += w; turbulence += 0.35 + 0.5 * strength;
            if (Math.abs(w) >= Math.abs(best) * 0.5) { kind = 'rotor'; best = w; }
          } else if (far - ground > LEE_DROP && position.y > far + 500) {
            const along = position.x * dx + position.z * dz, wavelength = Math.max(2500, speed * 240);
            const w = speed * 0.22 * strength * Math.sin(along / wavelength * Math.PI * 2);
            lift += w; if (Math.abs(w) > 0.6 && Math.abs(w) > Math.abs(best)) { kind = w > 0 ? 'wave' : 'sink'; best = w; }
          }
        }
      }
      // Mechanical turbulence in a strong wind near the ground.
      turbulence += speed / 28 * (1 - smooth(100, 450, height));
    }
    // Microbursts: a downdraft core and a radial outflow near the ground.
    const outflow = { x: 0, z: 0 };
    for (const b of this.bursts) {
      const dx = position.x - b.x, dz = position.z - b.z, r = Math.hypot(dx, dz), q = r / b.radius;
      if (q > 3) continue;
      const down = -b.down * Math.exp(-q * q) * smooth(0, 120, height);
      const u = b.outflow * q * Math.exp(0.5 * (1 - q * q)) * (1 - smooth(b.outflowTop * 0.4, b.outflowTop, height));
      if (r > 1) { outflow.x += u * dx / r; outflow.z += u * dz / r; }
      lift += down;
      turbulence += 0.3 * Math.exp(-q * q) + 0.15 * Math.min(1, Math.abs(u) / b.outflow);
      if (Math.abs(down) > 1 || Math.abs(u) > 3) kind = 'microburst';
    }
    // Shear: how fast the headwind changes with height (m/s per m), felt when climbing or descending through it.
    const shear = speed * (windProfile(height + 1) - windProfile(height));
    if (shear > 0.012 && kind === 'still') kind = 'shear';
    return { lift, turbulence: clamp(turbulence, 0, 1), kind, shear, height, thermal, outflow };
  }

  /**
   * Moves the air into the flight state before a physics update of dt: vertical air into gustLift (steady lift w settles
   * to a gustLift of w), the shear's loss or gain of headwind into airspeed, and turbulence into the roll and pitch
   * rates. Returns the sample.
   */
  apply(flight, dt) {
    const s = flight.state;
    if (!this.enabled || s.crashed || s.grounded || !(dt > 0)) { this.profile = null; this.burstAlong = null; this.fFactor = 0; this.windshear = false; this.windshearHold = 0; this.last = Atmosphere.still(); return this.last; }
    this.time += dt;
    const w = s.windVelocity ?? { x: 0, z: 0 }, sample = this.sample(s.position, w);
    const bumps = sample.turbulence;
    const vertical = sample.lift + bumps * 2.2 * noise(this.time, 0.7);
    s.gustLift += vertical * dt / GUST_LIFT_TIME;
    // Shear: climbing or descending through the wind's profile changes the wind along the nose, and the airspeed by
    // the opposite amount (descending out of a headwind loses airspeed). Turning changes nothing here.
    const factor = windProfile(sample.height), along = w.x * Math.sin(s.heading) - w.z * Math.cos(s.heading);
    if (this.profile !== null) s.speed = Math.max(0, s.speed - along * (factor - this.profile));
    this.profile = factor;
    // Microburst outflow: a growing tailwind costs airspeed, a growing headwind adds it (the wind the model does not
    // carry). The F-factor (tailwind growth over g, plus downdraft over airspeed) drives the windshear warning.
    const out = sample.outflow ?? { x: 0, z: 0 }, burst = out.x * Math.sin(s.heading) - out.z * Math.cos(s.heading);
    const change = this.burstAlong === null ? 0 : burst - this.burstAlong;
    this.burstAlong = burst;
    s.speed = Math.max(0, s.speed - change);
    const f = change / dt / 9.81 - Math.min(0, sample.lift) / Math.max(30, s.speed);
    this.fFactor += (f - this.fFactor) * Math.min(1, dt / 1.2);
    const alert = this.fFactor > WINDSHEAR_F && sample.height < WINDSHEAR_HEIGHT;
    this.windshearHold = alert ? 5 : Math.max(0, this.windshearHold - dt);
    this.windshear = this.windshearHold > 0;
    if (bumps > 0.02 && !flight.type.flight.rotorcraft) {
      flight.rollRate = (flight.rollRate ?? 0) + bumps * 0.9 * noise(this.time, 2.1) * dt * 6;
      flight.pitchRate = (flight.pitchRate ?? 0) + bumps * 0.25 * noise(this.time, 4.4) * dt * 6;
    }
    this.last = Object.freeze({ ...sample, vertical });
    return this.last;
  }

  /** The thermals the weather allows, for the navigation display: { x, z, radius, strength }. */
  thermalMarks() {
    const sun = WEATHER_LIFT[this.weather()] ?? 1;
    if (!(sun > 0)) return [];
    return this.thermals().filter(c => THERMAL[c.kind]).map(c => ({ x: c.x, z: c.z, base: c.base, radius: c.width * THERMAL[c.kind].radius, strength: THERMAL[c.kind].strength * sun }));
  }

  snapshot() {
    return Object.freeze({ enabled: this.enabled, ...this.last, label: turbulenceLabel(this.last.turbulence), fFactor: this.fFactor, windshear: this.windshear,
      bursts: this.bursts.map(b => ({ ...b })) });
  }
}
