// On board: who or what a mission carries, and how the flight treats them. Tours, rescues and instrument flights
// carry passengers with names, reasons to fly and a temperament; cargo flights carry a load that can be shaken.
// A PayloadMonitor reads the flight state while the mission runs (hard pulls, drops, steep banks, stalls, low
// passes, the landing, the calm stretches and the sights) and keeps each passenger's comfort or the load's
// condition; at the end they rate the flight and leave reviews, and the pay carries a tip or a damage deduction.
// Pure and deterministic: the payload of a mission is drawn from its id, so the same people fly it every time.
import { formatMissionTime } from './mission.js';

export const PAYLOAD = Object.freeze({ jolt: 2.2, drop: 0.25, steepBank: 50, steepAfter: 2, lowAgl: 40, calmAfter: 20, firmSink: 300, hardSink: 600 });
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
function hash(key) { let h = 2166136261; for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length)];

const NAMES = ['Léa', 'Marc', 'Aurélie', 'Tomas', 'Inès', 'Noor', 'Pieter', 'Giulia', 'Hugo', 'Sanne', 'Mila', 'Jonas', 'Amara', 'Elio', 'Rosa', 'Kenji', 'Freya', 'Dario', 'Yara', 'Bastien', 'Odile', 'Ravi'];
const TRAITS = Object.freeze({ steady: 'wants a smooth ride', normal: 'is happy either way', thrill: 'is here for the thrills' });
const TOUR_LINES = ['wants to see the lake from above', 'is photographing every peak', 'has never flown in a small aircraft', 'is celebrating a birthday', 'came for the glacier', 'is sketching the valley', 'wants to spot the family chalet', 'is a retired pilot, watching your hands', 'gets queasy in steep turns', 'asked for the window seat'];
const IFR_LINES = ['flies this route every week', 'is late for a meeting in town', 'sleeps through take-off', 'is nervous about the cloud', 'is reading the in-flight magazine', 'wants to know if there will be turbulence'];
const LOADS = [
  { title: 'Six crates of glacier wine', fragile: true }, { title: 'Post and parcels for the valley', fragile: false }, { title: 'A crate of medical supplies', fragile: true },
  { title: 'Fresh cheese from the alpage', fragile: false }, { title: 'A spare rotor blade in a case', fragile: true }, { title: 'Ski-lift parts for the resort', fragile: false },
  { title: 'A crate of lake trout on ice', fragile: false }, { title: 'Laboratory glassware for the observatory', fragile: true },
];

/** The payload of a mission: { kind: 'passengers', people: [{ name, age, line, trait }], count } or { kind: 'cargo', title, fragile, line }, or null. */
export function payloadFor(mission) {
  if (!mission) return null;
  const r = rng(hash(mission.id));
  const person = (lines, trait = null) => ({ name: pick(r, NAMES), age: 18 + Math.floor(r() * 60), line: pick(r, lines), trait: trait ?? pick(r, ['steady', 'normal', 'normal', 'thrill']) });
  const unique = people => { const seen = new Set(); return people.map(p => { while (seen.has(p.name)) p = { ...p, name: pick(r, NAMES) }; seen.add(p.name); return p; }); };
  switch (mission.kind) {
    case 'tour': { const n = 2 + Math.floor(r() * 3); return { kind: 'passengers', people: unique(Array.from({ length: n }, () => person(TOUR_LINES))), count: n, sights: true }; }
    case 'rescue': return { kind: 'passengers', people: unique([{ ...person(['needs a gentle ride to the hospital'], 'steady'), role: 'patient' }, { ...person(['is the paramedic, watching the patient'], 'normal'), role: 'paramedic' }]), count: 2, sights: false };
    case 'ifr': { const count = 12 + Math.floor(r() * 60); return { kind: 'passengers', people: unique(Array.from({ length: 3 }, () => person(IFR_LINES))), count, sights: false }; }
    case 'emergency': { const n = 1 + Math.floor(r() * 2); return { kind: 'passengers', people: unique(Array.from({ length: n }, () => person(['is gripping the seat', 'keeps asking what the noise was', 'is very quiet'], 'steady'))), count: n, sights: false }; }
    case 'charter': { const job = mission.charter; if (!job) return null;
      if (job.load.kind === 'cargo') return { kind: 'cargo', title: job.load.title, fragile: !!job.load.fragile, line: job.load.fragile ? 'fragile: no hard pulls, and a soft landing' : 'well packed: a firm landing is fine, a hard one is not' };
      const n = Math.max(1, Math.min(4, job.load.count ?? 2)); return { kind: 'passengers', people: unique(Array.from({ length: n }, () => person(job.load.lines ?? TOUR_LINES))), count: job.load.count ?? n, sights: false }; }
    case 'cargo': { const load = pick(r, LOADS); return { kind: 'cargo', title: load.title, fragile: load.fragile, line: load.fragile ? 'fragile: no hard pulls, and a soft landing' : 'well packed: a firm landing is fine, a hard one is not' }; }
    default: return null;
  }
}
export const traitLine = trait => TRAITS[trait] ?? '';

