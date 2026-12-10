// Per-aircraft performance against published figures. Every powered fixed-wing type has a real-world class it flies
// like (a Cessna 172-class trainer, a 737-800, an F-16-class fighter...) and that class's published best rate of climb
// at sea level. The flight model's speed law (src/flight.js: airspeed relaxes towards idle + spool·thrust − climbDrag·sinθ
// − ...) makes the best climb an analytic function of a type's parameters, so each type's climbDrag is solved here to
// fly its class's climb. "Realistic performance" (Settings, on by default) calibrates the fleet in place and "classic"
// restores the original, livelier values; the parameters cross the WASM bridge, so both engines fly whichever is set.

import { forces } from './flight.js';

const FPM = 0.00508;

/**
 * Flight model 2.0: the real airframe each force-modelled type flies like. Mass (kg), wing area (m²), parasite drag,
 * aspect ratio and span efficiency (induced drag k = 1 / πAe), gear drag, and a propeller's power (W) and static thrust
 * or a jet's thrust (N). A propeller's efficiency, or a jet's thrust, is solved so the type climbs its class's
 * published rate (solveForce), as the speed law's climbDrag was.
 */
export const FORCE_TYPES = Object.freeze({
  trainer: Object.freeze({ mass: 1157, wingArea: 16.2, cd0: 0.031, aspect: 7.32, e: 0.75, gearCd: 0, maxPower: 134000, maxThrust: 2600, mcrit: 0.6 }),
  jet: Object.freeze({ mass: 6300, wingArea: 27.3, cd0: 0.023, aspect: 8.8, e: 0.8, gearCd: 0.02, maxThrust: 25200, mcrit: 0.72 }),
  airliner: Object.freeze({ mass: 65000, wingArea: 124.6, cd0: 0.024, aspect: 9.45, e: 0.8, gearCd: 0.02, maxThrust: 214000, mcrit: 0.78 }),
  fighter: Object.freeze({ mass: 12000, wingArea: 27.9, cd0: 0.021, aspect: 3.2, e: 0.85, gearCd: 0.02, maxThrust: 76300, afterburnerThrust: 51000, mcrit: 0.9 }),
  // The rest of the powered fleet (Flight model 2.0, milestone 2), each as its real-world class.
  bush: Object.freeze({ mass: 794, wingArea: 16.6, cd0: 0.036, aspect: 6.5, e: 0.75, gearCd: 0, maxPower: 112000, maxThrust: 2000, mcrit: 0.6 }),
  biplane: Object.freeze({ mass: 1232, wingArea: 27.6, cd0: 0.045, aspect: 5.5, e: 0.7, gearCd: 0, maxPower: 164000, maxThrust: 3500, mcrit: 0.6 }),
  ultralight: Object.freeze({ mass: 250, wingArea: 15, cd0: 0.05, aspect: 6, e: 0.7, gearCd: 0, maxPower: 37000, maxThrust: 1500, mcrit: 0.5 }),
  amphibian: Object.freeze({ mass: 686, wingArea: 12.6, cd0: 0.04, aspect: 7.5, e: 0.75, gearCd: 0.01, maxPower: 75000, maxThrust: 1800, mcrit: 0.6 }),
  motorglider: Object.freeze({ mass: 770, wingArea: 15.3, cd0: 0.02, aspect: 17, e: 0.85, gearCd: 0, maxPower: 60000, maxThrust: 1600, mcrit: 0.6 }),
  aerobatic: Object.freeze({ mass: 870, wingArea: 10.7, cd0: 0.025, aspect: 5.6, e: 0.8, gearCd: 0, maxPower: 224000, maxThrust: 5000, mcrit: 0.65 }),
  racer: Object.freeze({ mass: 2800, wingArea: 21, cd0: 0.018, aspect: 6.8, e: 0.8, gearCd: 0.015, maxPower: 1500000, maxThrust: 15000, mcrit: 0.72 }),
  warbird: Object.freeze({ mass: 4175, wingArea: 21.8, cd0: 0.0163, aspect: 5.86, e: 0.8, gearCd: 0.015, maxPower: 1220000, maxThrust: 14000, mcrit: 0.7 }),
  canard: Object.freeze({ mass: 650, wingArea: 7.6, cd0: 0.02, aspect: 9, e: 0.8, gearCd: 0, maxPower: 86000, maxThrust: 1800, mcrit: 0.6 }),
  utility: Object.freeze({ mass: 3629, wingArea: 26, cd0: 0.035, aspect: 9.7, e: 0.75, gearCd: 0, maxPower: 503000, maxThrust: 9000, mcrit: 0.6 }),
  pushpull: Object.freeze({ mass: 2000, wingArea: 18.8, cd0: 0.03, aspect: 7.2, e: 0.75, gearCd: 0, maxPower: 313000, maxThrust: 5000, mcrit: 0.6 }),
  twin: Object.freeze({ mass: 2495, wingArea: 18.5, cd0: 0.026, aspect: 7.2, e: 0.75, gearCd: 0.015, maxPower: 448000, maxThrust: 8000, mcrit: 0.65 }),
  commuter: Object.freeze({ mass: 15650, wingArea: 54.4, cd0: 0.027, aspect: 12.4, e: 0.8, gearCd: 0.015, maxPower: 2980000, maxThrust: 45000, mcrit: 0.65 }),
  cargo: Object.freeze({ mass: 70300, wingArea: 162.1, cd0: 0.03, aspect: 10.1, e: 0.8, gearCd: 0.015, maxPower: 13400000, maxThrust: 200000, mcrit: 0.6 }),
  cityliner: Object.freeze({ mass: 38000, wingArea: 77.3, cd0: 0.025, aspect: 9, e: 0.8, gearCd: 0.02, maxThrust: 124000, mcrit: 0.7 }),
  regional: Object.freeze({ mass: 37200, wingArea: 72.7, cd0: 0.024, aspect: 8.6, e: 0.8, gearCd: 0.02, maxThrust: 124600, mcrit: 0.75 }),
  widebody: Object.freeze({ mass: 228000, wingArea: 360.5, cd0: 0.022, aspect: 11, e: 0.85, gearCd: 0.02, maxThrust: 560000, mcrit: 0.82 }),
  jettrainer: Object.freeze({ mass: 5700, wingArea: 16.7, cd0: 0.02, aspect: 5.3, e: 0.8, gearCd: 0.02, maxThrust: 29000, mcrit: 0.8 }),
  interceptor: Object.freeze({ mass: 20200, wingArea: 56.5, cd0: 0.021, aspect: 3, e: 0.8, gearCd: 0.02, maxThrust: 129800, afterburnerThrust: 81600, mcrit: 0.9 }),
  // A sailplane has no engine: only the tow rope pulls (src/aerotow.js drives the throttle on tow); free, it glides on
  // its drag alone, best L/D ~32.
  glider: Object.freeze({ mass: 600, wingArea: 17.95, cd0: 0.011, aspect: 16.1, e: 0.9, gearCd: 0, maxThrust: 3000, mcrit: 0.5 }),
});
const FORCE_KEYS = ['forceModel', 'mass', 'wingArea', 'cd0', 'inducedK', 'gearCd', 'maxThrust', 'maxPower', 'propEfficiency', 'afterburnerThrust', 'mcrit'];

