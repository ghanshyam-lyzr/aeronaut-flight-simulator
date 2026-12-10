// The words and markup of the mission screens: the Missions list, a mission's brief, the in-flight card and the
// result. Pure functions of the catalog, the progress and a run: no DOM, so main.js only places the strings.
import { airportById } from './airports.js';
import { splitText } from './ghost.js';
import { MISSION_KINDS, DIFFICULTY, missionsOfKind, missionDestination, missionLength, missionById, nextMission } from './mission-catalog.js';
import { missionTotals } from './mission-progress.js';
import { aircraftType } from './fleet.js';
import { region } from './regions.js';
import { FIGURES, formatMissionTime } from './mission.js';

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const km = m => `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km`;
const feet = m => Math.round(m * 3.28084);

export const starsMarkup = (n, max = 3) => `<span class="mission-stars" aria-label="${n} of ${max} stars">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'earned' : ''}"></i>`).join('')}</span>`;
const difficultyMarkup = d => `<span class="mission-difficulty" title="${DIFFICULTY[d]}">${Array.from({ length: 3 }, (_, i) => `<b class="${i < d ? 'on' : ''}"></b>`).join('')}${DIFFICULTY[d]}</span>`;

/** One mission card for the list. */
export function missionCardMarkup(mission, progress, typeId, pay = null) {
  const kind = MISSION_KINDS[mission.kind], best = progress[mission.id], rec = aircraftType(mission.aircraft.recommended);
  const flown = typeId === rec.id;
  return `<button class="mission-card ${best ? 'done' : ''}" data-mission="${mission.id}" aria-label="${escape(mission.name)}: ${escape(kind.label)}, ${DIFFICULTY[mission.difficulty].toLowerCase()}">`
    + `<span class="mission-card-top"><span class="mission-kind"><i data-lucide="${kind.icon}"></i>${kind.label}</span>${best ? starsMarkup(best.stars) : difficultyMarkup(mission.difficulty)}</span>`
    + `<strong>${escape(mission.name)}</strong><span class="mission-tagline">${escape(mission.tagline)}</span>`
    + `<span class="mission-card-foot"><span>${escape(region(mission.region)?.name ?? '')}</span><span class="${flown ? 'flown' : ''}">${escape(rec.name)}${flown ? ' · selected' : ''}</span>${pay ? `<span class="mission-pay-tag ${pay === 'unpaid' ? 'unpaid' : ''}">${escape(pay)}</span>` : ''}${best ? `<span class="mission-best">Best ${best.score.toLocaleString('en')}</span>` : `<span class="mission-par">Par ${formatMissionTime(mission.par)}</span>`}</span></button>`;
}

/** The Missions screen body: totals, then every kind with its missions. */
export function missionsScreenMarkup({ missions, progress, typeId, career = null, daily = '', jobs = '', payOf = null }) {
  const totals = missionTotals(progress, missions);
  const sections = Object.entries(MISSION_KINDS).map(([id, kind]) => {
    const list = id === 'lesson' ? [] : missionsOfKind(id).filter(m => missions.includes(m));
    if (!list.length) return '';
    return `<section class="mission-section"><h3 class="dialog-section-title mission-section-title"><i data-lucide="${kind.icon}"></i>${kind.label}s <span>${escape(kind.summary)}</span></h3><div class="mission-grid">${list.map(m => missionCardMarkup(m, progress, typeId, payOf ? payOf(m) : null)).join('')}</div></section>`;
  }).join('');
  return `<div class="dialog-body missions-body"><div class="mission-totals"><div><span>Missions flown</span><strong>${totals.completed} <small>of ${totals.total}</small></strong></div><div><span>Stars</span><strong>${totals.stars} <small>of ${totals.maxStars}</small></strong></div><div><span>Career points</span><strong>${totals.score.toLocaleString('en')}</strong></div></div>`
    + daily + jobs + (career ? `<button class="career-entry" id="open-career"><span class="career-entry-main"><i data-lucide="id-card"></i><span><strong>${escape(career.name)}</strong><span>${escape(career.line)}</span></span></span><span class="career-entry-go">Career <i data-lucide="arrow-up-right"></i></span></button>` : '')
    + `<p class="mission-intro">Every mission has a briefing, objectives on the card and in the world, a score out of 1,500 and a result. Fly it in the aircraft it was written for, or any that suits it; bests are kept on this browser.</p>${sections}</div>`;
}

const objectiveLine = o => {
  switch (o.kind) {
    case 'takeoff': return `${o.name}.`;
    case 'waypoint': return `${o.name}: fly within ${o.radius} m of the beacon, ${feet(o.y).toLocaleString('en')} ft marker.`;
    case 'gate': return `${o.name}: through the ${o.width} × ${o.height} m opening, front to back.`;
    case 'land': return `${o.name}: touch down on the runway, gear down and gently, then stop.`;
    case 'hover': return `${o.name}: hover within ${o.radius} m, under ${o.maxAgl} m above the ground, for ${o.seconds} s.`;
    case 'setdown': return `${o.name}: land inside the ${o.radius} m circle and stop.`;
    case 'altitude': return `${o.name}: reach ${o.above.toLocaleString('en')} m (${feet(o.above).toLocaleString('en')} ft) above sea level.`;
    case 'figure': return `${o.name}: ${FIGURES[o.figure].steps.join(', ').toLowerCase()}.`;
    case 'descend': return `${o.name}: come down to ${o.below.toLocaleString('en')} m (${feet(o.below).toLocaleString('en')} ft) above sea level.`;
    case 'clearance': return `${o.name}${o.tip ? `: ${o.tip.toLowerCase()}` : ''}.`;
    case 'mayday': return `${o.name} on the radio: ${(o.tip ?? 'press X when the call is offered').toLowerCase()}. ATC names the nearest field and clears you to land.`;
    case 'divert': return `${o.name}: ${o.airports.map(id => airportById(id)?.name ?? id).join(' or ')}, whichever ATC names. Touch down on the runway, gear down and gently, then stop.`;
    case 'steady': return `${o.name}: within ${o.altitude} m and ${o.heading}° of where you begin, for ${o.seconds} s.`;
    case 'turn': return `${o.name}: bank between ${o.bankMin}° and ${o.bankMax}°.`;
    case 'slow': return `${o.name}: below ${Math.round(o.below * 1.94384)} kt, without a stall.`;
    case 'airway': return `${o.name}: ${o.from} to ${o.to} on ${o.airway}, course ${String(o.course).padStart(3, '0')}, ${o.distance} NM, within ${(o.corridor / 1852).toFixed(1)} NM of the centreline at or above ${o.mea.toLocaleString('en')} ft.`;
  }
  return o.name;
};

/** The brief: eyebrow, aircraft, text, objectives, limits, scoring and either the start button or why not. */
export function missionBriefMarkup({ mission, type, progress, availability, extra = '' }) {
  const kind = MISSION_KINDS[mission.kind], rec = aircraftType(mission.aircraft.recommended), best = progress[mission.id], dest = missionDestination(mission), length = missionLength(mission);
  const limits = [mission.limits.ceiling ? `stay below ${mission.limits.ceiling.toLocaleString('en')} m` : '', mission.limits.floor ? `stay above ${mission.limits.floor} m over the ground` : '', `finish within ${formatMissionTime(mission.limits.time ?? mission.par * 3)}`].filter(Boolean).join(' · ');
  const recommend = type.id === rec.id ? `<p>The ${escape(rec.name)} is the aircraft this mission was written for.</p>`
    : `<p class="mission-caution"><i data-lucide="plane"></i><span>Written for the ${escape(rec.name)}. You fly the ${escape(type.name)} unless you switch.</span></p><button class="secondary-btn" data-mission-aircraft="${rec.id}">Switch to the ${escape(rec.name)} <i data-lucide="plane"></i></button>`;
  const eyebrow = `${kind.label} · ${DIFFICULTY[mission.difficulty]} · ${escape(region(mission.region)?.name ?? '')}${length > 500 ? ` · ${km(length)}` : ''} · par ${formatMissionTime(mission.par)}`;
  const body = `<span class="landing-eyebrow">${eyebrow}</span><h3>${escape(mission.name)}</h3><p class="mission-brief-tagline">${escape(mission.tagline)}</p>`
    + mission.briefing.map(p => `<p>${escape(p)}</p>`).join('') + recommend + extra
    + `<h4 class="mission-objectives-title">Objectives</h4><ol class="mission-objectives">${mission.objectives.map(o => `<li>${escape(objectiveLine(o))}</li>`).join('')}</ol>`
    + `<p class="dialog-note">${escape(limits)}. Score: 500 for finishing, up to 500 for time against par, up to 500 for precision (${mission.kind === 'ifr' ? 'the airway centreline and the landing' : dest || mission.kind === 'emergency' ? 'the landing' : 'clean gates and figures'}), less hard pulls and stalls. Three stars from 1,350; two from 1,050.${mission.kind === 'ifr' ? ' Instrument flights score the airway centreline first: time within the corridor at or above the minimum altitude.' : ''}${best ? ` Your best: ${best.score.toLocaleString('en')} points, ${starsMarkup(best.stars)} in ${best.time === null ? '—' : formatMissionTime(best.time)}.` : ''}</p>`
    + (availability.available ? `<button class="primary-btn" id="start-mission" data-mission="${mission.id}">Start the mission <i data-lucide="arrow-up-right"></i></button>`
      : `<p class="mission-caution unavailable" role="note"><i data-lucide="triangle-alert"></i><span>Not in the ${escape(type.name)}: ${escape(availability.reason.charAt(0).toLowerCase() + availability.reason.slice(1))}.</span></p>`)
    + `<button class="secondary-btn" data-next-dialog="missions">All missions <i data-lucide="arrow-up-right"></i></button>`;
  return `<div class="dialog-body landing-brief mission-brief">${body}</div>`;
}

const turnWord = (g, { touch = false } = {}) => { const deg = Math.round(Math.abs(g.relative) * 180 / Math.PI); return deg > 8 ? `Turn ${g.relative > 0 ? 'right' : 'left'} ${deg}°` : ''; };
const distanceText = d => d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`;

