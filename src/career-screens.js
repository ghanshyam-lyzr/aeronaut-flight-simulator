// The words and markup of the Career screen (pilot profile, rank, ratings, wallet, hangar, fields visited) and the
// career lines on a mission's brief and result. Pure functions of the career and the mission progress: no DOM.
import { AIRPORTS } from './airports.js';
import { aircraftType } from './fleet.js';
import { MISSION_KINDS, missionById } from './mission-catalog.js';
import { careerView, hangar, payFor, maxPay, formatMoney, priceOf, RANKS, HOME_BONUS, fromHome, jobsBoard, ownedAircraftFor, normalizeCareer } from './career.js';

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = v => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;

/** One line for the Missions screen's header and the main menu: rank, points and balance. */
export function careerLine(career, progress) {
  const v = careerView(career, progress);
  return `${v.rank.title} · ${v.points.toLocaleString('en')} points · ${formatMoney(v.balance)}`;
}

/** The Career screen body. */
export function careerScreenMarkup(career, progress, { formatDate = d => d, typeId = null } = {}) {
  const v = careerView(career, progress), h = hangar(career);
  const rankRow = RANKS.map(r => `<li class="${r.id === v.rank.id ? 'now' : v.points >= r.points ? 'done' : ''}"><b></b><span>${escape(r.title)}</span><small>${r.points.toLocaleString('en')}</small></li>`).join('');
  const profile = `<section class="career-profile"><div class="career-name"><label><span>Pilot</span><input id="career-name" type="text" maxlength="24" value="${escape(v.name)}" aria-label="Pilot name" autocomplete="off"/></label><span class="career-rank"><i data-lucide="award"></i>${escape(v.rank.title)}</span></div>
    <p class="career-rank-text">${escape(v.rank.text)} ${v.next ? `${v.toNext.toLocaleString('en')} points to ${escape(v.next.title)}: every mission's best score counts, 1,500 at most.` : 'The top of the ladder.'}</p>
    <div class="career-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v.progress * 100)}" aria-label="Progress to the next rank"><span style="width:${pct(v.progress)}"></span></div>
    <ol class="career-ranks">${rankRow}</ol>
    <div class="mission-totals career-totals"><div><span>Career points</span><strong>${v.points.toLocaleString('en')}</strong></div><div><span>Balance</span><strong>${formatMoney(v.balance)}</strong></div><div><span>Missions flown</span><strong>${v.missions} <small>of ${v.missionsTotal}</small></strong></div><div><span>Stars</span><strong>${v.stars} <small>of ${v.maxStars}</small></strong></div><div><span>Hangar</span><strong>${v.owned} <small>of ${v.fleetSize}</small></strong></div><div><span>Fields visited</span><strong>${v.visited} <small>of ${v.airports}</small></strong></div></div></section>`;
  const ratings = `<h3 class="dialog-section-title">Ratings <span>${v.ratingsEarned} of ${v.ratings.length}</span></h3><div class="career-ratings">${v.ratings.map(r => `<div class="career-rating ${r.earned ? 'earned' : ''}"><i data-lucide="${r.earned ? 'badge-check' : 'badge'}"></i><div><strong>${escape(r.title)}</strong><span>${escape(r.text)}</span></div></div>`).join('')}</div>`;
  const hangarRows = h.map(a => `<div class="career-aircraft ${a.owned ? 'owned' : ''} ${a.id === typeId ? 'selected' : ''}"><div><strong>${escape(a.name)} <small>${a.badge}</small></strong><span>${escape(a.type)}${a.id === typeId ? ' · selected' : ''}</span></div>${a.owned ? `<span class="career-owned">${a.price ? 'Owned' : 'Starter'}</span>` : `<button class="career-buy" data-buy="${a.id}" ${a.affordable ? '' : 'disabled'} title="${a.affordable ? `Buy for ${formatMoney(a.price)}` : `${formatMoney(a.price - v.balance)} short`}">${formatMoney(a.price)}</button>`}</div>`).join('');
  const hangarSection = `<h3 class="dialog-section-title">Hangar <span>${v.owned} owned · ${formatMoney(v.balance)} to spend</span></h3><p class="career-help">Missions pay only in aircraft you own; any other aircraft flies them as a familiarisation flight, scored but unpaid. Every aircraft stays yours to fly in free flight.</p><div class="career-hangar">${hangarRows}</div>`;
  const ledger = v.ledger.length ? `<div class="career-ledger">${v.ledger.slice(0, 10).map(e => { const m = missionById(e.mission); return `<div class="log-row"><span class="log-route mission-log-kind" aria-hidden="true"><i data-lucide="${MISSION_KINDS[m.kind].icon}"></i></span><div class="log-main"><strong>${escape(m.name)}</strong><span>${e.aircraft ? escape(aircraftType(e.aircraft).name) : ''}${e.date ? ` · ${escape(formatDate(e.date))}` : ''}${e.familiarisation ? ' · familiarisation flight' : ''}</span></div><div class="log-end"><strong class="${e.pay ? 'paid' : ''}">${e.pay ? `+ ${formatMoney(e.pay)}` : 'unpaid'}</strong></div></div>`; }).join('')}</div>`
    : `<div class="empty-log">No pay yet. Complete a mission in an aircraft you own: a cargo run pays up to ${formatMoney(maxPay(missionById('cargo-plateau-freight')))}.</div>`;
  const wallet = `<h3 class="dialog-section-title">Pay <span>${formatMoney(v.earned)} earned · ${formatMoney(v.spent)} spent</span></h3>${ledger}`;
  const home = `<h3 class="dialog-section-title">Home base <span>${v.homeName ? `${escape(v.homeName)} · missions from here pay +${Math.round(HOME_BONUS * 100)}%` : `choose a field: missions that start there pay +${Math.round(HOME_BONUS * 100)}%`}</span></h3><div class="career-fields career-home">${AIRPORTS.map(a => `<button class="career-field ${a.id === v.home ? 'home' : ''}" data-home="${a.id}" aria-pressed="${a.id === v.home}"><b>${a.ident}</b>${escape(a.name)}</button>`).join('')}</div>`;
  const visited = `<h3 class="dialog-section-title">Fields visited <span>${v.visited} of ${v.airports}</span></h3><div class="career-fields">${AIRPORTS.map(a => `<span class="career-field ${career.visited?.includes(a.id) ? 'visited' : ''}"><b>${a.ident}</b>${escape(a.name)}</span>`).join('')}</div><p class="dialog-note">A field counts as visited when a mission starts from it or lands there.</p>`;
  return `<div class="dialog-body career-body">${profile}${ratings}${hangarSection}${home}${wallet}${visited}</div>`;
}

/** The jobs board at the top of the Missions screen: the best-paying missions the hangar can fly. */
export function jobsBoardMarkup(career, progress = {}, { limit = 6 } = {}) {
  const c = normalizeCareer(career), jobs = jobsBoard(c, progress, { limit });
  const rows = jobs.map(j => { const m = j.mission, kind = MISSION_KINDS[m.kind];
    return `<button class="job ${j.aircraft ? '' : 'unowned'}" data-mission="${m.id}"><span class="mission-kind"><i data-lucide="${kind.icon}"></i>${kind.label}</span><strong>${escape(m.name)}</strong><span class="job-aircraft">${j.aircraft ? escape(aircraftType(j.aircraft).name) : `needs the ${escape(aircraftType(m.aircraft.recommended).name)} · ${formatMoney(priceOf(m.aircraft.recommended))}`}</span><span class="job-pay">${j.aircraft ? `up to ${formatMoney(j.pay)}` : 'familiarisation'}${j.home ? `<small>home base +${Math.round(HOME_BONUS * 100)}%</small>` : ''}</span></button>`; }).join('');
  return `<section class="jobs"><h3 class="dialog-section-title mission-section-title"><i data-lucide="coins"></i>Jobs board <span>the best pay your hangar can fly${c.home ? ` · home base ${escape(AIRPORTS.find(a => a.id === c.home)?.name ?? '')}` : ' · set a home base in Career for +10%'}</span></h3><div class="jobs-grid">${rows}</div></section>`;
}

/** The pay line on a mission card in the catalog. */
export function cardPayText(career, mission) {
  const c = normalizeCareer(career), owned = ownedAircraftFor(c, mission);
  return owned ? `${formatMoney(maxPay(mission, c.home))}${fromHome(mission, c.home) ? ' · home' : ''}` : 'unpaid';
}

/** The pay strip on the in-flight mission card. */
export function missionPayLine(career, mission, typeId) {
  const c = normalizeCareer(career), type = aircraftType(typeId), owned = c.owned.includes(typeId);
  if (!owned) return `Familiarisation flight · unpaid · own the ${type.name} (${formatMoney(priceOf(typeId))}) to earn up to ${formatMoney(maxPay(mission, c.home))}`;
  return `Pays up to ${formatMoney(maxPay(mission, c.home))} by score${fromHome(mission, c.home) ? ` · home base +${Math.round(HOME_BONUS * 100)}%` : ''}`;
}

/** The banner on the result card when a rank or ratings were earned; empty when neither. */
export function promotionMarkup(promotion, ratings = []) {
  if (!promotion && !ratings.length) return '';
  return `${promotion ? `<div class="promotion-rank"><i data-lucide="award"></i><div><span>Promoted</span><strong>${escape(promotion.title)}</strong><small>${escape(promotion.text)}</small></div></div>` : ''}${ratings.map(r => `<div class="promotion-rating"><i data-lucide="badge-check"></i><div><span>New rating</span><strong>${escape(r.title)}</strong><small>${escape(r.text)}</small></div></div>`).join('')}`;
}

/** The career line on a mission's brief: what it pays in the selected aircraft, or that it will be a familiarisation flight. */
export function briefPayMarkup(career, mission, typeId) {
  const c = normalizeCareer(career), owned = c.owned.includes(typeId), top = maxPay(mission, c.home), type = aircraftType(typeId), homeNote = fromHome(mission, c.home) ? ` Home base: +${Math.round(HOME_BONUS * 100)}% included.` : '';
  return owned ? `<p class="career-pay"><i data-lucide="coins"></i><span>Pays up to <strong>${formatMoney(top)}</strong> in the ${escape(type.name)}, by score.${homeNote}</span></p>`
    : `<p class="career-pay familiarisation"><i data-lucide="coins"></i><span>Familiarisation flight: the ${escape(type.name)} is not in your hangar (${formatMoney(priceOf(typeId))} in Career), so this run is scored but unpaid.</span></p>`;
}

/** The result card's pay sentence and its metric. */
export function resultPayView(settlement, mission, typeId) {
  if (!settlement) return null;
  const type = aircraftType(typeId);
  if (settlement.familiarisation) return { text: `Familiarisation flight in the ${type.name}: no pay. Own it in Career to earn up to ${formatMoney(maxPay(mission))} here.`, metric: ['Pay', 'unpaid', ''] };
  return { text: `Paid ${formatMoney(settlement.pay)} into your career${settlement.homeBonus ? ', home base bonus included' : ''}.`, metric: ['Pay', `+ ${formatMoney(settlement.pay)}`, settlement.homeBonus ? 'home +10%' : ''] };
}

export { payFor, formatMoney };
