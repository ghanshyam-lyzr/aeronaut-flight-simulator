// The mission debrief: when a mission ends the flight's panels step away and the end of the flight fills the screen.
// It shows the verdict, the mission's name in large type, the score counting up and the stars landing one by one,
// the readings as tiles, and the objectives as a timeline with the times they were reached. A map shows the planned
// route against the track actually flown, painted over the relief. Along the bottom: fly again, the next mission,
// the replay, the share card and back to free flight. It stands in for the result panel (#landing-result): its
// buttons press the panel's own, and it closes when the panel hides. Data in src/debrief-data.js.
import './debrief.css';
import { countUp, starTimes, debriefFrame, trackPoints, timeline, metricTone, verdictTone } from './debrief-data.js';
import { routePixels } from './mission-hub-data.js';
import { missionRoutes, kindStyle } from './world-map.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  retry: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>', film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>', exit: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/>',
  check: '<path d="m5 12 5 5 9-10"/>', cross: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8Z"/></svg>';

/**
 * The debrief's data from the result: `info` is the result card's (resultCardInfo), `mission` the catalog mission,
 * `report` the objectives reached (name, time, failed, note), `total` how many there were, `next` the next mission
 * ({ label, lesson }), `retryLabel`, `promotion` (markup or ''), `reviews` (the passengers' view or null), `replay`.
 */
export function debriefData({ info, mission, report = [], total = report.length, next = null, retryLabel = 'Fly it again', promotion = '', reviews = null, replay = false }) {
  const [colour, letter] = kindStyle(mission.kind), planned = missionRoutes([mission])[0]?.points ?? [], flown = trackPoints(info.route ?? []);
  let length = 0; for (let i = 1; i < flown.length; i++) length += Math.hypot(flown[i][0] - flown[i - 1][0], flown[i][1] - flown[i - 1][1]);
  return { id: mission.id, done: info.done, verdict: info.verdict, name: info.name, subtitle: info.subtitle, score: info.score ?? 0, stars: info.stars ?? 0, headline: info.headline,
    metrics: info.metrics ?? [], colour, letter, planned, flown, marks: info.marks ?? [], steps: timeline(report, total, mission.objectives.map(o => o.name)),
    next: next && { kind: next.lesson ? 'lesson' : 'mission', label: next.label }, retryLabel, promotion, reviews, replay,
    distance: length > 300 ? `${(length / 1000).toFixed(length < 10000 ? 1 : 0)} km flown` : '', pilot: info.pilot, rank: info.rank, aircraft: info.aircraft };
}

/**
 * Builds the debrief into `stage` (the flight stage, so replay and photo mode hide it like the panels). `api`: retry(),
 * next(), replay(), share(), exit(). Returns { show(data, panel), close(), isOpen() }.
 */