/** What the in-flight card shows for a run: phase line, next reading, a cue and the objective line. */
export function missionCardView(run, g, state) {
  const m = run.mission, total = run.total, done = run.finished;
  const phase = done ? (run.status === 'complete' ? 'Mission complete' : 'Mission ended') : g ? `${g.number} / ${total} · ${g.name}` : '';
  const pips = Array.from({ length: total }, (_, i) => i < run.next ? 'done' : i === run.next ? 'next' : '');
  let cue = '', objective = '', nextLabel = 'Next', nextValue = '—';
  if (g && !done) {
    const heightCue = h => Math.abs(h) > 60 ? `${feet(Math.abs(h)).toLocaleString('en')} ft ${h > 0 ? 'high' : 'low'}` : '';
    switch (g.kind) {
      case 'takeoff': cue = state.grounded ? (run.profile.helicopter ? 'Raise collective to lift off' : 'Full power · rotate at takeoff speed') : 'Climb away · keep the wings level'; objective = g.name; break;
      case 'waypoint': { nextLabel = 'To beacon'; nextValue = distanceText(g.distance); const turn = turnWord(g), h = heightCue(g.height);
        cue = turn ? `${turn} toward ${g.name}` : h ? `${h} · ${g.height > 0 ? 'ease the nose down' : 'climb'} to the ring` : `${g.name} ahead · ${distanceText(g.distance)}`; objective = `Fly within ${g.radius} m of the beacon`; break; }
      case 'gate': { nextLabel = 'To gate'; nextValue = distanceText(g.distance); const turn = turnWord(g), h = heightCue(g.height);
        cue = g.distance < 60 && g.relative > Math.PI / 2 ? `${g.name} is behind you · turn back` : turn ? `${turn} toward ${g.name}` : h ? `${h} · ${g.height > 0 ? 'ease the nose down' : 'raise the nose'}` : `${g.name} straight ahead · hold it steady`; objective = 'Through the opening, front to back, in order'; break; }
      case 'hover': { nextLabel = 'Hover held'; nextValue = `${Math.min(g.seconds, g.held).toFixed(1)} / ${g.seconds} s`; const turn = turnWord(g);
        cue = g.distance > g.radius ? (turn ? `${turn} · ${distanceText(g.distance)} to the spot` : `${distanceText(g.distance)} to the spot · slow down`) : `Over the spot · hold under ${g.maxAgl} m and still`; objective = `Within ${g.radius} m, under ${g.maxAgl} m, ${g.seconds} s`; break; }
      case 'setdown': { nextLabel = 'To circle'; nextValue = distanceText(g.distance); const turn = turnWord(g);
        cue = g.distance > g.radius ? (turn ? `${turn} · ${distanceText(g.distance)} to the circle` : `${distanceText(g.distance)} to the circle · ease it down`) : state.grounded ? `Down · hold still (${Math.min(1.5, g.settled).toFixed(1)} / 1.5 s)` : 'Inside the circle · lower collective gently'; objective = `Land inside the ${g.radius} m circle and stop`; break; }
      case 'altitude': nextLabel = 'Altitude'; nextValue = `${feet(state.position.y).toLocaleString('en')} ft`; cue = `Climb to ${feet(g.above).toLocaleString('en')} ft · ${feet(-g.height).toLocaleString('en')} ft to go`; objective = `Reach ${g.above.toLocaleString('en')} m above sea level`; break;
      case 'airway': { const nm = Math.abs(g.cross) / 1852, side = g.cross > 0 ? 'R' : 'L', course = String(g.course).padStart(3, '0'); nextLabel = 'Off track'; nextValue = nm < 0.05 ? 'On track' : `${nm.toFixed(1)} NM ${side}`;
        cue = g.belowMea ? `Below the minimum altitude · climb to ${g.mea.toLocaleString('en')} ft` : Math.abs(g.cross) > g.corridor ? `Off the airway · turn ${g.cross > 0 ? 'left' : 'right'} to regain ${g.airway}, course ${course}` : `${g.airway} · course ${course} to ${g.to} · ${distanceText(g.distance)}`;
        objective = `${g.airway} ${g.from} → ${g.to} · MEA ${g.mea.toLocaleString('en')} ft · ${g.total > 0 ? `${Math.round(g.on / g.total * 100)}% on track` : 'on the needles'}`; break; }
      case 'descend': nextLabel = 'Altitude'; nextValue = `${feet(state.position.y).toLocaleString('en')} ft`; cue = `Descend to ${feet(g.below).toLocaleString('en')} ft · ${feet(g.height).toLocaleString('en')} ft to go`; objective = `Come down to ${g.below.toLocaleString('en')} m above sea level`; break;
      case 'clearance': nextLabel = 'Radio'; nextValue = g.given ? 'Given' : 'Waiting'; cue = g.tip ?? 'Transmit when the panel offers the call'; objective = g.name; break;
      case 'mayday': nextLabel = 'Radio'; nextValue = g.given ? 'Sent' : run.emergency ? 'MAYDAY' : 'Standby'; cue = run.emergency ? (g.tip ?? 'Press X: declare Mayday') : 'Fly the aircraft; the radio comes when it goes wrong'; objective = run.emergency ? `${run.emergency.warning} Declare on the radio.` : g.name; break;
      case 'steady': { nextLabel = 'Steady for'; nextValue = `${Math.min(g.seconds, g.held).toFixed(0)} / ${g.seconds} s`; const alt = feet(g.altError), hdg = Math.round(g.headingError);
        cue = Math.abs(g.altError) > g.tolerance.altitude * 0.6 ? `${Math.abs(alt)} ft ${g.altError > 0 ? 'high' : 'low'} · ease it back` : Math.abs(hdg) > g.tolerance.heading * 0.6 ? `${Math.abs(hdg)}° ${hdg > 0 ? 'right' : 'left'} of heading · wings level` : 'Steady · hold it there'; objective = `Within ${g.tolerance.altitude} m and ${g.tolerance.heading}° · ${g.seconds} s`; break; }
      case 'turn': { nextLabel = 'Turned'; nextValue = `${Math.min(g.degrees, Math.round(g.turned))}°`; const b = Math.abs(g.bank), ok = b >= g.bankMin && b <= g.bankMax && (g.bank > 0) === (g.direction === 'right');
        cue = ok ? `Hold the bank · ${Math.round(g.degrees - g.turned)}° to go` : b < g.bankMin ? `Bank ${g.direction} to at least ${g.bankMin}°` : b > g.bankMax ? `Too steep · ease to under ${g.bankMax}°` : `Turn ${g.direction}, not ${g.direction === 'right' ? 'left' : 'right'}`; objective = `${g.degrees}° ${g.direction} · bank ${g.bankMin}–${g.bankMax}°`; break; }
      case 'slow': nextLabel = 'Slow for'; nextValue = `${Math.min(g.seconds, g.held).toFixed(0)} / ${g.seconds} s`; cue = g.speed >= g.below ? `Slow below ${Math.round(g.below * 1.94384)} kt · power back, nose up` : 'Slow · hold height with power, wings level'; objective = `Below ${Math.round(g.below * 1.94384)} kt for ${g.seconds} s, no stall`; break;
      case 'figure': nextLabel = 'Figure'; nextValue = `${g.step} / ${g.steps.length}`; cue = g.step ? `${g.steps[g.step]} (${Math.max(0, g.window - g.since).toFixed(0)} s)` : `${g.name}: ${g.steps[0].toLowerCase()} to begin`; objective = g.steps.join(' · '); break;
      case 'land': case 'divert': { const f = g.field; nextLabel = g.phase === 'rollout' ? 'Runway left' : 'To runway'; nextValue = g.phase === 'rollout' ? `${Math.max(0, Math.round(f.runwayLength - g.along))} m` : distanceText(g.distance);
        if (run.profile.helicopter) cue = state.grounded ? (g.offField ? 'Set down on the field itself' : `Down · hold still (${Math.min(2, g.stableTime).toFixed(1)} / 2 s)`) : g.distance > 400 ? `${turnWord(g) || 'Straight ahead'} · ${distanceText(g.distance)} to ${f.name}` : 'Over the field · lower collective gently';
        else if (g.phase === 'rollout') cue = `Idle power · brake · keep straight (${Math.min(2, g.stableTime).toFixed(1)} / 2 s)`;
        else if (g.distance > 2500) cue = `${turnWord(g) || 'Straight ahead'} · ${distanceText(g.distance)} to ${f.name}`;
        else if (g.alignment > 20) cue = `Line up with runway ${f.runway} or ${f.reciprocal}`;
        else cue = `${state.gearDown ? 'Gear down' : 'GEAR UP · lower it'} · flaps · hold the approach speed`;
        objective = run.profile.helicopter ? `Set down anywhere on ${f.name} and stop` : `Touch down on runway ${f.runway}/${f.reciprocal} · sink under ${Math.round(run.profile.maxSink * 196.85)} fpm · stop`; break; }
    }
  }
  if (run.event && run.event !== run.eventShown && !done) {
    const e = run.event;
    if (e.type === 'missed') cue = `${e.name} missed · fly through its opening`;
    else if (e.type === 'backward') cue = `${e.name} flown backwards · enter from the front`;
    else if (e.type === 'figure-reset') cue = `${e.name} timed out · start the figure again`;
    else if (e.type === 'reset') cue = `Out of the band · ${e.name} starts again`;
    else if (e.type === 'offtrack') cue = e.below ? 'Below the minimum en-route altitude · climb' : 'Off the airway centreline · regain it';
  }
  if (g && !done) { const o = m.objectives[g.index]; if (o?.tip && !cue.includes(o.tip)) objective = `${o.tip} · ${objective}`; }
  const ceiling = m.limits.ceiling && state.position.y > m.limits.ceiling ? `Above the ${m.limits.ceiling.toLocaleString('en')} m ceiling · descend (${Math.max(0, 8 - run.ceilingTime).toFixed(0)} s)` : '';
  return { phase, pips, time: formatMissionTime(run.elapsed), nextLabel, nextValue, cue: ceiling || cue, objective, title: m.name, mode: MISSION_KINDS[m.kind].label };
}

