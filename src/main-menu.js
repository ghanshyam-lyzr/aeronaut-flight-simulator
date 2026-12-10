// Main menu: the screen the game opens on. The real world renders behind it with the selected aircraft parked on
// the selected runway and a slow cinematic orbit (main.js drives the camera); this module owns the menu's markup,
// its panels (Missions, Career) and its specs/record arithmetic. Pilot actions go back to main.js through callbacks.
import { measure, unitLabel } from './units.js';
import { aircraftFamily } from './fleet-filter.js';
import { landingGrade } from './landing-rate.js';

const FAMILY_LABELS = { jet: 'Jet', prop: 'Propeller', rotor: 'Rotorcraft' };

/** Three headline specs for an aircraft card, in the pilot's units. */
export function aircraftSpecs(type, units = 'aviation') {
  const f = type.flight, speed = v => `${measure('speed', v, units).toLocaleString('en')}`;
  // Rotorcraft fly on collective, not airspeed limits: hover power, vertical lift and the gentlest touchdown they take.
  if (f.rotorcraft) return [
    { label: 'Hover', value: `${Math.round((f.hoverCollective ?? f.cruiseThrottle ?? 0.5) * 100)}`, unit: '% collective' },
    { label: 'Lift', value: 'Vertical', unit: '' },
    { label: 'Touchdown', value: `${measure('climb', f.maxTouchdownSink, units).toLocaleString('en')}`, unit: unitLabel('climb', units) },
  ];
  return [
    { label: 'Cruise', value: speed(f.cruiseSpeed), unit: unitLabel('speed', units) },
    { label: 'Top speed', value: speed(f.maxSpeed), unit: unitLabel('speed', units) },
    { label: 'Stall', value: speed(f.stallSpeed), unit: unitLabel('speed', units) },
  ];
}

export const familyLabel = type => type.flight?.aerobatic ? `Aerobatic ${FAMILY_LABELS[aircraftFamily(type)].toLowerCase()}` : FAMILY_LABELS[aircraftFamily(type)];

