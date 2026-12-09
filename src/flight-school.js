// Flight school: the graded lessons of the catalog (kind 'lesson', in order), which pass one at a time, the next
// unlocking as the one before is passed, and graduate the pilot when all are passed (a career rating). Pure
// functions of the mission progress; the screens are DOM-free strings main.js places.
import { MISSIONS, DIFFICULTY } from './mission-catalog.js';
import { aircraftType } from './fleet.js';
import { formatMissionTime } from './mission.js';
import { starsMarkup } from './mission-screens.js';

export const LESSONS = Object.freeze(MISSIONS.filter(m => m.kind === 'lesson').sort((a, b) => a.lesson - b.lesson));
const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Each lesson with whether it is passed, locked (the one before not yet passed) or the next to fly, and its best. */
export function lessonStatus(progress = {}) {
  let nextFound = false;
  return LESSONS.map((m, i) => {
    const best = progress[m.id] ?? null, passed = !!best, locked = i > 0 && !progress[LESSONS[i - 1].id];
    const next = !passed && !locked && !nextFound; if (next) nextFound = true;
    return { mission: m, lesson: m.lesson, passed, locked, next, stars: best?.stars ?? 0, score: best?.score ?? null, time: best?.time ?? null };
  });
}
export const isLocked = (mission, progress = {}) => !!lessonStatus(progress).find(s => s.mission.id === mission.id)?.locked;
export const nextLesson = (progress = {}) => lessonStatus(progress).find(s => s.next)?.mission ?? null;
export function schoolSummary(progress = {}) {
  const s = lessonStatus(progress), passed = s.filter(x => x.passed).length;
  return { passed, total: s.length, graduated: passed === s.length && s.length > 0, stars: s.reduce((n, x) => n + x.stars, 0), maxStars: s.length * 3, next: s.find(x => x.next)?.mission ?? null };
}
export const graduated = progress => schoolSummary(progress).graduated;

/** The school's card at the top of the Missions screen: the next lesson, or the graduation. */
export function schoolCardMarkup(progress = {}) {
  const sum = schoolSummary(progress), next = sum.next;
  const line = sum.graduated ? 'Graduated: every lesson passed. The ratings are yours to earn.' : next ? `Next: lesson ${next.lesson}, ${escape(next.name)} · ${escape(next.tagline)}` : '';
  void sum.total;
  return `<button class="school-entry" id="open-school"><span class="school-entry-main"><i data-lucide="graduation-cap"></i><span><strong>Flight school · ${sum.passed} of ${sum.total} lessons passed</strong><span>${line}</span></span></span><span class="career-entry-go">${sum.graduated ? 'Lessons' : 'Learn to fly'} <i data-lucide="arrow-up-right"></i></span></button>`;
}

/** The Flight school screen: the ladder of lessons with their state, each opening its brief when unlocked. */
export function schoolScreenMarkup(progress = {}, { typeId = null } = {}) {
  const sum = schoolSummary(progress), status = lessonStatus(progress);
  const head = `<div class="mission-totals school-totals"><div><span>Lessons passed</span><strong>${sum.passed} <small>of ${sum.total}</small></strong></div><div><span>Stars</span><strong>${sum.stars} <small>of ${sum.maxStars}</small></strong></div><div><span>Status</span><strong class="school-status">${sum.graduated ? 'Graduated' : sum.passed ? 'Student' : 'New pilot'}</strong></div></div>
    <p class="mission-intro">${sum.graduated ? 'Every lesson passed. Fly any lesson again for a better grade, or take what you learned to the missions and the career.' : `${sum.total} lessons at Alpine Field, one unlocking the next: the radio and the taxi, straight and level, turns, climbs and descents, the circuit, the radio arrival, slow flight, a navigation flight, then a crosswind, an engine failure, an instrument approach and the helicopter. Your instructor talks on the radio; every lesson ends with a debrief. Pass each with any score; three stars is a distinction. Graduating earns a career rating.`}</p>`;
  const rows = status.map(s => { const m = s.mission, cls = s.passed ? 'passed' : s.locked ? 'locked' : 'next';
    return `<button class="lesson ${cls}" data-mission="${m.id}" ${s.locked ? 'disabled' : ''} aria-label="Lesson ${m.lesson}: ${escape(m.name)}${s.locked ? ', locked' : s.passed ? ', passed' : ''}"><span class="lesson-number"><i data-lucide="${s.passed ? 'circle-check' : s.locked ? 'lock' : 'graduation-cap'}"></i><b>${m.lesson}</b></span><span class="lesson-main"><strong>${escape(m.name)}</strong><span>${escape(m.tagline)}</span><small>${escape(m.objectives.map(o => o.name).join(' · '))}</small></span><span class="lesson-end">${s.passed ? `${starsMarkup(s.stars)}<small>${s.score.toLocaleString('en')}${s.time !== null ? ` · ${formatMissionTime(s.time)}` : ''}</small>` : s.locked ? `<small>Pass lesson ${m.lesson - 1} first</small>` : `<small>${DIFFICULTY[m.difficulty]} · par ${formatMissionTime(m.par)}</small>`}</span></button>`; }).join('');
  return `<div class="dialog-body school-body">${head}<div class="lessons">${rows}</div><p class="dialog-note">Lessons are flown in the ${escape(aircraftType('trainer').name)} (the last in the ${escape(aircraftType('helicopter').name)}); starting one switches to it. Your scores are kept with the missions on this browser.</p></div>`;
}