/** The flight log's Missions section: every mission completed, best first by date, with its stars, score and time. */
export function missionLogMarkup(progress, { limit = 8, formatDate = d => d } = {}) {
  const rows = Object.entries(progress).map(([id, r]) => ({ id, mission: missionById(id), ...r })).filter(r => r.mission)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const totals = missionTotals(progress);
  if (!rows.length) return `<div class="empty-log">No missions flown yet. Missions in the top bar opens the catalog: ${totals.total} to fly.</div>`;
  return `<p class="log-highlights">${totals.completed} of ${totals.total} missions flown · ${totals.stars} of ${totals.maxStars} stars · ${totals.score.toLocaleString('en')} career points</p>`
    + rows.slice(0, limit).map(r => `<div class="log-row mission-log-row"><span class="log-route mission-log-kind" aria-hidden="true"><i data-lucide="${MISSION_KINDS[r.mission.kind].icon}"></i></span><div class="log-main"><strong>${escape(r.mission.name)}</strong><span>${MISSION_KINDS[r.mission.kind].label}${r.date ? ` · ${escape(formatDate(r.date))}` : ''} · ${r.completions} ${r.completions === 1 ? 'run' : 'runs'}${r.time !== null ? ` · best ${formatMissionTime(r.time)}` : ''}</span></div><div class="log-end"><strong>${r.score.toLocaleString('en')}</strong>${starsMarkup(r.stars)}</div></div>`).join('');
}