const COST = Object.freeze({ jolt: 8, drop: 8, steep: 3, stall: 15, low: 5, firm: 8, hard: 25 });
const CARGO_COST = Object.freeze({ jolt: 12, drop: 12, steep: 0, stall: 10, low: 0, firm: 6, hard: 30 });
const REACTIONS = Object.freeze({
  jolt: ['"Whoa!"', '"Easy!"', 'a gasp from the back'], drop: ['"Oof—"', 'stomachs left behind'], steep: ['"Could we level off?"', 'a hand on the window'], stall: ['"What was that?"', 'a shriek'],
  low: ['"That was close!"', 'nervous laughter'], firm: ['"Well, we\'re down."'], hard: ['"My back!"', 'luggage everywhere'], smooth: ['"Lovely landing."', 'applause from the back'],
  view: ['"Oh, look!"', 'cameras out', '"There it is!"'], calm: ['a nap in the back', 'quiet in the cabin'], thrill: ['"Whoo! Again!"'],
});
const CARGO_REACTIONS = Object.freeze({ jolt: ['the load shifts', 'a crate thuds'], drop: ['something slides'], stall: ['the straps creak'], firm: ['the load settles'], hard: ['glass breaks in the back', 'the load slams down'], smooth: ['not a rattle'], calm: ['the load rides quietly'] });

