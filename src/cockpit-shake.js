// Cockpit shake: the small motions of the pilot's head that make a cockpit feel alive. An engine's vibration grows
// with power (pistons shake more than turbines, reheat more again), the runway rumbles under the wheels, a stall or
// a high angle of attack buffets the airframe, gusts bump it, a rotor beats at its own slow rate, and the shake
// fades out when the flight stands still. The result is a camera offset (metres, in the eye's own axes) and a roll
// (radians), applied on top of the cockpit camera in main.js; every amplitude is small enough never to hide the panel.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Largest motions, metres and radians: a stall buffet moves the eye about 3 cm and rolls it under half a degree. */
export const SHAKE_LIMITS = Object.freeze({ offset: 0.03, roll: 0.008 });

/** How much each engine kind vibrates at full power, as a fraction of the stall buffet. */
export const ENGINE_SHAKE = Object.freeze({ piston: 0.22, aeroprop: 0.24, turboprop: 0.14, turbofan: 0.07, airliner: 0.05, regional: 0.06, widebody: 0.04, cityliner: 0.06, fighter: 0.1, rotor: 0.3, electric: 0.03 });

/**
 * The amplitudes (0…1 of the limits) each source contributes for a flight state, so they can be tested apart from
 * the noise: engine, runway, buffet (stall and high angle of attack), gusts and rotor beat.
 */
export function shakeSources(state = {}, type = {}) {
  const flight = type.flight ?? {}, rotorcraft = !!flight.rotorcraft;
  const spool = clamp(Number(state.spool) || 0, 0, 1), speed = Math.max(0, Number(state.speed) || 0);
  const engineKind = rotorcraft ? 'rotor' : (type.engine ?? 'piston'), base = ENGINE_SHAKE[engineKind] ?? 0.1;
  const engine = state.crashed ? 0 : base * (0.25 + 0.75 * spool) * (state.afterburner ? 2.2 : 1);
  // Rumble on the ground grows with speed up to about 40 m/s, then the wheels skim.
  const runway = state.grounded && !state.crashed ? clamp(speed / 40, 0, 1) * 0.55 : 0;
  const stall = flight.stallSpeed ?? 0, buffetFrom = stall * 1.15, buffetTo = stall * 0.9;
  const nearStall = !rotorcraft && !state.grounded && stall > 0 ? clamp((buffetFrom - speed) / Math.max(1e-6, buffetFrom - buffetTo), 0, 1) : 0;
  const buffet = state.crashed ? 0 : Math.max(state.stalled ? 1 : 0, nearStall * 0.7);
  const gust = clamp(Math.abs(Number(state.gustLift) || 0) / 4, 0, 1) * 0.45;
  const rotor = rotorcraft ? clamp(Number(state.rotorSpeed) || 0, 0, 1.2) * 0.35 : 0;
  return { engine: clamp(engine, 0, 1), runway, buffet, gust, rotor };
}

/** Sums of incommensurate sines: smooth, deterministic, never repeating within a flight. */
function noise(t, seed) {
  return (Math.sin(t * 17.3 + seed) * 0.45 + Math.sin(t * 29.7 + seed * 1.7) * 0.3 + Math.sin(t * 43.1 + seed * 2.9) * 0.15 + Math.sin(t * 7.9 + seed * 0.4) * 0.1);
}
function slowNoise(t, seed) { return Math.sin(t * 5.3 + seed) * 0.5 + Math.sin(t * 8.7 + seed * 1.3) * 0.3 + Math.sin(t * 13.1 + seed * 2.1) * 0.2; }

/** Tracks the shake over a flight; `update(state, type, dt)` returns the eye offset and roll for this frame. */
export class CockpitShake {
  constructor() { this.time = 0; this.level = { engine: 0, runway: 0, buffet: 0, gust: 0, rotor: 0 }; this.offset = { x: 0, y: 0, roll: 0 }; this.strength = 1; }
  reset() { this.time = 0; for (const key of Object.keys(this.level)) this.level[key] = 0; this.offset.x = this.offset.y = this.offset.roll = 0; }
  update(state, type, dt, enabled = true) {
    dt = clamp(Number(dt) || 0, 0, 0.1);
    this.time += dt;
    const target = enabled ? shakeSources(state, type) : { engine: 0, runway: 0, buffet: 0, gust: 0, rotor: 0 };
    // Sources ease in over about a tenth of a second and out over a third, so nothing snaps.
    for (const key of Object.keys(this.level)) { const rate = target[key] > this.level[key] ? 12 : 4; this.level[key] += (target[key] - this.level[key]) * Math.min(1, dt * rate); }
    const l = this.level, t = this.time, o = SHAKE_LIMITS.offset, r = SHAKE_LIMITS.roll;
    const fast = l.engine * 0.25 + l.rotor * 0.3, slow = l.buffet + l.runway * 0.6 + l.gust;
    this.offset.x = (noise(t * 2.1, 1) * fast * 0.6 + slowNoise(t, 3) * slow * 0.7) * o * this.strength;
    this.offset.y = (noise(t * 2.3, 5) * fast + slowNoise(t * 1.1, 7) * slow) * o * this.strength;
    this.offset.roll = (noise(t * 1.7, 9) * fast * 0.4 + slowNoise(t * 0.9, 11) * slow) * r * this.strength;
    return this.offset;
  }
}
