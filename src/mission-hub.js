// The missions hub: the menu's Missions choice opens a full-screen board of every catalog mission. Each card shows
// its route on the world's painted relief (the world map's worker), its kind, length, aircraft and stars. Kind
// chips filter the grid. The panel on the right shows the chosen mission larger: route, briefing, objectives and
// record, and its brief opens one Enter away. Today's challenge, the flight school and quick practice lead the board.
// Data in src/mission-hub-data.js.
import './mission-hub.css';
import { createDiorama } from './world-map-diorama.js';
import { hubFilters, hubCards, filterCards, hubTotals, routeFrame, routePixels, objectiveLines, stepIndex, searchCards, sortCards, HUB_SORTS, upNext } from './mission-hub-data.js';

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// three.js reads hsl() only in its comma form.
const commaHsl = c => c.replace(/^hsl\((\S+) (\S+) (\S+)\)$/, 'hsl($1, $2, $3)');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: '<path d="m15 5-7 7 7 7"/>', brief: '<path d="M7 17 17 7M8 7h9v9"/>', map: '<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2Z"/><path d="M9 4v14M15 6v14"/>',
  daily: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', school: '<path d="M2 9 12 4l10 5-10 5Z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const PRACTICE = [['landing', 'Landing', 'Short final to Alpine Field'], ['course', 'Checkpoint course', 'Six gates up the lake'],
  ['crosswind', 'Crosswind', 'Runway 36, steady crosswind'], ['recovery', 'Stall recovery', 'Stall and recover']];
