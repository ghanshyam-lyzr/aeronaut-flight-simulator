/**
 * One scored activity: landing, checkpoint course, crosswind practice, stall recovery or a catalog mission; otherwise free flight.
 * Starting one ends the others first. The old wind lease releases before a new owner starts (activity-wind.js).
 * Each activity keeps its own start, scoring and controls. No DOM: the interface reads `kind`, `finished` and the activities.
 */
export class Activities {
  constructor(landing, course, practice = null, recovery = null, mission = null) { this.landing = landing; this.course = course; this.practice = practice; this.recovery = recovery; this.mission = mission; }

  get kind() {
    if (this.practice?.running) return 'crosswind';
    if (this.recovery && this.recovery.status !== 'idle') return 'recovery';
    if (this.mission && this.mission.status !== 'idle') return 'mission';
    return this.landing.status !== 'idle' ? 'landing' : this.course.status !== 'idle' ? 'course' : 'free';
  }
  get finished() { return this.landing.finished || this.course.finished || !!this.recovery?.finished || !!this.mission?.finished; }

  startLanding(flight, field) { this.recovery?.end(); this.mission?.cancel(); this.course.cancel(); this.practice?.end(); return this.landing.start(flight, field); }
  startCourse(flight) { this.recovery?.end(); this.mission?.cancel(); this.practice?.end(); this.landing.cancel(); return this.course.start(flight); }
  /** Begin or retry crosswind practice; null when the aircraft cannot fly it (then nothing else is ended). */
  startCrosswind(flight) {
    if (!this.practice?.canStart(flight)) return null;
    this.recovery?.end(); this.mission?.cancel();
    const s = this.practice.start(flight);
    if (s) this.course.cancel();
    return s;
  }
  startRecovery(flight) {
    if (!this.recovery?.canStart(flight)) return null;
    this.practice?.end(); this.mission?.cancel(); this.landing.cancel(); this.course.cancel();
    return this.recovery.start(flight);
  }
  /** Begin or retry a catalog mission; null when the aircraft cannot fly it (then nothing else is ended). */
  startMission(flight, mission) {
    if (!this.mission?.canStart(flight, mission)) return null;
    this.practice?.end(); this.recovery?.end(); this.landing.cancel(); this.course.cancel();
    return this.mission.start(flight, mission);
  }
  cancel() { this.practice?.end(); this.recovery?.end(); this.mission?.cancel(); this.landing.cancel(); this.course.cancel(); }

  holdPilotChoice(config) { return !!(this.practice?.holdPilotChoice(config) || this.recovery?.holdPilotChoice(config)); }
  pilotWind(live) {
    const owner = this.practice?.owning ? this.practice : this.recovery;
    return owner?.pilotWind(live) ?? live;
  }

  /** Read manual status before physics can disengage assist on a stall. A finished attempt freezes the flight. */
  beforeStep(state) { this.recovery?.checkAssist(state); return this.finished; }

  /** One physics slice: only the activity underway reads it. */
  update(dt, state) { this.landing.update(dt, state); this.course.update(state); this.practice?.update(dt, state); this.recovery?.update(dt, state); this.mission?.update(dt, state); }
}
