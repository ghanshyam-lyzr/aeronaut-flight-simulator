// The mission runtime: one scored attempt at a catalog mission (src/mission-catalog.js). Objectives are judged in
// order from the flight state alone; the clock is flight time, so a paused simulator freezes it. No DOM, wall
// clock, rendering or persistence (src/mission-progress.js keeps the bests).
import { GhostTrace } from './ghost.js';
import { runwayCoordinates, runwayPoint } from './airfield.js';
import { resolveAirport } from './airport-selection.js';
import { airportById } from './airports.js';
import { LandingMission, landingProfile } from './landing-mission.js';
import { gateCrossing, MAX_TRAVEL_SPEED, formatCourseTime } from './checkpoint-course.js';
import { missionAvailability } from './mission-catalog.js';

const degrees = r => Math.abs(Math.atan2(Math.sin(r), Math.cos(r))) * 180 / Math.PI;
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The attitude each figure must pass through, in order, within its window (seconds). Angles in radians. */
export const FIGURES = Object.freeze({
  roll: Object.freeze({ window: 14, steps: Object.freeze(['Bank past 75°', 'Through inverted', 'Wings level']),
    checks: Object.freeze([s => Math.abs(s.bank) > 1.3, s => Math.abs(s.bank) > 2.6, s => Math.abs(s.bank) < 0.35 && Math.abs(s.pitch) < 0.5]) }),
  loop: Object.freeze({ window: 30, steps: Object.freeze(['Pull up past 60°', 'Over the top', 'Down the back', 'Level flight']),
    checks: Object.freeze([s => s.pitch > 1.05, s => Math.abs(s.bank) > 2.3, s => s.pitch < -0.8, s => Math.abs(s.pitch) < 0.35 && Math.abs(s.bank) < 0.5]) }),
});

/** Scoring: 1,500 points at most. Completion, time against par, precision (the landing, or clean gates) less roughness. */
export const SCORING = Object.freeze({ completion: 500, time: 500, precision: 500, rough: 40, stall: 60, missed: 50, maxPenalty: 400, stars: Object.freeze([0, 0, 1050, 1350]) });

export function scoreRun(mission, run) {
  const par = mission.par, elapsed = run.elapsed;
  const timeBonus = Math.round(SCORING.time * clamp(1 - Math.max(0, elapsed - par) / par, 0, 1));
  let precision;
  const t = run.touchdown, tracked = run.tracking?.total > 0;
  const landing = t ? (0.6 * clamp(1 - t.sink / run.profile.maxSink, 0, 1) + 0.2 * clamp(1 - Math.abs(t.cross) / (t.halfWidth || 15), 0, 1) + 0.2 * clamp(1 - t.alignment / 15, 0, 1)) : null;
  // Instrument flights are scored on the airway centreline first, then the landing.
  if (tracked) precision = Math.round(SCORING.precision * (0.6 * clamp(run.tracking.on / run.tracking.total, 0, 1) + 0.4 * (landing ?? 1)));
  else if (t) precision = Math.round(SCORING.precision * landing);
  else precision = Math.max(0, SCORING.precision - run.missed * SCORING.missed);
  const penalties = Math.min(SCORING.maxPenalty, run.rough * SCORING.rough + run.stalls * SCORING.stall);
  const score = Math.max(0, SCORING.completion + timeBonus + precision - penalties);
  const stars = score >= SCORING.stars[3] ? 3 : score >= SCORING.stars[2] ? 2 : 1;
  return { score, stars, time: elapsed, par, timeBonus, precision, penalties, rough: run.rough, stalls: run.stalls, missed: run.missed, onTrack: tracked ? run.tracking.on / run.tracking.total : null };
}

export const formatMissionTime = formatCourseTime;

