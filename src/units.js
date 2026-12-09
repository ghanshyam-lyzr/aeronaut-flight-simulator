// Display units for the pilot's own speed, height and climb: aviation (kt, ft, ft/min) or metric (km/h, m, m/s).
// Values are kept in SI everywhere else; only what is shown changes. Navigation (NM) and missions stay aviation.
export const UNIT_SYSTEMS = ['aviation', 'metric'];

const TABLE = {
  aviation: {
    speed: { factor: 1.94384, unit: 'kt', short: 'KTS', step: 1 },
    altitude: { factor: 3.28084, unit: 'ft', short: 'FT', step: 1 },
    climb: { factor: 196.85, unit: 'fpm', short: 'FPM', step: 10 },
  },
  metric: {
    speed: { factor: 3.6, unit: 'km/h', short: 'KM/H', step: 1 },
    altitude: { factor: 1, unit: 'm', short: 'M', step: 1 },
    climb: { factor: 1, unit: 'm/s', short: 'M/S', step: 0.1 },
  },
};

export const unitSystem = system => UNIT_SYSTEMS.includes(system) ? system : 'aviation';
export const unitLabel = (kind, system, short = false) => TABLE[unitSystem(system)][kind][short ? 'short' : 'unit'];

/** An SI value (m/s or m) in the system's unit, rounded to the unit's step (10 fpm, 0.1 m/s, whole kt, ft, km/h, m). */
export function measure(kind, si, system) {
  const { factor, step } = TABLE[unitSystem(system)][kind];
  const v = Math.round(si * factor / step) * step;
  return step < 1 ? Number(v.toFixed(1)) : v;
}

/** The measured number as text: grouped thousands, one decimal for m/s, optional explicit sign. */
export function formatMeasure(kind, si, system, { sign = false } = {}) {
  const v = measure(kind, si, system), step = TABLE[unitSystem(system)][kind].step;
  const text = (step < 1 ? Math.abs(v).toFixed(1) : Math.abs(v).toLocaleString('en'));
  return `${v < 0 ? '−' : sign && v > 0 ? '+' : ''}${text}`;
}

/** "194 kt", "350 km/h", "2,034 ft", "620 m", "+500 fpm", "+2.5 m/s". */
export const withUnit = (kind, si, system, opts) => `${formatMeasure(kind, si, system, opts)} ${unitLabel(kind, system)}`;
