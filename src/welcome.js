// The first-run welcome: on a first visit the game opens on the Alpine Valley as a slowly turning block of real terrain
// under a golden sky, the Aeronaut title over it, a field for the pilot's name, and three ways in: Learn to fly (the
// flight school's first lesson), Just fly (the showroom, then the world map) and Explore the world (the world map).
// "Skip to the hangar" or Esc lands on the main menu. The terrain comes from the world map's worker and diorama
// (src/world-map-worker.js, src/world-map-diorama.js). Data in src/welcome-data.js.
import './welcome.css';
import { createDiorama } from './world-map-diorama.js';
import { WELCOME_PATHS, WELCOME_VIEW, pilotName } from './welcome-data.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ICONS = {
  learn: '<path d="M2 9 12 4l10 5-10 5Z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/><path d="M22 9v6"/>',
  fly: '<path d="M10.5 21 12 17l1.5 4M12 3c.8 0 1.3 1 1.3 2.2V10l7.7 4.5v2L13.3 14v3.2M12 3c-.8 0-1.3 1-1.3 2.2V10L3 14.5v2l7.7-2.5v3.2"/>',
  explore: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
};

/**
 * Builds the welcome into `root`. `api`: name() (the career's pilot name), choose(path, name) (one of WELCOME_PATHS'
 * ids, or 'skip'; name is null when left blank). Returns { open(), close(), isOpen() }.
 */
export function createWelcome(root, api) {
  const el = document.createElement('section');
  el.className = 'welcome'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'welcome-title');
  el.innerHTML = `<canvas class="welcome-world" id="welcome-world" aria-hidden="true"></canvas><div class="welcome-shade" aria-hidden="true"></div>
    <div class="welcome-main">
      <p class="welcome-kicker"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="m6 29 13-22h4L12 29H6Zm13 0 9-15 8 15H19Z" fill="currentColor"/></svg>Welcome to</p>
      <h1 id="welcome-title">Aeronaut</h1>
      <p class="welcome-lead">An alpine world to fly: valleys, glaciers, lakes and the sea, fifteen airfields and thirty aircraft, from an ultralight to an airliner.</p>
      <label class="welcome-name"><span>Your pilot name</span><input id="welcome-name" type="text" maxlength="24" autocomplete="nickname" placeholder="Pilot" spellcheck="false"></label>
      <h2>How would you like to start?</h2>
      <div class="welcome-paths">${WELCOME_PATHS.map((p, i) => `<button class="welcome-path${i === 0 ? ' first' : ''}" data-path="${p.id}">
        <i><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[p.id]}</svg></i><span><strong>${esc(p.title)}</strong><small>${esc(p.line)}</small><em>${esc(p.tag)}</em></span><kbd>${p.key}</kbd></button>`).join('')}</div>
      <button class="welcome-skip" id="welcome-skip">Skip to the hangar <kbd>Esc</kbd></button>
    </div>
    <p class="welcome-place" aria-hidden="true">Lake Azure and Alpine Field · <span>the world, as you will fly it</span></p>`;
  root.append(el);
  const $ = id => el.querySelector(`#${id}`);
  let open = false, diorama = null, worker = null;

  // The valley behind: its ground and a painted relief from the world map's worker, shown as a turning block.
  function backdrop() {
    if (diorama) { if (diorama.scene) diorama.show(diorama.scene); return; }
    diorama = createDiorama($('welcome-world'), { reducedMotion, minutes: 2.5, offset: (w, h) => w > 760 && !(w <= 1100 && h > w) ? [-w * .2, h * .02] : [0, h * (w > 760 ? .27 : .3)] });
    if (!diorama) return;
    const { centre, size, grid, texture } = WELCOME_VIEW, bounds = [centre.x - size / 2, centre.z - size / 2, centre.x + size / 2, centre.z + size / 2];
    worker = new Worker(new URL('./world-map-worker.js', import.meta.url), { type: 'module' });
    const got = {};
    worker.onmessage = ({ data: { id, data } }) => {
      got[id] = data;
      if (!got.heights || !got.relief) return;
      const c = document.createElement('canvas'); c.width = c.height = texture;
      c.getContext('2d').putImageData(new ImageData(got.relief, texture, texture), 0, 0);
      diorama.scene = { heights: got.heights, n: grid, bounds, texture: c, subject: centre, extent: size * 1.08, marker: null, weather: 'golden' };
      worker.terminate(); worker = null;
      if (open) { diorama.show(diorama.scene); el.classList.add('ready'); }
    };
    worker.postMessage({ id: 'heights', bounds, cols: grid, rows: grid, options: { heights: true } });
    worker.postMessage({ id: 'relief', bounds, cols: texture, rows: texture, options: { exaggeration: 1.3, contour: 0 } });
  }

  function choose(path) {
    const name = pilotName($('welcome-name').value);
    close(); api.choose(path, name);
  }
  el.querySelectorAll('[data-path]').forEach(b => { b.onclick = () => choose(b.dataset.path); });
  $('welcome-skip').onclick = () => choose('skip');
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); choose('skip'); return; }
    if (e.target instanceof HTMLInputElement) { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-path]').focus(); } return; }
    const p = WELCOME_PATHS.find(x => x.key === e.key); if (p) { e.preventDefault(); choose(p.id); }
  });

  function close() {
    if (!open) return;
    open = false; el.hidden = true; diorama?.hide();
  }
  return {
    open() {
      if (open) return;
      open = true; el.hidden = false; $('welcome-name').value = api.name?.() && api.name() !== 'Pilot' ? api.name() : '';
      backdrop(); el.querySelector('[data-path]').focus({ preventScroll: true });
    },
    close, isOpen: () => open,
  };
}