/** The force model's best steady climb (m/s) at an altitude (sea level by default), and the speed and pitch that fly it (excess power / weight). */
export function bestForceClimb(f, spool = 1, gearDown = false, altitude = 0) {
  let best = { rate: 0, speed: f.stallSpeed * 1.2, pitch: 0 };
  const state = { bank: 0, flaps: 0, gearDown, speedbrake: 0, spool };
  for (let v = f.stallSpeed * 1.2; v < f.stallSpeed * 6; v += 0.25) {
    const { thrust, drag } = forces(f, state, altitude, v, spool >= 1 && f.afterburnerThrust ? 1 : 0);
    const rate = (thrust - drag) * v / (f.mass * 9.81);
    if (rate > best.rate) best = { rate, speed: v, pitch: Math.asin(Math.min(1, rate / v)) };
  }
  return best;
}

/** The force parameters a type flies with in realistic mode, its propeller efficiency or thrust solved to its climb. */
export function forceParams(type) {
  const data = FORCE_TYPES[type.id];
  if (!data) return null;
  const base = { ...type.flight, forceModel: 1, mass: data.mass, wingArea: data.wingArea, cd0: data.cd0, inducedK: 1 / (Math.PI * data.aspect * data.e),
    gearCd: data.gearCd, maxThrust: data.maxThrust, maxPower: data.maxPower ?? 0, propEfficiency: 0.8, afterburnerThrust: data.afterburnerThrust ?? 0, mcrit: data.mcrit };
  const published = PUBLISHED[type.id];
  if (!published || published.calibrate === false) return base;
  const target = published.climb * FPM, gear = !!type.fixedGear;
  // Climb grows with the efficiency or thrust: bisect the factor.
  const tune = k => data.maxPower ? { ...base, propEfficiency: k } : { ...base, maxThrust: data.maxThrust * k };
  let lo = 0.05, hi = data.maxPower ? 1 : 3;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (bestForceClimb(tune(mid), 1, gear).rate > target) hi = mid; else lo = mid; }
  return tune((lo + hi) / 2);
}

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
  if (clean(type).forceModel) return bestForceClimb(clean(type), spool, !!type.fixedGear);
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
  if (realistic) {
    calibrateFleet(fleet);
    // Flight model 2.0: the force-modelled types fly from forces in realistic mode.
    for (const type of Object.values(fleet)) {
      const params = forceParams(type);
      if (params) for (const key of FORCE_KEYS) type.flight[key] = params[key];
    }
  } else for (const type of Object.values(fleet)) {
    if (ORIGINAL.has(type)) Object.assign(type.flight, ORIGINAL.get(type));
    for (const key of FORCE_KEYS) delete type.flight[key];
  }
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
    classic: Math.round(bestClimb({ ...type, flight: { ...type.flight, forceModel: 0 } }, original(type)).rate / FPM), forceModel: !!clean(type).forceModel, roll: Math.round(clean(type).rollRate / DEG), publishedRoll: published.roll ?? null,
    classicRoll: Math.round((ORIGINAL.get(type)?.rollRate ?? clean(type).rollRate) / DEG) });
}