/** The result card for a finished run; `progress` chooses the next mission to offer. */
export function missionResultView(run, type, progress = {}) {
  const m = run.mission, done = run.status === 'complete', r = run.result;
  const status = done ? (r.newBest ? `${MISSION_KINDS[m.kind].label} · new best` : `${MISSION_KINDS[m.kind].label} complete`) : MISSION_KINDS[m.kind].label;
  const title = done ? `${m.name}: ${r.score.toLocaleString('en')} points.` : `${m.name} not completed.`;
  let reason = done ? `${type.name} · ${r.stars} star${r.stars === 1 ? '' : 's'}. ${r.timeBonus >= 500 ? 'Inside par.' : `${formatMissionTime(r.time)} against a par of ${formatMissionTime(r.par)}.`}${r.penalties ? ` ${r.rough ? `${r.rough} hard pull${r.rough === 1 ? '' : 's'}` : ''}${r.rough && r.stalls ? ' and ' : ''}${r.stalls ? `${r.stalls} stall${r.stalls === 1 ? '' : 's'}` : ''} cost ${r.penalties} points.` : ' Smoothly flown.'}`
    : `${run.reason} after ${run.next} of ${run.total} objective${run.total === 1 ? '' : 's'}. Retry starts the mission again from the beginning.`;
  const metrics = done
    ? [['Score', r.score.toLocaleString('en'), ''], ['Time', formatMissionTime(r.time), `par ${formatMissionTime(r.par)}`], ['Precision', String(r.precision), r.onTrack === null ? 'of 500' : `${Math.round(r.onTrack * 100)}% on track`], ['Penalties', `−${r.penalties}`, '']]
    : [['Objectives', `${run.next}`, `of ${run.total}`], ['Time', formatMissionTime(run.elapsed), ''], ...(run.touchdown ? [['Touchdown sink', String(Math.round(run.touchdown.sink * 196.85)), 'fpm'], ['Centreline', run.touchdown.cross.toFixed(1), 'm']] : [['Hard pulls', String(run.rough), ''], ['Stalls', String(run.stalls), '']])];
  if (done && r.vsBest !== null && r.vsBest !== undefined) { metrics.push(['Vs ghost', splitText(r.vsBest), r.ghostSaved ? 'now the ghost' : 'your best run']); }
  if (done && r.ghostSaved) reason += r.vsBest !== null && r.vsBest !== undefined ? ` ${splitText(r.vsBest)} against your ghost: this flight is now the ghost.` : ' This flight is now your ghost for next time.';
  const next = nextMission(run.mission, progress);
  const debrief = run.report.map(e => ({ ...e, note: e.failed ? e.reason : e.resets ? `${e.resets} restart${e.resets === 1 ? '' : 's'}` : ['steady', 'turn', 'slow', 'hover'].includes(e.kind) ? 'clean' : '' }));
  const lessonStatus = m.kind === 'lesson' ? (done ? `Lesson passed · ${r.stars === 3 ? 'distinction' : r.stars === 2 ? 'merit' : 'pass'}` : 'Lesson not passed') : null;
  return { status: lessonStatus ?? status, title, reason, metrics, stars: done ? r.stars : 0, retryLabel: m.kind === 'lesson' ? 'Fly the lesson again' : 'Retry the mission', debrief,
    next: next && { id: next.id, name: next.name, kind: MISSION_KINDS[next.kind].label, aircraft: next.aircraft.recommended, label: next.kind === 'lesson' ? `Lesson ${next.lesson} · ${next.name}` : next.name } };
}
