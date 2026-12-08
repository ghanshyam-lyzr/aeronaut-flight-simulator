// First-flight coach: four steps shown once to a new pilot, each completed by doing it in the air (read from flight
// state, never from keys, so keyboard, mouse and touch all count). Finishing or skipping is remembered on this browser.
import { browserStorage } from './settings.js';

export const COACH_KEY = 'aeronaut-first-flight';
const DEG = Math.PI / 180;

/** Step copy for fixed-wing and rotorcraft, keyboard and touch. `done` reads flight state against the step's start. */
export const COACH_STEPS = [
  { id: 'control', title: 'Take control',
    text: ({ heli, touch }) => `${heli ? 'Hover hold' : 'Flight assist'} is flying for you. ${touch ? 'Tap Take control in the flight card' : 'Press Space'} to fly by hand.`,
    done: s => !s.autopilot },
  { id: 'pitch', title: ({ heli }) => heli ? 'Tilt the cyclic' : 'Nose up, nose down',
    text: ({ heli, touch }) => touch ? `Drag the round ${heli ? 'cyclic' : 'yoke'} up or down.` : `Hold W or S${heli ? ' to tilt forward or back' : ' to lower or raise the nose'}. Small inputs go a long way.`,
    done: (s, start) => Math.abs(s.pitch - start.pitch) > 4 * DEG },
  { id: 'turn', title: ({ heli }) => heli ? 'Turn' : 'Bank to turn',
    text: ({ heli, touch, aerobatic }) => touch ? `Drag the ${heli ? 'cyclic' : 'yoke'} left or right and hold the bank until the heading swings.`
      : heli ? 'Hold A or D to tilt sideways; Q and E turn the nose.'
      : aerobatic ? 'Tap A or D to bank, then ease back with S to pull round. Space levels the wings.' : 'Hold A or D to bank; the aircraft turns while banked.',
    // Banking is the lesson; a helicopter yawing round with Q / E turns without banking.
    done: (s, start) => Math.abs(s.bank) > 20 * DEG || Math.abs(Math.atan2(Math.sin(s.heading - start.heading), Math.cos(s.heading - start.heading))) > 15 * DEG },
  { id: 'power', title: ({ heli }) => heli ? 'Collective' : 'Power',
    text: ({ heli, touch }) => `${touch ? 'Tap + or −' : 'Hold Shift or Ctrl'} to ${heli ? 'raise or lower the collective and climb or sink' : 'add or reduce throttle'}.`,
    done: (s, start) => Math.abs(s.throttle - start.throttle) > 0.08 },
];

export class FirstFlightCoach {
  constructor(storage = browserStorage()) {
    this.storage = storage;
    let seen = false;
    try { seen = storage?.getItem(COACH_KEY) === 'done'; } catch { /* blocked storage: coach once per visit */ }
    this.step = seen ? COACH_STEPS.length : 0;
    this.start = null;
    this.finishedAt = null;
  }

  get active() { return this.step < COACH_STEPS.length; }

  /** Begin again from the first step (from the controls dialog). */
  restart() { this.step = 0; this.start = null; this.finishedAt = null; }

  skip() { this.step = COACH_STEPS.length; this.finishedAt = null; this.remember(); }

  remember() { try { this.storage?.setItem(COACH_KEY, 'done'); } catch { /* never interrupts a flight */ } }

  /**
   * Advance on flight state. `live` is false while paused, under a dialog, on the ground, crashed or in a mission:
   * the coach then waits, and the step's reference is taken afresh when flying resumes.
   * Returns 'advanced' or 'finished' on a change, otherwise null.
   */
  update(state, live) {
    if (!this.active) return null;
    if (!live) { this.start = null; return null; }
    if (!this.start) { this.start = { pitch: state.pitch, heading: state.heading, throttle: state.throttle }; return null; }
    if (!COACH_STEPS[this.step].done(state, this.start)) return null;
    this.step++;
    this.start = { pitch: state.pitch, heading: state.heading, throttle: state.throttle };
    if (this.active) return 'advanced';
    this.remember();
    return 'finished';
  }

  /** What the card shows for the current step. */
  view({ heli = false, touch = false, aerobatic = false } = {}) {
    if (!this.active) return null;
    const step = COACH_STEPS[this.step], ctx = { heli, touch, aerobatic };
    return { index: this.step, total: COACH_STEPS.length, id: step.id,
      title: typeof step.title === 'function' ? step.title(ctx) : step.title, text: step.text(ctx) };
  }
}
