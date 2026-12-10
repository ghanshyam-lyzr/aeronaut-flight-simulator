// Per-aircraft performance against published figures. Every powered fixed-wing type has a real-world class it flies
// like (a Cessna 172-class trainer, a 737-800, an F-16-class fighter...) and that class's published best rate of climb
// at sea level. The flight model's speed law (src/flight.js: airspeed relaxes towards idle + spool·thrust − climbDrag·sinθ
// − ...) makes the best climb an analytic function of a type's parameters, so each type's climbDrag is solved here to
// fly its class's climb. "Realistic performance" (Settings, on by default) calibrates the fleet in place and "classic"
// restores the original, livelier values; the parameters cross the WASM bridge, so both engines fly whichever is set.

const FPM = 0.00508;

/**
 * Published best rate of climb (ft/min, sea level, typical weight) and maximum roll rate (°/s, cruise) of the class each
 * type flies like.
 */
export const PUBLISHED = Object.freeze({
  trainer: Object.freeze({ climb: 730, roll: 45, analogue: 'Cessna 172S' }),
  bush: Object.freeze({ climb: 1000, roll: 50, analogue: 'Piper Super Cub' }),
  biplane: Object.freeze({ climb: 840, roll: 60, analogue: 'Boeing Stearman' }),
  ultralight: Object.freeze({ climb: 700, roll: 35, analogue: 'Aerolite 103' }),
  gyro: Object.freeze({ climb: 800, roll: 45, analogue: 'AutoGyro Calidus' }),
  amphibian: Object.freeze({ climb: 650, roll: 55, analogue: 'Icon A5' }),
  motorglider: Object.freeze({ climb: 700, roll: 25, analogue: 'Diamond HK36 Super Dimona' }),
  aerobatic: Object.freeze({ climb: 3200, roll: 400, analogue: 'Extra 300L' }),
  racer: Object.freeze({ climb: 3000, roll: 120, analogue: 'Reno racer' }),
  warbird: Object.freeze({ climb: 3200, roll: 100, analogue: 'P-51D Mustang' }),
  canard: Object.freeze({ climb: 1500, roll: 70, analogue: 'Rutan Long-EZ' }),
  utility: Object.freeze({ climb: 1400, roll: 30, analogue: 'Cessna 208 Caravan' }),
  pushpull: Object.freeze({ climb: 1100, roll: 35, analogue: 'Cessna 337 Skymaster' }),
  twin: Object.freeze({ climb: 1700, roll: 60, analogue: 'Beechcraft Baron 58' }),
  commuter: Object.freeze({ climb: 2000, roll: 25, analogue: 'Dash 8-100' }),
  cityliner: Object.freeze({ climb: 2000, roll: 20, analogue: 'BAe 146' }),
  cargo: Object.freeze({ climb: 1900, roll: 15, analogue: 'C-130 Hercules' }),
  jet: Object.freeze({ climb: 4000, roll: 50, analogue: 'Cessna Citation CJ3' }),
  jettrainer: Object.freeze({ climb: 9300, roll: 200, analogue: 'BAE Hawk' }),
  regional: Object.freeze({ climb: 3000, roll: 30, analogue: 'Embraer E170' }),
  airliner: Object.freeze({ climb: 3000, roll: 20, analogue: 'Boeing 737-800' }),
  widebody: Object.freeze({ climb: 2500, roll: 15, analogue: 'Boeing 787-8' }),
  // Fighters climb on afterburner far beyond the speed law's reach without a near-dragless vertical climb: shown, not
  // calibrated (the model gives them ~33,000–36,000 ft/min).
  fighter: Object.freeze({ climb: 50000, roll: 270, analogue: 'F-16C', calibrate: false }),
  interceptor: Object.freeze({ climb: 50000, roll: 200, analogue: 'F-15C', calibrate: false }),
});

const clean = type => type.flight;
/** Full-power speed target before drag terms (m/s): idle, thrust and any afterburner. */
export const fullThrust = (type, spool = 1) => clean(type).idleSpeed + spool * clean(type).thrustSpeed + (spool >= 1 ? clean(type).afterburnerSpeed ?? 0 : 0);
/** The slowest a climb may be flown: 20% above the clean stall. */
export const climbFloor = type => clean(type).stallSpeed * 1.2;
const pitchCeiling = type => clean(type).aerobatic ? Math.PI / 2 : clean(type).pitchLimits?.[1] ?? 0.5;

