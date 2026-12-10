// The flight-deck tour: on a first flight with the glass HUD the flight holds still and a spotlight walks through the
// instruments (airspeed, altitude, attitude, heading, systems, map), each with a short callout beside it, ending on the
// keys worth knowing. Next (→, Enter), Back (←), Skip (Esc). Shown once. Steps and placement in src/hud-tour-data.js.
import './hud-tour.css';
import { tourSteps, calloutPosition, centreRect } from './hud-tour-data.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const visible = sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden'; };

/**
 * Builds the tour into `root`. `api`: context() ({ heli, touch }), enter() / exit() (hold the flight still and release
 * it), done() (remember it). Returns { open(), close(), isOpen(), step(n) }.
 */
export function createHudTour(root, api) {
  const el = document.createElement('div');
  el.className = 'hud-tour'; el.hidden = true;
  el.innerHTML = `<div class="tour-spot" id="tour-spot" aria-hidden="true"></div>
    <section class="tour-card" id="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <p class="tour-count" id="tour-count"></p><h2 id="tour-title"></h2><p class="tour-text" id="tour-text"></p><dl class="tour-keys" id="tour-keys"></dl>
      <div class="tour-actions"><button class="tour-skip" id="tour-skip">Skip tour</button><span class="tour-pips" id="tour-pips"></span>
        <button class="tour-back" id="tour-back" aria-label="Back">‹</button><button class="tour-next" id="tour-next">Next</button></div>
    </section>`;
  root.append(el);
  const $ = id => el.querySelector(`#${id}`);
  let open = false, steps = [], index = 0;

  function render() {
    const s = steps[index], ctx = api.context(), last = index === steps.length - 1;
    $('tour-count').textContent = s.target ? `${index} of ${steps.length - 2}` : index === 0 ? 'First flight' : 'Ready';
    $('tour-title').textContent = s.title; $('tour-text').textContent = s.text(ctx);
    $('tour-keys').innerHTML = (s.keys ?? []).map(([k, v]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${esc(v)}</dd></div>`).join('');
    $('tour-keys').hidden = !s.keys;
    $('tour-next').textContent = index === 0 ? 'Start the tour' : last ? 'Fly' : 'Next';
    $('tour-back').hidden = index === 0; $('tour-skip').hidden = last;
    $('tour-pips').innerHTML = steps.slice(1, -1).map((_, i) => `<i class="${i + 1 === index ? 'now' : i + 1 < index ? 'done' : ''}"></i>`).join('');
    place();
    $('tour-next').focus({ preventScroll: true });
  }
  function place() {
    if (!open) return;
    const s = steps[index], vw = innerWidth, vh = innerHeight, spot = $('tour-spot'), card = $('tour-card');
    let rect = null;
    if (s.target === 'centre') rect = centreRect(vw, vh);
    else if (s.target) { const r = document.querySelector(s.target)?.getBoundingClientRect(); if (r) rect = { x: r.x - 8, y: r.y - 8, w: r.width + 16, h: r.height + 16 }; }
    el.classList.toggle('spotlit', !!rect);
    if (rect) Object.assign(spot.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    const p = calloutPosition(rect, card.offsetWidth, card.offsetHeight, vw, vh, s.side);
    Object.assign(card.style, { left: `${p.x}px`, top: `${p.y}px` }); card.dataset.side = p.side;
  }
  function go(n) { index = Math.max(0, Math.min(steps.length - 1, n)); render(); }
  function finish() { close(); api.done(); }
  $('tour-next').onclick = () => index === steps.length - 1 ? finish() : go(index + 1);
  $('tour-back').onclick = () => go(index - 1);
  $('tour-skip').onclick = finish;
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('button'))) { e.preventDefault(); $('tour-next').click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    e.stopPropagation();
  });
  window.addEventListener('resize', place);

  function close() {
    if (!open) return;
    open = false; el.hidden = true; api.exit();
  }
  return {
    open() {
      if (open) return false;
      steps = tourSteps(visible); open = true; el.hidden = false; index = 0; api.enter(); render();
      return true;
    },
    close, isOpen: () => open, step: n => { if (open) go(n); },
  };
}