/** A flight-time driven, single-attempt mission run. */
/** The flown track kept for the result card (src/result-card.js): a point every TRACK_STEP metres, thinned past TRACK_POINTS. */
export const TRACK_STEP = 120, TRACK_POINTS = 800;
/** Of these airport ids, the one nearest to { x, z }. */
export function nearestAirport(ids, pos) { let best = null, d2 = Infinity; for (const id of ids) { const a = airportById(id); if (!a) continue; const d = (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2; if (d < d2) { d2 = d; best = id; } } return best; }
export class MissionRun {
  constructor() { this.best = {}; this.cancel(); }

  cancel() {
    this.status = 'idle'; this.mission = null; this.next = 0; this.elapsed = 0; this.reason = ''; this.aircraft = null;
    this.lastTime = 0; this.previous = null; this.event = null; this.progress = null; this.rough = 0; this.stalls = 0; this.missed = 0;
    this.touchdown = null; this.profile = null; this.result = null; this.splits = []; this.ceilingTime = 0; this.floorTime = 0;
    this.roughCooldown = 0; this.wasStalled = false; this.airborne = false; this.assist = false; this.groundAt = () => 10; this.field = null; this.report = []; this.track = []; this.trace = new GhostTrace(); this.ghost = null; this.emergency = null;
    this.tracking = { on: 0, total: 0 };
  }

  get active() { return this.status === 'flying'; }
  get finished() { return this.status === 'complete' || this.status === 'failed'; }
  get objective() { return this.mission?.objectives[this.next] ?? null; }
  get total() { return this.mission?.objectives.length ?? 0; }

  canStart(flight, mission) { return !!mission && missionAvailability(mission, flight.type).available; }

  /** Begin (or retry) a mission in the flight's current aircraft; null when the aircraft cannot fly it. */
  start(flight, mission) {
    this.cancel();
    if (!this.canStart(flight, mission)) return null;
    const type = flight.type, f = type.flight, start = mission.start, rotor = !!f.rotorcraft;
    this.mission = mission; this.groundAt = (x, z) => flight.groundAt(x, z);
    const clearance = f.groundClearance ?? type.groundClearance ?? 2.8;
    let s;
    if (start.kind === 'runway' || start.kind === 'stand') {
      const field = resolveAirport(start.airport, start.runway ?? undefined).field, p = runwayPoint(100, 0, field);
      s = flight.runwayStart(p.x, flight.groundAt(p.x, p.z) + clearance, p.z, field.heading);
      this.field = field;
    } else if (start.kind === 'approach' || start.kind === 'imc') {
      const field = resolveAirport(start.airport, start.runway ?? undefined).field, m = new LandingMission(field);
      s = m.start(flight); m.cancel(); this.field = field; this.airborne = true;
    } else if (start.kind === 'hover') {
      const field = resolveAirport(start.airport).field, a = field.apron;
      const p = runwayPoint((a.along[0] + a.along[1]) / 2, (a.cross[0] + a.cross[1]) / 2, field);
      s = flight.reset();
      s.position.set(p.x, flight.groundAt(p.x, p.z) + clearance + 14, p.z);
      Object.assign(s, { speed: 0, throttle: f.hoverCollective, spool: f.hoverCollective, heading: field.heading, pitch: 0, bank: 0, verticalSpeed: 0, gearDown: true, flaps: 0, autopilot: false, rotorSpeed: 1 });
      s.velocity.set(0, 0, 0); flight.setQuaternion(); flight.syncAirspeed(); this.field = field; this.airborne = true;
    } else {
      s = flight.reset();
      s.position.set(start.x, Math.max(start.y, flight.groundAt(start.x, start.z) + 120), start.z);
      const speed = rotor ? 0 : f.cruiseSpeed;
      Object.assign(s, { heading: start.heading, pitch: 0, bank: 0, verticalSpeed: 0, speed, throttle: rotor ? f.hoverCollective : f.cruiseThrottle, spool: rotor ? f.hoverCollective : f.cruiseThrottle,
        gearDown: rotor || !!type.fixedGear, flaps: 0, autopilot: false, rotorSpeed: rotor ? 1 : 0 });
      s.velocity.set(Math.sin(s.heading) * speed, 0, -Math.cos(s.heading) * speed); flight.setQuaternion(); flight.syncAirspeed();
      this.airborne = true; this.assist = mission.kind !== 'aerobatic' && !rotor;
    }
    this.aircraft = type.id; this.lastTime = s.flightTime; this.previous = { x: s.position.x, y: s.position.y, z: s.position.z };
    this.profile = landingProfile(type); this.progress = this.freshProgress(this.objective); this.status = 'flying';
    return s;
  }

  freshProgress(o) {
    if (!o) return null;
    if (o.kind === 'land') return { phase: 'approach', field: resolveAirport(o.airport, o.runway ?? undefined).field, stableTime: 0 };
    if (o.kind === 'divert') { const chosen = this.context?.divertField, id = chosen && o.airports.includes(chosen) ? chosen : nearestAirport(o.airports, this.previous ?? { x: 0, z: 0 }); return { phase: 'approach', field: resolveAirport(id).field, stableTime: 0 }; }
    if (o.kind === 'hover') return { held: 0 };
    if (o.kind === 'setdown') return { settled: 0 };
    if (o.kind === 'figure') return { step: 0, since: 0 };
    if (o.kind === 'steady') return { held: 0, altitude: null, heading: null, resets: 0 };
    if (o.kind === 'turn') return { turned: 0, heading: null, slack: 0, resets: 0 };
    if (o.kind === 'slow') return { held: 0 };
    if (o.kind === 'airway') return { on: 0, total: 0, off: false, cross: 0, belowMea: false };
    return {};
  }

  fail(reason) { this.status = 'failed'; this.reason = reason; const o = this.objective; if (o) this.report.push({ index: o.index, name: o.name, kind: o.kind, time: this.elapsed - (this.splits.at(-1) ?? 0), resets: this.progress?.resets ?? 0, failed: true, reason }); }

  complete() { this.status = 'complete'; this.result = scoreRun(this.mission, this); const id = this.mission.id;
    this.result.newBest = !(id in this.best) || this.result.score > this.best[id]; if (this.result.newBest) this.best[id] = this.result.score; }

  advance() {
    const o = this.objective;
    this.report.push({ index: o.index, name: o.name, kind: o.kind, time: this.elapsed - (this.splits.at(-1) ?? 0), resets: this.progress?.resets ?? 0, failed: false, reason: '' });
    this.splits.push(this.elapsed); this.event = { type: 'objective', index: this.next, time: this.elapsed, name: this.objective.name };
    this.next++; this.progress = this.freshProgress(this.objective);
    if (this.next >= this.total) this.complete();
  }

  update(dt, state) {
    if (!this.active || !Number.isFinite(dt) || dt <= 0) return;
    if (state.aircraft !== this.aircraft || state.flightTime < this.lastTime) { this.cancel(); return; }
    this.lastTime = state.flightTime; this.elapsed += dt;
    const here = { x: state.position.x, y: state.position.y, z: state.position.z }, from = this.previous;
    if (![here.x, here.y, here.z].every(Number.isFinite)) return;
    this.previous = here;
    this.trace.record(this.elapsed, state);
    const tail = this.track.at(-1);
    if (!tail || Math.hypot(here.x - tail.x, here.z - tail.z) >= TRACK_STEP) { this.track.push({ x: here.x, z: here.z }); if (this.track.length > TRACK_POINTS) this.track = this.track.filter((_, i) => i % 2 === 0 || i === this.track.length - 1); }
    const moved = Math.hypot(here.x - from.x, here.y - from.y, here.z - from.z), jumped = moved > MAX_TRAVEL_SPEED * dt + 1;
    if (jumped) this.event = { type: 'jump' };
    const m = this.mission, rotor = !!this.profile.helicopter, agl = here.y - this.groundAt(here.x, here.z);
    if (state.crashed) return this.fail(state.crashReason || 'Aircraft crashed');
    const em = m.emergency;
    if (em && !this.emergency && ((em.after !== null && this.elapsed >= em.after) || (em.atObjective !== null && this.next >= em.atObjective))) {
      this.emergency = { time: this.elapsed, failure: em.failure, cause: em.cause, label: em.label ?? em.failure, warning: em.warning ?? '' };
      this.event = { type: 'emergency', time: this.elapsed, failure: em.failure, cause: em.cause, label: this.emergency.label, warning: this.emergency.warning };
    }
    // Roughness: hard pulls and stalls count against the score, never against the attempt.
    this.roughCooldown = Math.max(0, this.roughCooldown - dt);
    if (!rotor && Math.abs(state.gForce ?? 1) > 3.2 && this.roughCooldown === 0) { this.rough++; this.roughCooldown = 1.5; }
    if (state.stalled && !this.wasStalled && !state.grounded) this.stalls++;
    this.wasStalled = !!state.stalled;
    // Limits: a ceiling for the low tours, a safety floor for aerobatics, and time.
    const limit = m.limits;
    if (limit.ceiling) { this.ceilingTime = here.y > limit.ceiling ? this.ceilingTime + dt : 0; if (this.ceilingTime > 8) return this.fail(`Above the ${limit.ceiling.toLocaleString('en')} m ceiling for too long`); }
    if (limit.floor) { this.floorTime = !state.grounded && this.airborne && agl < limit.floor && this.objective?.kind !== 'land' && this.objective?.kind !== 'takeoff' ? this.floorTime + dt : 0; if (this.floorTime > 3) return this.fail(`Below the ${limit.floor} m safety floor`); }
    if (this.elapsed > (limit.time ?? m.par * 3)) return this.fail('Out of time');
    const o = this.objective;
    if (!o) return;
    if (!rotor && state.grounded && this.airborne && !['land', 'divert', 'takeoff'].includes(o.kind)) return this.fail('Landed before the objective');
    if (this.judge(o, state, dt, from, here, agl, jumped)) this.advance();
  }

  /** Whether the objective is complete after this slice; failures are raised here too. */
  judge(o, s, dt, from, here, agl, jumped) {
    const p = this.progress, rotor = !!this.profile.helicopter;
    const planar = () => Math.hypot(here.x - o.x, here.z - o.z), ground = Math.hypot(s.velocity.x, s.velocity.z);
    switch (o.kind) {
      case 'takeoff':
        if (!s.grounded && agl > (rotor ? 12 : 25)) { this.airborne = true; return true; }
        return false;
      case 'altitude': return here.y >= o.above;
      case 'descend': return here.y <= o.below;
      case 'clearance': return !!this.context?.[o.flag];
      case 'mayday': return !!this.context?.mayday;
      case 'divert': return this.judgeLanding(o, s, dt, here);
      case 'steady': {
        if (p.altitude === null) { p.altitude = here.y; p.heading = s.heading; }
        const off = Math.abs(here.y - p.altitude) > o.altitude || degrees(s.heading - p.heading) > o.heading;
        if (off) { p.altitude = here.y; p.heading = s.heading; if (p.held > 0) p.resets++; p.held = 0; this.event = { type: 'reset', index: o.index, name: o.name }; }
        else p.held += dt;
        return p.held >= o.seconds;
      }
      case 'turn': {
        const bank = Math.abs(s.bank) * 180 / Math.PI, right = s.bank > 0, wanted = o.direction === 'right';
        const dh = p.heading === null ? 0 : angle(s.heading - p.heading); p.heading = s.heading;
        const banked = bank >= o.bankMin && bank <= o.bankMax && right === wanted;
        if (banked) { p.slack = 0; if ((dh > 0) === wanted) p.turned += Math.abs(dh) * 180 / Math.PI; }
        else { p.slack += dt; if (p.slack > 2 && p.turned > 0) { p.turned = 0; p.resets++; this.event = { type: 'reset', index: o.index, name: o.name }; } }
        return p.turned >= o.degrees;
      }
      case 'slow': {
        const speed = s.airspeed ?? s.speed;
        p.held = speed < o.below && !s.stalled && !s.grounded ? p.held + dt : 0;
        return p.held >= o.seconds;
      }
      case 'airway': {
        // Cross-track error from the leg's centreline (positive right of the course), and the minimum altitude.
        const dx = o.x - o.fx, dz = o.z - o.fz, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
        p.cross = (here.x - o.fx) * -uz + (here.z - o.fz) * ux;
        p.belowMea = here.y < o.mea * 0.3048 - 30;
        const onTrack = Math.abs(p.cross) <= o.corridor && !p.belowMea;
        if (!jumped) { p.total += dt; this.tracking.total += dt; if (onTrack) { p.on += dt; this.tracking.on += dt; } }
        if (!onTrack && !p.off) { p.off = true; this.event = { type: 'offtrack', index: o.index, name: o.name, below: p.belowMea }; }
        if (onTrack) p.off = false;
        return !jumped && planar() <= o.radius;
      }
      case 'waypoint': return !jumped && planar() <= o.radius;
      case 'gate': {
        if (jumped) return false;
        const crossing = gateCrossing(o, from, here);
        if (!crossing) return false;
        if (crossing.direction === 'forward' && crossing.inside) return true;
        this.missed++; this.event = { type: crossing.direction === 'backward' ? 'backward' : 'missed', index: o.index, name: o.name };
        return false;
      }
      case 'hover': {
        const inside = !s.grounded && planar() <= o.radius && agl <= o.maxAgl && ground < 4;
        p.held = inside ? p.held + dt : Math.max(0, p.held - dt * 2);
        return p.held >= o.seconds;
      }
      case 'setdown': {
        const inside = s.grounded && planar() <= o.radius && Math.abs(s.speed) < 1.5;
        p.settled = inside ? p.settled + dt : 0;
        if (p.settled >= 1.5) { this.airborne = false; return true; }
        return false;
      }
      case 'figure': {
        const fig = FIGURES[o.figure];
        if (p.step > 0) { p.since += dt; if (p.since > fig.window) { p.step = 0; p.since = 0; this.event = { type: 'figure-reset', index: o.index, name: o.name }; return false; } }
        if (fig.checks[p.step](s)) { p.step++; p.since = p.step === 1 ? 0 : p.since; if (p.step === fig.checks.length) return true; }
        return false;
      }
      case 'land': return this.judgeLanding(o, s, dt, here);
    }
    return false;
  }

  judgeLanding(o, s, dt, here) {
    const p = this.progress, field = p.field, prof = this.profile, half = field.runwayWidth / 2;
    const at = runwayCoordinates(here, field);
    const onRunway = v => v.along >= -30 && v.along <= field.runwayLength + 30 && Math.abs(v.cross) <= half + 3;
    if (prof.helicopter) {
      const inside = s.grounded && at.along >= -60 && at.along <= field.runwayLength + 60 && Math.abs(at.cross) <= Math.max(half, 150) && Math.abs(s.speed) < 1.5;
      p.stableTime = inside ? p.stableTime + dt : 0;
      if (s.grounded && !inside && Math.abs(s.speed) < 1.5) p.offField = true; else p.offField = false;
      return p.stableTime >= 2;
    }
    if (p.phase === 'approach' && s.touchdown && !this.touchdown) {
      const t = s.touchdown, r = runwayCoordinates(t.position, field);
      const alignment = Math.min(degrees(t.heading - field.heading), degrees(t.heading - field.heading - Math.PI));
      this.touchdown = { sink: t.sink, speed: t.speed, along: r.along, cross: r.cross, alignment, halfWidth: half, bank: t.bank, pitch: t.pitch };
      if (!onRunway(r)) { this.fail('Touchdown outside the runway'); return false; }
      if (!t.gearDown) { this.fail('Landing gear was retracted'); return false; }
      if (t.sink >= prof.maxSink || t.stalled) { this.fail('Hard landing · too much sink at touchdown'); return false; }
      if (t.speed >= prof.maxSpeed) { this.fail('Too fast at touchdown'); return false; }
      if (alignment > 15 || Math.abs(t.bank) > 0.25 || Math.abs(t.pitch) > 0.3) { this.fail(`Touch down level and along runway ${field.runway}`); return false; }
      p.phase = 'rollout';
    }
    if (p.phase === 'approach') {
      if (s.grounded) { this.fail('Touchdown outside the runway'); return false; }
      return false;
    }
    if (!onRunway(at)) { this.fail(at.along > field.runwayLength ? 'Runway overrun' : 'Left the runway on the rollout'); return false; }
    if (!s.grounded) { p.stableTime = 0; return false; }
    p.stableTime = Math.abs(s.speed) < 3 ? p.stableTime + dt : 0;
    return p.stableTime >= 2;
  }

  /** The current objective relative to the aircraft, for the card and the map. */
  guidance(state) {
    const o = this.objective;
    if (!o) return null;
    const pos = state.position, p = this.progress, base = { kind: o.kind, name: o.name, index: o.index, number: o.index + 1, total: this.total };
    const toward = (x, z, y) => { const dx = x - pos.x, dz = z - pos.z; return { distance: Math.hypot(dx, dz), relative: angle(Math.atan2(dx, -dz) - state.heading), height: y === undefined ? null : pos.y - y }; };
    switch (o.kind) {
      case 'waypoint': case 'gate': return { ...base, ...toward(o.x, o.z, o.y), radius: o.radius ?? null };
      case 'airway': return { ...base, ...toward(o.x, o.z), airway: o.airway, from: o.from, to: o.to, course: o.course, mea: o.mea, corridor: o.corridor, cross: p.cross, belowMea: p.belowMea, on: p.on, total: p.total, altitude: pos.y };
      case 'hover': return { ...base, ...toward(o.x, o.z), held: p.held, seconds: o.seconds, maxAgl: o.maxAgl, radius: o.radius };
      case 'setdown': return { ...base, ...toward(o.x, o.z), settled: p.settled, radius: o.radius };
      case 'altitude': return { ...base, height: pos.y - o.above, above: o.above };
      case 'descend': return { ...base, height: pos.y - o.below, below: o.below };
      case 'clearance': return { ...base, flag: o.flag, given: !!this.context?.[o.flag] };
      case 'mayday': return { ...base, given: !!this.context?.mayday, tip: o.tip ?? null };
      case 'steady': return { ...base, held: p.held, seconds: o.seconds, altError: p.altitude === null ? 0 : pos.y - p.altitude, headingError: p.heading === null ? 0 : angle(state.heading - p.heading) * 180 / Math.PI, tolerance: { altitude: o.altitude, heading: o.heading } };
      case 'turn': return { ...base, turned: p.turned, degrees: o.degrees, direction: o.direction, bank: state.bank * 180 / Math.PI, bankMin: o.bankMin, bankMax: o.bankMax };
      case 'slow': return { ...base, held: p.held, seconds: o.seconds, below: o.below, speed: state.airspeed ?? state.speed };
      case 'figure': { const fig = FIGURES[o.figure]; return { ...base, step: p.step, steps: fig.steps, window: fig.window, since: p.since }; }
      case 'land': case 'divert': { const f = p.field, at = runwayCoordinates(pos, f), t = toward(f.x, f.z);
        return { ...base, ...t, field: f, phase: p.phase, along: at.along, cross: at.cross, alignment: Math.min(degrees(state.heading - f.heading), degrees(state.heading - f.heading - Math.PI)), stableTime: p.stableTime, offField: !!p.offField }; }
      default: return base;
    }
  }

  /** What the radio has given (src/atc.js flags), for the clearance objectives; main.js sets it each tick. */
  setContext(context) { this.context = context; }

  snapshot() {
    return { status: this.status, mission: this.mission?.id ?? null, next: this.next, total: this.total, elapsed: this.elapsed, splits: [...this.splits],
      reason: this.reason, aircraft: this.aircraft, rough: this.rough, stalls: this.stalls, missed: this.missed, result: this.result && { ...this.result },
      touchdown: this.touchdown && { ...this.touchdown }, event: this.event && { ...this.event }, report: this.report.map(r => ({ ...r })), tracking: { ...this.tracking }, track: this.track.length, trace: this.trace.samples.length, emergency: this.emergency && { ...this.emergency }, ghost: this.ghost && { score: this.ghost.score, time: this.ghost.time } };
  }
}
