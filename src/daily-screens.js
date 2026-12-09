// The words and markup of the daily challenge: its card on the Missions screen and in its own dialog, the flight
// card's entry, and the result's lines. Pure functions of a dailyView (src/daily-challenge.js): no DOM.
import { MISSION_KINDS, DIFFICULTY } from './mission-catalog.js';
import { aircraftType } from './fleet.js';
import { region } from './regions.js';
import { formatMissionTime } from './mission.js';
import { starsMarkup } from './mission-screens.js';

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const WIND_WORDS = Object.freeze({ calm: 'calm air', breeze: 'a steady breeze', gusts: 'gusting wind' });
export const WEATHER_WORDS = Object.freeze({ clear: 'clear skies', golden: 'golden hour', overcast: 'cloud cover' });
const shortDay = key => new Date(key).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).slice(0, 2);

/** The setup in one line: aircraft, wind and light. */
export const dailySetupText = v => `${aircraftType(v.aircraft).name} · ${WIND_WORDS[v.wind]} · ${WEATHER_WORDS[v.weather]}`;

/** The flight card's entry. */
export const dailyEntryText = v => `Today's challenge · ${v.mission.name}`;

/** The week strip: seven days, stars where completed, today outlined. */
export function historyMarkup(v) {
  return `<ol class="daily-week" aria-label="This week's challenges">${v.history.map(d => `<li class="${d.today ? 'today' : ''} ${d.stars !== null ? 'done' : ''}" title="${d.key}${d.stars !== null ? `: ${d.stars} star${d.stars === 1 ? '' : 's'}` : d.runs ? ': flown, not completed' : ''}"><span>${shortDay(d.key)}</span><b>${d.stars !== null ? '★'.repeat(d.stars) || '✓' : d.runs ? '·' : ''}</b></li>`).join('')}</ol>`;
}

/** The daily card: on the Missions screen (`compact`) and as its own dialog. */
export function dailyCardMarkup(v, { typeId = null, compact = false } = {}) {
  const m = v.mission, kind = MISSION_KINDS[m.kind], type = aircraftType(v.aircraft);
  const best = v.best ? `<div><span>Best today</span><strong>${v.best.score.toLocaleString('en')} ${starsMarkup(v.best.stars)}</strong></div>` : `<div><span>Best today</span><strong>—</strong></div>`;
  const stats = `<div class="daily-stats">${best}<div><span>Runs today</span><strong>${v.runs}</strong></div><div><span>Streak</span><strong>${v.streak} <small>day${v.streak === 1 ? '' : 's'}</small></strong></div><div><span>Days completed</span><strong>${v.completedDays}</strong></div></div>`;
  const head = `<div class="daily-head"><span class="daily-eyebrow"><i data-lucide="calendar-check"></i>${escape(v.title)}</span><span class="mission-kind"><i data-lucide="${kind.icon}"></i>${kind.label} · ${DIFFICULTY[m.difficulty]}</span></div>
    <strong class="daily-name">${escape(m.name)}</strong><p class="daily-tagline">${escape(m.tagline)}</p>
    <p class="daily-setup">Everyone flies it today in the <strong>${escape(type.name)}</strong> in ${WIND_WORDS[v.wind]} under ${WEATHER_WORDS[v.weather]}, over ${escape(region(m.region)?.name ?? '')}. Par ${formatMissionTime(m.par)}.${typeId && typeId !== v.aircraft ? ` Starting it switches you to the ${escape(type.name)}.` : ''}</p>`;
  const button = `<button class="primary-btn" id="start-daily">${v.best ? 'Fly it again' : "Fly today's challenge"} <i data-lucide="arrow-up-right"></i></button>`;
  if (compact) return `<section class="daily-card">${head}${stats}${historyMarkup(v)}${button}</section>`;
  return `<div class="dialog-body daily-body"><section class="daily-card">${head}${stats}${historyMarkup(v)}${button}</section>
    <p class="dialog-note">A new challenge every day at midnight UTC: the kinds take turns, and the mission, wind and light are drawn from the date, so everyone gets the same one. The mission's own rules, objectives and scoring apply; its best in the catalog counts too. Your wind and weather return when the challenge ends.</p></div>`;
}

/** The result's status line and sentence for a daily run. */
export function dailyResultView(v, record) {
  const status = record.improved ? (record.first ? 'Daily challenge · completed' : 'Daily challenge · best today') : 'Daily challenge';
  const text = v.best ? `Today's best ${v.best.score.toLocaleString('en')} in ${v.runs} run${v.runs === 1 ? '' : 's'}; streak ${v.streak} day${v.streak === 1 ? '' : 's'}.` : `${v.runs} run${v.runs === 1 ? '' : 's'} today, none completed yet.`;
  return { status, text };
}