/** The pilot record behind Career: totals from the flight log and the personal-best landings per aircraft. */
export function careerSummary(flights, records, fleet) {
  const list = Array.isArray(flights) ? flights : [];
  const time = list.reduce((t, f) => t + (f.time || 0), 0), distance = list.reduce((d, f) => d + (f.distance || 0), 0);
  const landings = list.reduce((n, f) => n + (f.landings || 0), 0), crashes = list.filter(f => f.outcome === 'crashed').length;
  const bests = Object.entries(records ?? {}).filter(([id]) => fleet[id]).map(([id, r]) => ({ id, name: fleet[id].name, sink: r.sink,
    grade: landingGrade(r.sink / fleet[id].flight.maxTouchdownSink) })).sort((a, b) => a.sink / fleet[a.id].flight.maxTouchdownSink - b.sink / fleet[b.id].flight.maxTouchdownSink);
  const types = new Set(list.map(f => f.aircraft).filter(Boolean));
  return { flights: list.length, time, distance, landings, crashes, bests, typesFlown: types.size, fleetSize: Object.keys(fleet).length };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Builds the menu into `root` and returns { open, close, refresh, isOpen }. `api` supplies state and actions:
 * fleet, aircraft(), airport(), units(), flights(), records(), formatTime(t), selectAircraft(id), takeOff(), airStart(),
 * mission(kind), settings(), log(), explore(); optionally worldMap() (the airfield pill and M open it instead of Explore), showroom() (the Showroom item), whatsNew() (the brand's What's new pill), catalog() ({ count, kinds }) and missions() for the mission catalog,
 * and career() ({ name, rank, balance, points, ratings, ratingsTotal, owned, fleetSize, missions, missionsTotal }) with careerScreen(),
 * and daily() ({ title, mission, kind, aircraft, best, stars, streak }) with dailyStart().
 */
export function createMainMenu(root, api) {
  root.innerHTML = `<section class="main-menu" id="main-menu" aria-label="Main menu" hidden>
  <div class="menu-shade" aria-hidden="true"></div>
  <div class="menu-fade" id="menu-fade" aria-hidden="true"></div>
  <header class="menu-brand"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="m6 29 13-22h4L12 29H6Zm13 0 9-15 8 15H19Z" fill="currentColor"/></svg><span>AERONAUT</span>${api.whatsNew ? '<button class="menu-whats-new" id="menu-whats-new"><i></i>What\'s new</button>' : ''}</header>
  <div class="menu-main">
    <div class="menu-kicker-row"><p class="menu-kicker" id="menu-kicker"></p><button class="menu-showroom" id="menu-showroom" title="Showroom (S)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>Showroom <b id="menu-showroom-count"></b></button></div>
    <div class="menu-aircraft">
      <button class="menu-arrow" id="menu-prev" aria-label="Previous aircraft"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
      <h1 id="menu-aircraft-name"></h1>
      <button class="menu-arrow" id="menu-next" aria-label="Next aircraft"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
    </div>
    <p class="menu-choice" id="menu-choice"></p>
    <dl class="menu-specs" id="menu-specs"></dl>
    <nav class="menu-actions" aria-label="Main menu">
      <button class="menu-primary" id="menu-takeoff"><span><strong>Free flight</strong><small id="menu-takeoff-detail"></small></span><kbd>Enter</kbd></button>
      <button class="menu-item" id="menu-air"><strong>Start in the air</strong><small>Over the valley, flight assist on</small></button>
      ${api.school ? `<button class="menu-item menu-school" id="menu-school"><strong>Flight school</strong><small id="menu-school-detail"></small></button>` : ''}
      <button class="menu-item" data-menu-panel="missions"><strong>Missions</strong><small id="menu-missions-detail">Landings, gates, crosswind, stall recovery</small></button>
      <button class="menu-item" data-menu-panel="career"><strong>Career</strong><small id="menu-career-detail">Your pilot record</small></button>
      <button class="menu-item" id="menu-settings"><strong>Settings</strong><small>Graphics, controls, sound, units</small></button>
    </nav>
  </div>
  <aside class="menu-panel" id="menu-panel" hidden><button class="menu-panel-close" id="menu-panel-close" aria-label="Close panel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div id="menu-panel-body"></div></aside>
  <footer class="menu-foot"><button id="menu-airport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2"/></svg><span id="menu-airport-label"></span><em>World map</em></button><button id="menu-weather"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><span id="menu-weather-label"></span><em>Change</em></button><span class="menu-hint">← → aircraft · S showroom · N missions · M world map · Enter to fly</span></footer>
</section>`;
  const $ = id => root.querySelector(`#${id}`), menu = $('main-menu');
  let panel = null;

  function render() {
    const t = api.aircraft(), a = api.airport(), u = api.units();
    $('menu-kicker').textContent = `${familyLabel(t)} · ${t.type}`;
    $('menu-aircraft-name').textContent = t.name;
    $('menu-showroom-count').textContent = Object.keys(api.fleet).length;
    $('menu-choice').textContent = t.choice;
    $('menu-specs').innerHTML = aircraftSpecs(t, u).map(s => `<div><dt>${s.label}</dt><dd>${esc(s.value)}${s.unit ? `<small>${s.unit}</small>` : ''}</dd></div>`).join('');
    $('menu-takeoff-detail').textContent = `Take off from ${a.name} · runway ${a.runway}`;
    const school = api.school?.();
    if (school) $('menu-school-detail').textContent = school.graduated ? `Graduated · ${school.passed} of ${school.total} lessons passed` : school.passed ? `${school.passed} of ${school.total} lessons passed · next: ${school.next}` : `Learn to fly in ${school.total} lessons · ${school.next}`;
    const catalog = api.catalog?.(); $('menu-missions-detail').textContent = catalog ? `${catalog.count} missions · ${catalog.kinds.slice(0, 4).join(', ')}, and training` : 'Landings, gates, crosswind, stall recovery';
    $('menu-airport-label').textContent = `${a.name} · ${a.ident} · runway ${a.runway}`;
    $('menu-weather-label').textContent = api.weather?.() ?? '';
    const c = careerSummary(api.flights(), api.records(), api.fleet);
    const pilot = api.career?.();
    $('menu-career-detail').textContent = pilot ? `${pilot.rank} · ${pilot.balance}` : c.flights ? `${api.formatTime(c.time)} flown · ${c.landings} landing${c.landings === 1 ? '' : 's'}` : 'Your pilot record starts with your first flight';
    if (panel) showPanel(panel);
  }

  function showPanel(kind) {
    panel = kind; const body = $('menu-panel-body');
    if (kind === 'missions') {
      const missions = [['landing', 'Landing mission', `Final approach to ${api.airport().name}, scored on sink, alignment and rollout`],
        ['course', 'Checkpoint course', 'Six gates up Lake Azure against the clock'],
        ['crosswind', 'Crosswind practice', 'Land on runway 36 with a steady crosswind'],
        ['recovery', 'Stall recovery', 'Stall the Mira T2 and recover within the limits']];
      const catalog = api.catalog?.(), d = api.daily?.();
      body.innerHTML = `<h2>Missions</h2><p class="menu-panel-lead">Each opens its brief; nothing starts until you choose it there.</p>${d ? `<button class="menu-mission menu-daily" id="menu-daily"><strong>${esc(d.title)}</strong><small>${esc(d.mission)} · ${esc(d.kind)} · ${esc(d.aircraft)}${d.best !== null ? ` · best today ${d.best.toLocaleString('en')}` : ''}${d.streak ? ` · streak ${d.streak} day${d.streak === 1 ? '' : 's'}` : ''}. Starts at once.</small></button>` : ''}${catalog ? `<button class="menu-mission menu-catalog" id="menu-catalog"><strong>Mission catalog · ${catalog.count} missions</strong><small>${esc(catalog.kinds.join(', '))}. Briefings, objectives in the world, scores and stars.</small></button><h3>Training</h3>` : ''}${missions.map(([id, title, text]) => `<button class="menu-mission" data-mission="${id}"><strong>${title}</strong><small>${text}</small></button>`).join('')}`;
      body.querySelectorAll('[data-mission]').forEach(b => { b.onclick = () => api.mission(b.dataset.mission); });
      if (catalog) body.querySelector('#menu-catalog').onclick = () => api.missions();
      if (d) body.querySelector('#menu-daily').onclick = () => api.dailyStart();
    } else {
      const c = careerSummary(api.flights(), api.records(), api.fleet), u = api.units();
      const pilot = api.career?.();
      body.innerHTML = `<h2>Career</h2><p class="menu-panel-lead">Your pilot record on this browser.</p>${pilot ? `<div class="menu-pilot"><strong>${esc(pilot.name)}</strong><span>${esc(pilot.rank)} · ${esc(pilot.balance)}</span><small>${pilot.points.toLocaleString('en')} points · ${pilot.missions} of ${pilot.missionsTotal} missions · ${pilot.ratings} of ${pilot.ratingsTotal} ratings · ${pilot.owned} of ${pilot.fleetSize} aircraft owned</small><button class="menu-link" id="menu-open-career">Open career: rank, ratings, pay and hangar</button></div>` : ''}
        <dl class="menu-record"><div><dt>Time flown</dt><dd>${api.formatTime(c.time)}</dd></div><div><dt>Distance</dt><dd>${(c.distance / 1852).toFixed(1)}<small>NM</small></dd></div><div><dt>Landings</dt><dd>${c.landings}</dd></div><div><dt>Aircraft flown</dt><dd>${c.typesFlown}<small>of ${c.fleetSize}</small></dd></div></dl>
        <h3>Personal-best landings</h3>${c.bests.length ? `<ol class="menu-bests">${c.bests.slice(0, 6).map(b => `<li><span>${esc(b.name)}</span><b class="${b.grade.tone}">${measure('climb', b.sink, u)} ${unitLabel('climb', u)} · ${b.grade.label}</b></li>`).join('')}</ol>` : '<p class="menu-empty">Land gently in free flight to set your first personal best.</p>'}
        <button class="menu-link" id="menu-open-log">Open the flight log</button>`;
      $('menu-open-log').onclick = () => api.log();
      if (pilot) $('menu-open-career').onclick = () => api.careerScreen();
    }
    $('menu-panel').hidden = false;
    root.querySelectorAll('[data-menu-panel]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.menuPanel === kind)));
  }
  function hidePanel() { panel = null; $('menu-panel').hidden = true; root.querySelectorAll('[data-menu-panel]').forEach(b => b.setAttribute('aria-expanded', 'false')); }

  const step = dir => { const ids = Object.keys(api.fleet), i = ids.indexOf(api.aircraft().id); api.selectAircraft(ids[(i + dir + ids.length) % ids.length]); render(); };
  $('menu-prev').onclick = () => step(-1);
  $('menu-next').onclick = () => step(1);
  $('menu-takeoff').onclick = () => api.takeOff();
  $('menu-air').onclick = () => api.airStart();
  $('menu-settings').onclick = () => api.settings();
  if (api.whatsNew) $('menu-whats-new').onclick = () => api.whatsNew();
  $('menu-showroom').onclick = () => api.showroom ? api.showroom() : api.explore();
  if (api.school) $('menu-school').onclick = () => api.openSchool();
  const worldMap = () => api.worldMap ? api.worldMap() : api.explore();
  $('menu-airport').onclick = worldMap;
  $('menu-weather').onclick = () => api.environment?.();
  $('menu-panel-close').onclick = hidePanel;
  // Missions opens the full-screen hub when main.js provides one (src/mission-hub.js); the side panel is the fallback.
  root.querySelectorAll('[data-menu-panel]').forEach(b => { b.onclick = () => b.dataset.menuPanel === 'missions' && api.missionHub ? (hidePanel(), api.missionHub()) : panel === b.dataset.menuPanel ? hidePanel() : showPanel(b.dataset.menuPanel); });
  menu.addEventListener('keydown', e => {
    if (e.target.closest('.menu-panel')) { if (e.key === 'Escape') { e.preventDefault(); hidePanel(); } return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
    else if ((e.key === 'm' || e.key === 'M') && !e.repeat) { e.preventDefault(); worldMap(); }
    else if ((e.key === 's' || e.key === 'S') && !e.repeat && api.showroom) { e.preventDefault(); api.showroom(); }
    else if ((e.key === 'n' || e.key === 'N') && !e.repeat && api.missionHub) { e.preventDefault(); api.missionHub(); }
  });

  return {
    open() { menu.hidden = false; render(); $('menu-takeoff').focus({ preventScroll: true }); },
    close() { menu.hidden = true; hidePanel(); },
    refresh: render,
    /** A cut between camera shots (or to a new aircraft): the frame dips to dark and eases back. */
    cut() { const f = $('menu-fade'); f.classList.remove('cut'); void f.offsetWidth; f.classList.add('cut'); },
    isOpen: () => !menu.hidden,
    /** Keys that reach the menu while nothing inside it has focus (main.js forwards them). */
    key(e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { step(e.key === 'ArrowLeft' ? -1 : 1); return true; }
      if (e.key === 'Enter') { api.takeOff(); return true; }
      if (e.key === 'm' || e.key === 'M') { worldMap(); return true; }
      if ((e.key === 's' || e.key === 'S') && api.showroom) { api.showroom(); return true; }
      if ((e.key === 'n' || e.key === 'N') && api.missionHub) { api.missionHub(); return true; }
      if (e.key === 'Escape' && panel) { hidePanel(); return true; }
      return false;
    },
  };
}