/** Reads the flight while a mission runs and keeps the passengers' comfort or the load's condition. */
export class PayloadMonitor {
  constructor() { this.reset(); }
  reset() { this.payload = null; this.events = []; this.reaction = null; this.lastElapsed = 0; this.steep = 0; this.jolt = 0; this.low = 0; this.calm = 0; this.bonus = 0; this.landed = false; this.wasStalled = false; this.sights = []; }
  start(payload) { this.reset(); this.payload = payload ?? null; }
  get active() { return !!this.payload; }
  get cargo() { return this.payload?.kind === 'cargo'; }
  #hit(type, time, name = null) {
    const cost = ((this.cargo ? CARGO_COST : COST)[type] ?? 0) * (this.cargo && this.payload.fragile ? 1.5 : 1), r = rng(hash(`${this.payload.kind}:${type}:${this.events.length}`));
    this.events.push({ type, time, cost, name });
    const lines = (this.cargo ? CARGO_REACTIONS : REACTIONS)[type]; if (lines) this.reaction = { text: pick(r, lines), type, until: time + 3.5 };
  }
  /** Feed the state and the run each frame; the run's clock drives it. */
  update(state, run) {
    if (!this.payload || !run.active) return;
    const dt = run.elapsed - this.lastElapsed; if (!(dt > 0)) return; this.lastElapsed = run.elapsed;
    const t = run.elapsed, g = state.gForce ?? 1, kind = run.objective?.kind, nearGround = ['takeoff', 'land', 'hover', 'setdown', 'apron', 'clearance'].includes(kind);
    this.jolt = Math.max(0, this.jolt - dt); this.low = Math.max(0, this.low - dt);
    if (run.event?.type === 'objective' && this.payload.sights && !this.sights.includes(run.event.index) && ['waypoint', 'gate'].includes(run.mission.objectives[run.event.index]?.kind)) { this.sights.push(run.event.index); this.bonus += 3; this.#hit('view', t, run.event.name); }
    if (!state.grounded && this.jolt === 0 && (g > PAYLOAD.jolt || g < PAYLOAD.drop)) { this.#hit(g > PAYLOAD.jolt ? 'jolt' : 'drop', t); this.jolt = 2; }
    const bank = Math.abs(state.bank ?? 0) * 180 / Math.PI;
    if (!state.grounded && bank > PAYLOAD.steepBank) { this.steep += dt; if (this.steep >= PAYLOAD.steepAfter) { this.#hit('steep', t); this.steep = 0; } } else this.steep = 0;
    if (state.stalled && !this.wasStalled && !state.grounded) this.#hit('stall', t); this.wasStalled = !!state.stalled;
    const agl = state.position.y - run.groundAt(state.position.x, state.position.z);
    if (!state.grounded && !nearGround && this.low === 0 && agl < PAYLOAD.lowAgl && (state.airspeed ?? state.speed ?? 0) > 30) { this.#hit('low', t); this.low = 10; }
    const level = !state.grounded && bank < 15 && Math.abs(g - 1) < 0.3;
    if (level) { this.calm += dt; if (this.calm >= PAYLOAD.calmAfter) { this.calm = 0; this.bonus += 2; this.#hit('calm', t); } } else this.calm = 0;
    if (run.touchdown && !this.landed) { this.landed = true; const fpm = run.touchdown.sink * 196.85; this.#hit(fpm > PAYLOAD.hardSink ? 'hard' : fpm > PAYLOAD.firmSink ? 'firm' : 'smooth', t); }
    if (this.reaction && t > this.reaction.until) this.reaction = null;
  }
  /** Each passenger's comfort (0–100) and mood; the load's condition. */
  moods() {
    if (!this.payload) return [];
    if (this.cargo) { const c = this.condition; return [{ name: this.payload.title, comfort: c, mood: c >= 80 ? 'happy' : c >= 50 ? 'meh' : 'unhappy' }]; }
    return this.payload.people.map(p => {
      let c = 100 + this.bonus;
      for (const e of this.events) { const f = p.trait === 'steady' ? 1.5 : p.trait === 'thrill' && ['jolt', 'drop', 'steep', 'low'].includes(e.type) ? -0.25 : 1; c -= e.cost * f; }
      c = clamp(Math.round(c)); return { name: p.name, comfort: c, mood: c >= 75 ? 'happy' : c >= 45 ? 'meh' : 'unhappy', trait: p.trait };
    });
  }
  get condition() { return this.cargo ? clamp(100 - this.events.reduce((n, e) => n + e.cost, 0)) : null; }
  /** The overall figure: average passenger comfort, or the load's condition. */
  get comfort() { const m = this.moods(); return m.length ? Math.round(m.reduce((n, x) => n + x.comfort, 0) / m.length) : null; }
  get rating() { const c = this.comfort; return c === null ? null : Math.max(0, Math.min(5, Math.round(c / 20))); }
  /** { kind, comfort, rating, condition } for the result and the pay. */
  snapshot() { return this.payload ? { kind: this.payload.kind, comfort: this.comfort, rating: this.rating, condition: this.condition, events: this.events.length } : null; }
}

/** The pay factor a payload earns: a tip for a flight passengers loved, a deduction for a shaken load or a miserable cabin. */
export function payloadPayFactor(result) {
  const p = result?.payload; if (!p || !Number.isFinite(p.comfort)) return 1;
  if (p.kind === 'cargo') return p.comfort >= 100 ? 1.1 : p.comfort < 50 ? 0.7 : p.comfort < 80 ? 0.9 : 1;
  return p.comfort >= 90 ? 1.1 : p.comfort < 40 ? 0.8 : 1;
}
export const payloadPayLine = result => { const p = result?.payload, f = payloadPayFactor(result); if (!p || f === 1) return ''; return p.kind === 'cargo' ? (f > 1 ? 'Delivered intact: +10%.' : `Damaged load: ${Math.round((1 - f) * 100)}% withheld.`) : f > 1 ? 'The passengers tipped: +10%.' : 'Unhappy passengers: 20% withheld.'; };

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const MOOD_ICON = Object.freeze({ happy: 'smile', meh: 'meh', unhappy: 'frown' });
/** The brief's On board section. */
export function payloadBriefMarkup(payload) {
  if (!payload) return '';
  if (payload.kind === 'cargo') return `<h4 class="mission-objectives-title">On board</h4><ul class="on-board"><li><i data-lucide="package"></i><span><strong>${escape(payload.title)}</strong> · ${escape(payload.line)}. Delivered intact it pays 10% more; shaken, less.</span></li></ul>`;
  const extra = payload.count > payload.people.length ? `<li><i data-lucide="users"></i><span><strong>${payload.count} passengers</strong> in the cabin; three of them will leave a review.</span></li>` : '';
  return `<h4 class="mission-objectives-title">On board</h4><ul class="on-board">${extra}${payload.people.map(p => `<li><i data-lucide="user"></i><span><strong>${escape(p.name)}, ${p.age}</strong>${p.role ? ` (${escape(p.role)})` : ''} ${escape(p.line)} and ${escape(traitLine(p.trait))}.</span></li>`).join('')}</ul><p class="dialog-note">Hard pulls, drops, steep banks, stalls, low passes and a hard landing cost comfort; calm stretches${payload.sights ? ' and the sights' : ''} win it back. A cabin that loved the flight tips 10%.</p>`;
}
/** The in-flight row: faces (or the load), a label, and the latest reaction. */
export function payloadRowView(monitor) {
  if (!monitor?.active) return null;
  const moods = monitor.moods(), c = monitor.comfort;
  if (monitor.cargo) return { icons: [c >= 80 ? 'package-check' : c >= 50 ? 'package' : 'package-x'], label: `${monitor.payload.title} · ${c >= 100 ? 'intact' : c >= 80 ? 'riding well' : c >= 50 ? 'shaken' : 'damaged'} ${c}%`, reaction: monitor.reaction?.text ?? '', mood: moods[0].mood };
  const happy = moods.filter(m => m.mood === 'happy').length;
  return { icons: moods.map(m => MOOD_ICON[m.mood]), label: `${monitor.payload.count > moods.length ? `${monitor.payload.count} passengers` : `${happy} of ${moods.length} happy`} · comfort ${c}%`, reaction: monitor.reaction?.text ?? '', mood: c >= 75 ? 'happy' : c >= 45 ? 'meh' : 'unhappy' };
}
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
/** The reviews on the result: { title, rating, line, reviews: [{ name, stars, text }] }. */
export function payloadResultView(monitor, run) {
  if (!monitor?.active) return null;
  const ev = monitor.events, worst = [...ev].filter(e => e.cost > 0).sort((a, b) => b.cost - a.cost)[0], landing = ev.find(e => ['smooth', 'firm', 'hard'].includes(e.type)), view = ev.find(e => e.type === 'view');
  const done = run.status === 'complete';
  if (monitor.cargo) {
    const c = monitor.condition, text = c >= 100 ? 'Delivered without a rattle.' : c >= 80 ? 'Delivered, riding a little loose.' : c >= 50 ? `Shaken: ${worst ? describe(worst) : 'a rough ride'}.` : `Damaged: ${worst ? describe(worst) : 'a rough ride'}.`;
    return { title: monitor.payload.title, rating: monitor.rating, line: `${done ? text : 'Not delivered.'} Condition ${c}%.`, reviews: [] };
  }
  const reviews = monitor.moods().map((m, i) => {
    const p = monitor.payload.people[i], r = rng(hash(`${run.mission.id}:${p.name}:${m.comfort}`)), s = Math.max(0, Math.min(5, Math.round(m.comfort / 20)));
    const bits = [];
    if (!done) bits.push(pick(r, ['We never got there.', 'Not the flight I booked.']));
    else if (m.mood === 'happy') bits.push(pick(r, ['Wonderful.', 'Would fly again tomorrow.', 'Smooth as glass.', 'Exactly what I hoped for.']));
    else if (m.mood === 'meh') bits.push(pick(r, ['Fine, mostly.', 'We arrived.', 'Some of it was lovely.']));
    else bits.push(pick(r, ['Never again.', 'I was frightened.', 'My stomach is still up there.']));
    if (view && m.mood !== 'unhappy') bits.push(`${view.name} from the air was the best of it.`);
    if (worst && worst.cost > 0 && (m.mood !== 'happy' || p.trait === 'steady')) bits.push(p.trait === 'thrill' && ['jolt', 'drop', 'steep', 'low'].includes(worst.type) ? `That ${describe(worst)} at ${formatMissionTime(worst.time)} was the highlight.` : `That ${describe(worst)} at ${formatMissionTime(worst.time)} I could have done without.`);
    if (landing) bits.push(landing.type === 'smooth' ? 'A lovely landing.' : landing.type === 'firm' ? 'A firm arrival.' : 'And that landing!');
    return { name: p.name, stars: s, starsText: stars(s), text: bits.join(' ') };
  });
  const c = monitor.comfort, happy = reviews.filter(x => x.stars >= 4).length;
  return { title: monitor.payload.count > reviews.length ? `${monitor.payload.count} passengers` : `${reviews.length} passenger${reviews.length === 1 ? '' : 's'}`, rating: monitor.rating, line: `${happy} of ${reviews.length} would fly again · comfort ${c}%`, reviews };
}
const describe = e => ({ jolt: 'hard pull', drop: 'drop', steep: 'steep bank', stall: 'stall', low: 'low pass', firm: 'firm landing', hard: 'hard landing' })[e.type] ?? e.type;