/**
 * Best steady climb of the model at full power (m/s) and the pitch and speed that fly it. With V = T − C·sinθ the climb
 * sinθ·V peaks at sinθ = T / 2C, unless the climb floor or the pitch limit comes first.
 */
export function bestClimb(type, climbDrag = clean(type).climbDrag, spool = 1) {
  const T = fullThrust(type, spool), floor = climbFloor(type), C = Math.max(1e-6, climbDrag);
  const sin = Math.max(0, Math.min(T / (2 * C), (T - floor) / C, Math.sin(pitchCeiling(type))));
  const speed = T - C * sin;
  return { rate: sin * speed, pitch: Math.asin(sin), speed };
}

/** The climbDrag that makes the model's best climb equal `fpm` (bisection; climb falls as climbDrag grows). */
export function solveClimbDrag(type, fpm) {
  const target = fpm * FPM;
  let lo = 1, hi = 5000;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (bestClimb(type, mid).rate > target) lo = mid; else hi = mid; }
  return Math.round((lo + hi) / 2 * 10) / 10;
}

/** Types the calibration applies to: powered fixed-wing types with a published class. */
export const calibrated = type => !!PUBLISHED[type.id] && !type.flight.rotorcraft && !type.noEngine;

// Each calibrated type's original climbDrag and rollRate, kept to restore the classic model.
const ORIGINAL = new Map();
const original = type => ORIGINAL.get(type)?.climbDrag ?? type.flight.climbDrag;
const DEG = Math.PI / 180;

/** Calibrates a fleet in place: each type's climbDrag flies its class's published climb. Returns the changes. */
export function calibrateFleet(fleet) {
  const changes = {};
  for (const type of Object.values(fleet)) {
    if (!calibrated(type)) continue;
    if (!ORIGINAL.has(type)) ORIGINAL.set(type, { climbDrag: type.flight.climbDrag, rollRate: type.flight.rollRate });
    const published = PUBLISHED[type.id], was = ORIGINAL.get(type), change = {};
    // The model's steady roll rate at full aileron is its rollRate (rad/s), so the published figure applies directly.
    if (published.roll) { type.flight.rollRate = published.roll * DEG; change.roll = { before: was.rollRate, after: type.flight.rollRate }; }
    if (published.calibrate !== false) {
      const after = solveClimbDrag({ ...type, flight: { ...type.flight, climbDrag: was.climbDrag } }, published.climb);
      type.flight.climbDrag = after;
      Object.assign(change, { before: was.climbDrag, after });
    }
    changes[type.id] = change;
  }
  return changes;
}

/** Realistic (published climb) or classic performance for a fleet; returns whether it is realistic. */
export function setPerformance(fleet, realistic) {
  if (realistic) calibrateFleet(fleet);
  else for (const type of Object.values(fleet)) if (ORIGINAL.has(type)) Object.assign(type.flight, ORIGINAL.get(type));
  return !!realistic;
}

/**
 * The most an autopilot may ask a type to climb (m/s) at the power it has now: 80% of its best at that power, so the
 * climb never bleeds the speed into a stall (with the autothrottle adding power, the capacity grows with it).
 */
export const climbCapacity = (type, spool = 1) => Math.max(0.5, bestClimb(type, clean(type).climbDrag, Math.max(0, spool)).rate * 0.8);

/** The performance card of a type: published class and figures against what the model flies. */
export function performanceCard(type) {
  if (!calibrated(type)) return null;
  const best = bestClimb(type), published = PUBLISHED[type.id];
  return Object.freeze({ id: type.id, analogue: published.analogue, publishedClimb: published.climb, climb: Math.round(best.rate / FPM),
    climbSpeed: best.speed, climbPitch: best.pitch, stall: clean(type).stallSpeed, top: clean(type).maxSpeed,
    classic: Math.round(bestClimb(type, original(type)).rate / FPM), roll: Math.round(clean(type).rollRate / DEG), publishedRoll: published.roll ?? null,
    classicRoll: Math.round((ORIGINAL.get(type)?.rollRate ?? clean(type).rollRate) / DEG) });
}