/**
 * The flight-test card of a force-modelled type (realistic mode): its airframe, the figures the forces give at sea level
 * (best lift/drag, Vx for the steepest climb, Vy for the fastest, top speed, the service ceiling where the best climb
 * falls to 100 ft/min) against its class's published climb, and the thrust and drag curves across its speed range.
 */
export function flightTestCard(type) {
  const f = clean(type);
  if (!f.forceModel) return null;
  const gear = !!type.fixedGear, state = { bank: 0, flaps: 0, gearDown: gear, speedbrake: 0, spool: 1 };
  const burner = f.afterburnerThrust ? 1 : 0, weight = f.mass * 9.81;
  const curve = [];
  let vx = 0, steepest = -Infinity, top = 0;
  for (let v = f.stallSpeed; v <= f.stallSpeed * 6; v += f.stallSpeed / 40) {
    const { thrust, drag } = forces(f, state, 0, v, burner);
    curve.push({ v, thrust, drag });
    if ((thrust - drag) / weight > steepest) { steepest = (thrust - drag) / weight; vx = v; }
    if (thrust >= drag) top = v;
  }
  if (type.noEngine) {
    // A sailplane's card is its glide polar: sink rate (drag × speed / weight) against speed, best glide and min sink.
    let bestGlide = null, minSink = null;
    for (const p of curve) {
      const sink = p.drag * p.v / weight;
      if (!bestGlide || p.v / sink > bestGlide.ratio) bestGlide = { v: p.v, ratio: p.v / sink };
      if (!minSink || sink < minSink.sink) minSink = { v: p.v, sink };
    }
    return Object.freeze({ id: type.id, glider: true, analogue: 'Schleicher ASK 21', mass: f.mass, wingArea: f.wingArea, wingLoading: f.mass / f.wingArea,
      ldMax: 1 / (2 * Math.sqrt(f.cd0 * f.inducedK)), bestGlide: bestGlide.v, glideRatio: bestGlide.ratio, minSink: minSink.sink, minSinkSpeed: minSink.v,
      stall: f.stallSpeed, curve: curve.filter(p => p.v <= f.stallSpeed * 3.5).map(p => ({ ...p, thrust: 0 })) });
  }
  const vy = bestForceClimb(f, 1, gear);
  let lo = 0, hi = 25000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (bestForceClimb(f, 1, gear, mid).rate > 100 * FPM) lo = mid; else hi = mid; }
  const published = PUBLISHED[type.id];
  return Object.freeze({ id: type.id, analogue: published?.analogue ?? '', mass: f.mass, wingArea: f.wingArea, wingLoading: f.mass / f.wingArea,
    ldMax: 1 / (2 * Math.sqrt(f.cd0 * f.inducedK)), vx, vy: vy.speed, climb: vy.rate / FPM, publishedClimb: published?.climb ?? null,
    top, ceiling: lo, stall: f.stallSpeed, engine: f.maxPower > 0 ? `${Math.round(f.maxPower / 745.7)} hp` : `${Math.round((f.maxThrust + (f.afterburnerThrust || 0)) / 1000)} kN`, curve });
}