const starRow = n => `<span class="mh-stars" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const dots = d => `<span class="mh-diff" aria-hidden="true">${[1, 2, 3].map(i => `<b class="${i <= d ? 'on' : ''}"></b>`).join('')}</span>`;

/**
 * Builds the hub into `root`. `api`: missions (the catalog), progress() (mission records), brief(id) (open a mission's
 * brief), map(id) (the mission on the world map), daily() and dailyStart(), school() and openSchool(),
 * practice(kind), catalog() (the full list with jobs and charters), closed(). Returns { open(filter), close(),
 * isOpen(), select(id), filter(id), view() }.
 */
export function createMissionHub(root, api) {
  const el = document.createElement('section');
  el.className = 'mission-hub'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Missions');
  el.innerHTML = `<div class="mh-backdrop" aria-hidden="true"></div>
    <header class="mh-head">
      <button class="mh-back" id="mh-back" aria-label="Back to the hangar">${svg(ICONS.back)}<span>Hangar</span></button>
      <div><p class="mh-kicker">Missions</p><h1>Choose a mission</h1></div>
      <p class="mh-totals" id="mh-totals"></p>
    </header>
    <div class="mh-tools">
      <label class="mh-search">${svg(ICONS.search)}<input id="mh-search" type="search" placeholder="Search missions" aria-label="Search missions" autocomplete="off" spellcheck="false"><kbd>/</kbd></label>
      <nav class="mh-filters" id="mh-filters" role="radiogroup" aria-label="Kinds of mission"></nav>
      <label class="mh-sort"><span>Sort</span><select id="mh-sort" aria-label="Sort missions">${HUB_SORTS.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}</select></label>
    </div>
    <div class="mh-board" id="mh-board"><div class="mh-featured" id="mh-featured"></div><section class="mh-next" id="mh-next" hidden></section><h2 class="mh-grid-title" id="mh-grid-title" hidden>Every mission</h2><div class="mh-grid" id="mh-grid" role="listbox" aria-label="Missions"></div><div class="mh-practice" id="mh-practice"></div></div>
    <aside class="mh-detail" id="mh-detail" aria-live="polite">
      <div class="mh-hero" id="mh-hero-box" data-view="3d"><canvas id="mh-hero" aria-hidden="true"></canvas><canvas class="mh-diorama" id="mh-diorama" aria-hidden="true"></canvas><span class="mh-hero-note" id="mh-hero-note"></span>
        <div class="mh-view" role="group" aria-label="Route view"><button data-view="3d" aria-pressed="true">3D</button><button data-view="chart" aria-pressed="false">Chart</button></div></div>
      <div class="mh-detail-body" id="mh-detail-body"></div>
      <div class="mh-actions">
        <button class="mh-open" id="mh-open"><span><strong>Open the brief</strong><small id="mh-open-note"></small></span><kbd>Enter</kbd></button>
        <button class="mh-map" id="mh-map">${svg(ICONS.map)}On the map</button>
      </div>
    </aside>`;
  root.append(el);
  const $ = id => el.querySelector(`#${id}`);
  let all = [], open = false, filter = 'all', query = '', sort = 'catalog', selected = null, cards = [], shown = [], worker = null, queue = [], busy = null;
  const reliefs = new Map(), waiting = new Map();

  // ---- Relief pictures from the world map's worker, one at a time, the detail panel's first ----------------------
  // `heights` asks for the ground's heights (a Float32Array) instead of a painted picture.
  function relief(key, frame, cols, rows, contour, urgent = false, heights = false) {
    if (reliefs.has(key)) return Promise.resolve(reliefs.get(key));
    if (waiting.has(key)) { if (urgent) { const i = queue.findIndex(j => j.key === key); if (i > 0) queue.unshift(...queue.splice(i, 1)); } return waiting.get(key).promise; }
    let resolve; const promise = new Promise(r => { resolve = r; });
    waiting.set(key, { promise, resolve });
    queue[urgent ? 'unshift' : 'push']({ key, frame, cols, rows, contour, heights }); pump();
    return promise;
  }
  function pump() {
    if (busy || !queue.length) return;
    worker ??= new Worker(new URL('./world-map-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, data } }) => {
      const job = busy; busy = null; if (!job || job.key !== id) { pump(); return; }
      let c = data;
      if (!job.heights) { c = document.createElement('canvas'); c.width = job.cols; c.height = job.rows; c.getContext('2d').putImageData(new ImageData(data, job.cols, job.rows), 0, 0); }
      reliefs.set(id, c); waiting.get(id)?.resolve(c); waiting.delete(id); pump();
    };
    busy = queue.shift();
    worker.postMessage({ id: busy.key, bounds: busy.frame, cols: busy.cols, rows: busy.rows, options: busy.heights ? { heights: true } : { exaggeration: 1.35, contour: busy.contour } });
  }

  // A route over its relief: a dark casing, the kind's colour, a ring at the start and a disc at the end.
  function drawRoute(ctx, card, frame, w, h, scale = 1) {
    const pts = routePixels(card.points, frame, w, h);
    ctx.lineJoin = ctx.lineCap = 'round';
    if (pts.length > 1) {
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = 'hsl(210 30% 4% / .55)'; ctx.lineWidth = 6 * scale; ctx.stroke();
      ctx.strokeStyle = card.colour; ctx.lineWidth = 2.6 * scale; ctx.setLineDash([9 * scale, 5 * scale]); ctx.stroke(); ctx.setLineDash([]);
      for (const [x, y] of pts.slice(1, -1)) { ctx.beginPath(); ctx.arc(x, y, 3 * scale, 0, Math.PI * 2); ctx.fillStyle = card.colour; ctx.fill(); }
    }
    const [sx, sy] = pts[0] ?? [w / 2, h / 2], [ex, ey] = pts.at(-1) ?? [sx, sy];
    if (pts.length > 1) { ctx.beginPath(); ctx.arc(ex, ey, 6.5 * scale, 0, Math.PI * 2); ctx.fillStyle = card.colour; ctx.fill(); ctx.lineWidth = 2 * scale; ctx.strokeStyle = 'hsl(210 30% 4%)'; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(sx, sy, 6 * scale, 0, Math.PI * 2); ctx.fillStyle = 'hsl(210 20% 8%)'; ctx.fill(); ctx.lineWidth = 2.6 * scale; ctx.strokeStyle = '#f4f4ef'; ctx.stroke();
  }
  // `clear` is the share of the picture's height left uncovered at the top (the panel's title fades over the rest),
  // so the route is framed there and the relief carries on below it.
  function paint(canvas, card, urgent, contour = 0, clear = 1) {
    const w = canvas.width, h = canvas.height, f = routeFrame(card.points, w / (h * clear)), key = `${card.id}:${w}x${h}:${clear}`;
    const frame = [f[0], f[1], f[2], f[1] + (f[3] - f[1]) / clear];
    return relief(key, frame, w, h, contour, urgent).then(img => {
      const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0); drawRoute(ctx, card, frame, w, h, w / 320); canvas.classList.add('painted');
    });
  }
  // Thumbnails paint as their cards scroll into view.
  const seen = 'IntersectionObserver' in globalThis ? new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); const card = cards.find(c => c.id === e.target.dataset.card); if (card) paint(e.target, card, false); }
  }, { root: $('mh-board'), rootMargin: '200px' }) : null;

  // ---- The board ------------------------------------------------------------------------------------------------
  function render() {
    // Catalog missions with the pay the career offers, then today's charters (their pay, and the day's record).
    const jobs = api.charters?.() ?? [];
    all = [...api.missions, ...jobs.map(j => j.mission)];
    cards = [...hubCards(api.missions, api.progress?.() ?? {}).map((c, i) => { const pay = api.payOf?.(api.missions[i]); return pay && pay !== 'unpaid' ? { ...c, pay } : c; }),
      ...hubCards(jobs.map(j => j.mission), {}).map((c, i) => { const f = jobs[i].flown; return { ...c, pay: jobs[i].pay, best: f ? { score: f.score, stars: f.stars, completions: 1 } : null, stars: f?.stars ?? 0 }; })];
    const t = hubTotals(api.progress?.() ?? {}, api.missions);
    $('mh-totals').innerHTML = `<span><b>${t.completed}</b> of ${t.total} flown</span><span><b>${t.stars}</b> of ${t.maxStars} stars</span>${t.score ? `<span><b>${t.score.toLocaleString('en')}</b> points</span>` : ''}<button id="mh-catalog">${svg(ICONS.jobs)}Jobs, charters and the full list</button>`;
    $('mh-catalog').onclick = () => { close(false); api.catalog?.(); };
    $('mh-filters').innerHTML = hubFilters(all).map(f => `<button role="radio" data-filter="${f.id}" aria-checked="${f.id === filter}"${f.colour ? ` style="--kind:${f.colour}"` : ''}>${f.colour ? '<i></i>' : ''}${esc(f.label)} <small>${f.count}</small></button>`).join('');
    $('mh-filters').querySelectorAll('[data-filter]').forEach(b => { b.onclick = () => setFilter(b.dataset.filter); });
    renderFeatured(); renderGrid();
  }
  function renderFeatured() {
    const box = $('mh-featured'), practice = $('mh-practice');
    box.hidden = practice.hidden = (filter !== 'all' && filter !== 'lesson') || !!query.trim();
    if (box.hidden) return;
    const d = api.daily?.(), s = api.school?.();
    box.innerHTML = (filter === 'all' && d ? `<button class="mh-daily" id="mh-daily"><span class="mh-feature-kicker">${svg(ICONS.daily)}${esc(d.title)}</span><strong>${esc(d.mission)}</strong><small>${esc(d.kind)} · ${esc(d.aircraft)}${d.best !== null ? ` · best today ${d.best.toLocaleString('en')}` : ''}${d.streak ? ` · ${d.streak}-day streak` : ''}</small><em>Fly today's challenge</em></button>` : '')
      + (s ? `<button class="mh-school" id="mh-school"><span class="mh-feature-kicker">${svg(ICONS.school)}Flight school</span><strong>${s.graduated ? 'Graduated' : `${s.passed} of ${s.total} lessons passed`}</strong><small>${esc(s.next ?? 'Every lesson passed: fly them again for stars')}</small><i class="mh-progress"><b style="width:${Math.round(100 * s.passed / Math.max(1, s.total))}%"></b></i></button>` : '');
    $('mh-daily')?.addEventListener('click', () => { close(false); api.dailyStart?.(); });
    $('mh-school')?.addEventListener('click', () => { close(false); api.openSchool?.(); });
    practice.hidden = filter !== 'all' || !api.practice || !!query.trim();
    practice.innerHTML = `<h2>Quick practice</h2><div>${PRACTICE.map(([k, t, d]) => `<button data-practice="${k}"><strong>${t}</strong><small>${d}</small></button>`).join('')}</div>`;
    practice.querySelectorAll('[data-practice]').forEach(b => { b.onclick = () => { close(false); api.practice(b.dataset.practice); }; });
  }
  const cardHtml = (c, mine, role = 'option') => `<button class="mh-card${c.best ? ' flown' : ''}" role="${role}" data-id="${c.id}" aria-selected="${c.id === selected}" style="--kind:${c.colour}">
      <span class="mh-thumb"><canvas width="320" height="180" data-card="${c.id}"></canvas><span class="mh-badge">${c.letter}</span>${c.best ? starRow(c.stars) : ''}${c.pay ? `<span class="mh-pay">${esc(c.pay)}</span>` : ''}</span>
      <span class="mh-card-text"><small class="mh-card-kind">${esc(c.kindLabel)} · ${esc(c.region)}</small><strong>${esc(c.name)}</strong><span class="mh-tagline">${esc(c.tagline)}</span>
      <span class="mh-card-foot">${dots(c.difficulty)}<span>${c.km}</span>${c.aircraftId === mine ? '<span class="mh-yours">Your aircraft</span>' : `<span>${esc(c.aircraft)}</span>`}</span></span></button>`;
  function wire(box) {
    box.querySelectorAll('.mh-card[data-id]').forEach(b => { b.onclick = () => select(b.dataset.id, b.closest('.mh-grid') !== null); b.ondblclick = () => openBrief(); });
    box.querySelectorAll('canvas[data-card]').forEach(c => seen ? seen.observe(c) : paint(c, cards.find(x => x.id === c.dataset.card), false));
  }
  // Up next: three missions not flown yet, the selected aircraft's first.
  function renderNext() {
    const box = $('mh-next'), mine = api.current?.() ?? null, on = filter === 'all' && !query.trim() && sort === 'catalog';
    const next = on ? upNext(cards, mine) : [];
    box.hidden = $('mh-grid-title').hidden = !next.length;
    if (!next.length) { box.innerHTML = ''; return; }
    const plane = cards.find(c => c.aircraftId === mine)?.aircraft;
    box.innerHTML = `<h2>Up next${next[0].aircraftId === mine && plane ? `<small>written for your ${esc(plane)}</small>` : '<small>not flown yet, easiest first</small>'}</h2><div class="mh-next-row" role="group" aria-label="Up next">${next.map(c => cardHtml(c, mine, 'button')).join('')}</div>`;
    wire(box);
  }
  function renderGrid() {
    renderNext();
    const mine = api.current?.() ?? null;
    shown = sortCards(searchCards(filterCards(cards, filter), query), sort, mine);
    const grid = $('mh-grid');
    grid.innerHTML = shown.map(c => cardHtml(c, mine)).join('')
      || `<p class="mh-empty">No ${filter === 'all' ? '' : `${esc(hubFilters(all).find(f => f.id === filter)?.label.toLowerCase() ?? '')} `}missions match “${esc(query.trim())}”. <button id="mh-clear">Clear the search</button></p>`;
    $('mh-clear')?.addEventListener('click', () => { $('mh-search').value = query = ''; renderFeatured(); renderGrid(); $('mh-search').focus(); });
    wire(grid);
    if (!shown.some(c => c.id === selected)) select(shown[0]?.id ?? null, false);
  }
  function setFilter(id) {
    filter = id; $('mh-filters').querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.filter === id)));
    $('mh-board').scrollTop = 0; renderFeatured(); renderGrid();
  }

  // ---- The chosen mission ---------------------------------------------------------------------------------------
  function select(id, scroll = true) {
    selected = id; const card = cards.find(c => c.id === id), mission = all.find(m => m.id === id);
    el.querySelectorAll('.mh-card[data-id]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.id === id)));
    el.querySelector('.mh-detail').hidden = !card;
    if (!card) return;
    if (scroll) $('mh-grid').querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    el.style.setProperty('--kind', card.colour);
    const best = card.best, lines = objectiveLines(mission);
    $('mh-detail-body').innerHTML = `<p class="mh-detail-kind"><span class="mh-badge">${card.letter}</span>${esc(card.kindLabel)} · ${esc(card.region)}</p>
      <h2>${esc(card.name)}</h2>
      <dl class="mh-facts"><div><dt>Route</dt><dd>${card.km}</dd></div>${card.par ? `<div><dt>Par</dt><dd>${card.par}</dd></div>` : ''}<div><dt>Difficulty</dt><dd>${dots(card.difficulty)}${esc(card.difficultyLabel)}</dd></div><div><dt>Aircraft</dt><dd class="mh-plane">${esc(card.aircraft)}</dd></div></dl>
      ${best ? `<div class="mh-record">${starRow(best.stars)}<span>Best <b>${best.score.toLocaleString('en')}</b></span>${best.completions ? `<span>Flown ${best.completions}×</span>` : ''}</div>` : ''}
      ${mission.briefing.map(p => `<p class="mh-brief">${esc(p)}</p>`).join('')}
      <h3>Objectives</h3><ol class="mh-objectives">${lines.map(l => `<li class="${l.kind}">${esc(l.text)}</li>`).join('')}</ol>`;
    $('mh-detail-body').scrollTop = 0;
    $('mh-open-note').textContent = `${card.aircraft} · ${card.km}`;
    const hero = $('mh-hero'), r = hero.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 1.5);
    hero.width = Math.max(320, Math.round((r.width || 400) * ratio)); hero.height = Math.max(180, Math.round((r.height || 240) * ratio));
    hero.classList.remove('painted'); hero.getContext('2d').clearRect(0, 0, hero.width, hero.height); $('mh-hero-note').textContent = 'Charting…';
    const sheet = getComputedStyle(el.querySelector('.mh-detail')).display === 'grid', clear = sheet ? .92 : .64;
    const frame = routeFrame(card.points, hero.width / (hero.height * clear));
    paint(hero, card, true, frame[2] - frame[0] < 14000 ? 50 : 0, clear).then(() => { if (selected === id && !view3d) $('mh-hero-note').textContent = ''; });
    show3d(card);
  }

  // ---- The route in 3D: a turning block of the ground under it, the route draped above ----------------------------
  let diorama, view3d = true;
  function show3d(card) {
    const box = $('mh-hero-box'), canvas = $('mh-diorama');
    if (!view3d || !card || !box.clientWidth) { diorama?.hide(); return; }
    diorama ??= createDiorama(canvas, { reducedMotion, minutes: 1.5, offset: (w, h) => [0, getComputedStyle(el.querySelector('.mh-detail')).display === 'grid' ? h * .04 : h * .2] });
    if (!diorama) { setView(false); return; }
    canvas.classList.remove('ready'); $('mh-hero-note').textContent = 'Building the 3D view…';
    const frame = routeFrame(card.points, 1, { pad: .26, min: 9000 }), size = frame[2] - frame[0], n = 96, tex = 512, id = card.id;
    Promise.all([relief(`${id}:h${n}`, frame, n, n, 0, true, true), relief(`${id}:t${tex}`, frame, tex, tex, size < 14000 ? 50 : size < 30000 ? 100 : 0, true)]).then(([heights, texture]) => {
      if (selected !== id || !view3d || !open) return;
      diorama.show({ heights, n, bounds: frame, texture, subject: { x: (frame[0] + frame[2]) / 2, z: (frame[1] + frame[3]) / 2 }, extent: size * .86, weather: 'clear',
        route: { points: card.points, colour: commaHsl(card.colour) } });
      canvas.classList.add('ready'); $('mh-hero-note').textContent = '';
    });
  }
  function setView(on) {
    view3d = on; $('mh-hero-box').dataset.view = on ? '3d' : 'chart';
    $('mh-hero-box').querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.view === '3d') === on)));
    if (on) show3d(cards.find(c => c.id === selected)); else { diorama?.hide(); $('mh-hero-note').textContent = ''; }
  }
  $('mh-hero-box').querySelectorAll('[data-view]').forEach(b => { b.onclick = () => setView(b.dataset.view === '3d'); });
  function openBrief() { if (!selected) return; const id = selected; close(false); api.brief(id); }
  $('mh-open').onclick = openBrief;
  $('mh-map').onclick = () => { if (!selected) return; const id = selected; close(false); api.map?.(id); };
  $('mh-back').onclick = () => close();
  $('mh-search').addEventListener('input', e => { query = e.target.value; $('mh-board').scrollTop = 0; renderFeatured(); renderGrid(); });
  $('mh-sort').addEventListener('change', e => { sort = e.target.value; $('mh-board').scrollTop = 0; renderGrid(); });

  // Arrows walk the grid (up and down by a row), Enter opens the brief, Esc goes back, [ and ] change the kind.
  function key(e) {
    if (!open || e.defaultPrevented) return;
    if (e.key === 'Escape') { e.preventDefault(); if (e.target === $('mh-search') && query) { e.target.value = query = ''; renderFeatured(); renderGrid(); } else close(); return; }
    if (e.target === $('mh-search') && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); const b = $('mh-grid').querySelector('[data-id]'); if (b) { select(b.dataset.id); b.focus(); } return; }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === '/') { e.preventDefault(); $('mh-search').focus(); return; }
    const i = shown.findIndex(c => c.id === selected), grid = $('mh-grid');
    const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (step && !e.target.closest?.('.mh-filters')) { e.preventDefault(); const n = stepIndex(i, step, shown.length); if (n >= 0) { select(shown[n].id); grid.querySelector(`[data-id="${shown[n].id}"]`)?.focus({ preventScroll: true }); } return; }
    if (e.key === 'Enter' && !e.target.closest?.('button:not(.mh-card)')) { e.preventDefault(); openBrief(); return; }
    if (e.key === '[' || e.key === ']') {
      e.preventDefault(); const f = hubFilters(all), j = f.findIndex(x => x.id === filter);
      setFilter(f[(j + (e.key === ']' ? 1 : -1) + f.length) % f.length].id);
    }
  }
  window.addEventListener('keydown', key);

  function close(notify = true) {
    if (!open) return;
    open = false; el.hidden = true; diorama?.hide(); if (notify) api.closed?.();
  }
  return {
    open(kind = filter) {
      filter = kind; open = true; el.hidden = false; render();
      select(selected && shown.some(c => c.id === selected) ? selected : shown[0]?.id ?? null, false); $('mh-board').scrollTop = 0;
      $('mh-grid').querySelector('[aria-selected=true]')?.focus({ preventScroll: true });
    },
    close, isOpen: () => open, select: id => { if (open) select(id); }, filter: id => { if (open) setFilter(id); },
    search: q => { if (open) { $('mh-search').value = query = q; renderFeatured(); renderGrid(); } },
    sort: id => { if (open) { $('mh-sort').value = sort = id; renderGrid(); } },
    view3d: on => { if (open) setView(on); },
    view: () => open && { filter, query, sort, selected, shown: shown.length, painted: el.querySelectorAll('canvas.painted').length, view3d, ready: $('mh-diorama').classList.contains('ready') },
  };
}
