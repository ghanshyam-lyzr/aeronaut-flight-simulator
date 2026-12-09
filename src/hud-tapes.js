// The glass HUD's tape arithmetic (src/glass-hud.js): tick layout, the vertical-speed scale and Mach. Pure, so the
// tests read the same numbers the HUD draws.

/** Tape steps per unit system: minor tick, labelled tick, and how much of the scale the tape shows. */
export const TAPES = Object.freeze({
  speed: Object.freeze({ aviation: { minor: 10, major: 20, span: 120 }, metric: { minor: 20, major: 40, span: 220 } }),
  altitude: Object.freeze({ aviation: { minor: 100, major: 500, span: 1400 }, metric: { minor: 25, major: 100, span: 420 } }),
  heading: Object.freeze({ minor: 5, major: 10, span: 70 }),
});

/** Ticks from `value - span/2` to `value + span/2`: { value, offset (−0.5…0.5 of the tape), major }. `wrap` wraps headings to 0–360. */
export function tapeTicks(value, { minor, major, span }, wrap = 0) {
  const ticks = [], first = Math.ceil((value - span / 2) / minor) * minor;
  for (let v = first; v <= value + span / 2 + 1e-9; v += minor) {
    const shown = wrap ? ((v % wrap) + wrap) % wrap : v;
    ticks.push({ value: shown, offset: (v - value) / span, major: Math.abs(Math.round(v / major) * major - v) < 1e-6 });
  }
  return ticks;
}

/** Vertical-speed pointer, −1…1 of the scale: linear to ±1,000 ft/min (half the scale), compressed to ±6,000 beyond. */
export function vsPointer(metresPerSecond) {
  const fpm = metresPerSecond * 196.85, a = Math.abs(fpm);
  const p = a <= 1000 ? a / 1000 * .5 : .5 + Math.min(1, Math.log(a / 1000) / Math.log(6)) * .5;
  return Math.sign(fpm) * p;
}

/** Mach number for a true airspeed (m/s) at an altitude (m), from the standard atmosphere's speed of sound. */
export function machNumber(speed, altitude) {
  const t = 288.15 - .0065 * Math.min(11000, Math.max(0, altitude));
  return speed / Math.sqrt(1.4 * 287.05 * t);
}