export function createDebrief(stage, api) {
  const el = document.createElement('section');
  el.className = 'debrief-root'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'db-name');
  stage.append(el);
  let open = false, data = null, frame = 0, opened = 0, watcher = null, worker = null, poll = 0;
  const CAMERA_NAMES = { flyby: 'Flyby', chase: 'Chase', tower: 'From the tower', orbit: 'Orbit' };
  // The replay behind (main.js's ambient replay): a chip names the camera while it runs.
  function backdrop() {
    const b = api.backdrop?.(), chip = el.querySelector('#db-replay'); if (!chip) return;
    chip.hidden = !b; el.classList.toggle('replaying', !!b); if (b) el.querySelector('#db-camera').textContent = CAMERA_NAMES[b.camera] ?? b.camera;
  }

  function markup(d) {
    const tone = verdictTone(d.done, d.stars), steps = d.steps ?? [];
    return `<div class="db-shade" aria-hidden="true"></div><p class="db-replay" id="db-replay" hidden><i></i>Replay <span id="db-camera"></span></p>
    <div class="db-main">
      <p class="db-verdict ${tone}"><span class="db-badge" style="--kind:${d.colour}">${esc(d.letter)}</span>${esc(d.verdict)}</p>
      <h1 id="db-name">${esc(d.name)}</h1>
      <p class="db-subtitle">${esc(d.subtitle)}</p>
      ${d.done ? `<div class="db-score"><strong id="db-score">0</strong><span>points</span><div class="db-stars" aria-label="${d.stars} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < d.stars ? 'earned' : ''}" data-star="${i}">${STAR}</i>`).join('')}</div></div>`
        : `<div class="db-score ended"><strong>${steps.filter(s => s.state === 'done').length}<small> of ${steps.length}</small></strong><span>objectives</span></div>`}
      <p class="db-headline">${esc(d.headline)}</p>
      ${d.promotion ? `<div class="db-promotion">${d.promotion}</div>` : ''}
      <dl class="db-metrics">${d.metrics.map(m => `<div class="${d.done || m.label === 'Penalties' ? metricTone(m) : 'plain'}"><dt>${esc(m.label)}</dt><dd>${esc(m.value)}${m.unit ? `<small>${esc(m.unit)}</small>` : ''}</dd></div>`).join('')}</dl>
      ${steps.length ? `<ol class="db-steps" style="--kind:${d.colour}">${steps.map(s => `<li class="${s.state}"><i>${s.state === 'done' ? svg(ICONS.check) : s.state === 'failed' ? svg(ICONS.cross) : s.n}</i><span>${esc(s.name)}</span><small>${s.time}${s.note ? ` · ${esc(s.note)}` : ''}</small></li>`).join('')}</ol>` : ''}
    </div>
    <aside class="db-side">
      <figure class="db-map" style="--kind:${d.colour}"><canvas id="db-map" width="640" height="400" aria-hidden="true"></canvas>
        <figcaption><span><i class="planned"></i>Planned route</span><span><i class="flown"></i>Your track</span>${d.distance ? `<span class="db-dist">${esc(d.distance)}</span>` : ''}</figcaption></figure>
      ${d.reviews ? `<div class="db-reviews"><p><strong>${esc(d.reviews.title)}</strong><b aria-label="${d.reviews.rating} of 5 stars">${'★'.repeat(d.reviews.rating)}${'☆'.repeat(5 - d.reviews.rating)}</b></p>${d.reviews.reviews.slice(0, 2).map(r => `<blockquote>“${esc(r.text)}”<cite>${esc(r.name)}</cite></blockquote>`).join('')}</div>` : ''}
      <p class="db-pilot">${esc(d.pilot)} · ${esc(d.rank)} · ${esc(d.aircraft)}</p>
    </aside>
    <nav class="db-actions" aria-label="What next">
      <button class="db-primary" data-act="retry">${svg(ICONS.retry)}${esc(d.retryLabel)}</button>
      ${d.next ? `<button class="db-next" data-act="next"><span><small>Next ${esc(d.next.kind)}</small>${esc(d.next.label)}</span>${svg(ICONS.next)}</button>` : ''}
      ${d.replay ? `<button data-act="replay">${svg(ICONS.film)}Watch the replay</button>` : ''}
      <button data-act="share">${svg(ICONS.share)}Save &amp; share the card</button>
      <button class="db-exit" data-act="exit">${svg(ICONS.exit)}Back to free flight</button>
    </nav>`;
  }

  // The map: the relief from the world map's worker, the plan dashed in the mission's colour, the track in white.
  function paintMap(d) {
    const canvas = el.querySelector('#db-map'), w = canvas.width, h = canvas.height;
    const planned = d.planned ?? [], flown = trackPoints(d.flown ?? []), frame = debriefFrame(planned, flown, w / h);
    const draw = img => {
      if (!open || data !== d) return;
      const ctx = canvas.getContext('2d');
      if (img) ctx.putImageData(img, 0, 0); else { ctx.fillStyle = '#1b2227'; ctx.fillRect(0, 0, w, h); }
      const line = (pts, style, width, dash = []) => { if (pts.length < 2) return; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.setLineDash(dash); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke(); ctx.setLineDash([]); };
      ctx.lineJoin = ctx.lineCap = 'round';
      const p = routePixels(planned, frame, w, h), f = routePixels(flown, frame, w, h);
      line(p, 'hsl(210 30% 4% / .55)', 7); line(p, d.colour, 3, [12, 8]);
      line(f, 'hsl(210 30% 4% / .6)', 8); line(f, '#f6f6f1', 3.2);
      for (const m of d.marks ?? []) {
        const [[x, y]] = routePixels([[m.x, m.z]], frame, w, h);
        ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = m.done ? d.colour : 'hsl(210 20% 8%)'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = m.done ? 'hsl(210 20% 6%)' : d.colour; ctx.stroke();
        if (m.done) { ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x - 1, y + 3.5); ctx.lineTo(x + 4.5, y - 3.5); ctx.strokeStyle = 'hsl(210 20% 6%)'; ctx.lineWidth = 2.2; ctx.stroke(); }
      }
      const end = f.at(-1); if (end) { ctx.beginPath(); ctx.arc(end[0], end[1], 7, 0, Math.PI * 2); ctx.fillStyle = '#f6f6f1'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'hsl(210 20% 6%)'; ctx.stroke(); }
      canvas.classList.add('painted');
    };
    draw(null);
    try {
      worker ??= new Worker(new URL('./world-map-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, data: px } }) => { if (id === d.id) draw(new ImageData(px, w, h)); };
      worker.postMessage({ id: d.id, bounds: frame, cols: w, rows: h, options: { exaggeration: 1.35, contour: frame[2] - frame[0] < 14000 ? 50 : 0 } });
    } catch { /* No workers: the plain ground stays. */ }
  }

  // The score counts up while the stars land; reduced motion shows them at once.
  function animate() {
    cancelAnimationFrame(frame);
    if (!open || !data?.done) return;
    const t = reducedMotion() ? 99 : (performance.now() - opened) / 1000, score = el.querySelector('#db-score');
    if (score) score.textContent = countUp(t, data.score).toLocaleString('en');
    starTimes(data.stars).forEach((at, i) => { if (t >= at) el.querySelector(`[data-star="${i}"]`)?.classList.add('in'); });
    if (t < 2.4) frame = requestAnimationFrame(animate);
  }

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'retry' || act === 'next' || act === 'exit') close();
    api[act]?.();
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); api.exit?.(); } });

  function close() {
    if (!open) return;
    open = false; el.hidden = true; document.body.classList.remove('debrief-open'); cancelAnimationFrame(frame); watcher?.disconnect(); watcher = null; clearInterval(poll);
    api.closed?.();
  }
  return {
    /** Opens over the stage with `d`; closes by itself when `panel` (the result panel it stands in for) hides. */
    show(d, panel = null) {
      data = d; open = true; opened = performance.now();
      el.innerHTML = markup(d); el.hidden = false; document.body.classList.add('debrief-open');
      el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
      paintMap(d); animate(); clearInterval(poll); poll = setInterval(backdrop, 500); setTimeout(backdrop, 50);
      el.querySelector('.db-primary')?.focus({ preventScroll: true });
      watcher?.disconnect();
      if (panel && 'MutationObserver' in globalThis) { watcher = new MutationObserver(() => { if (panel.hidden) close(); }); watcher.observe(panel, { attributes: true, attributeFilter: ['hidden'] }); }
    },
    close, isOpen: () => open,
    view: () => open && { replay: !el.querySelector('#db-replay')?.hidden, camera: el.querySelector('#db-camera')?.textContent ?? '', name: data.name, score: el.querySelector('#db-score')?.textContent ?? null, stars: el.querySelectorAll('.db-stars i.in').length, map: el.querySelector('#db-map')?.classList.contains('painted') ?? false },
  };
}
