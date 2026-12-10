// "What's new": a returning pilot opens on the big changes since they last looked, a grid of eight glass tiles over the
// hangar, each with art, two lines and a way to try it (or the keys that reach it in flight). Shown once per edition;
// the menu's "What's new" pill brings it back. Data in src/whats-new-data.js.
import './whats-new.css';
import { WHATS_NEW, WHATS_NEW_EDITION } from './whats-new-data.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Line art per tile, drawn large in the tile's colour.
const ART = {
  glass: '<path d="M14 16v32M50 16v32"/><path d="M10 32h8M46 32h8"/><path d="M22 32h20" stroke-width="2.5"/><path d="M24 24h6M34 24h6M24 40h6M34 40h6"/><path d="M20 20a16 16 0 0 1 24 0"/>',
  map: '<path d="m8 16 16-6 16 6 16-6v38l-16 6-16-6-16 6Z"/><path d="M24 10v38M40 16v38"/><circle cx="31" cy="28" r="4"/>',
  showroom: '<path d="M14 40h36M10 48h44"/><path d="M32 14c2 0 3 2 3 4v8l14 8v4l-14-4v6l4 3v3l-7-2-7 2v-3l4-3v-6l-14 4v-4l14-8v-8c0-2 1-4 3-4Z"/>',
  photo: '<rect x="8" y="16" width="48" height="34" rx="5"/><circle cx="32" cy="33" r="10"/><path d="M22 16l4-6h12l4 6"/><path d="M46 24h3"/>',
  school: '<path d="M4 24 32 12l28 12-28 12Z"/><path d="M14 29v12c8 6 28 6 36 0V29"/><path d="M60 24v14"/>',
  career: '<circle cx="32" cy="26" r="12"/><path d="m27 36-4 16 9-5 9 5-4-16"/><path d="m28 26 3 3 6-6"/>',
  sky: '<path d="M20 44h26a9 9 0 0 0 0-18 13 13 0 0 0-25 4 7 7 0 0 0-1 14Z"/><path d="M44 12v4M54 16l-3 3M58 26h-4"/>',
  world: '<path d="M6 48 22 24l10 14 8-10 18 20Z"/><path d="M18 30l4-6 4 6"/><circle cx="46" cy="16" r="5"/>',
};
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/** Builds the screen into `root`. `api`: act(action) (open what a tile offers), closed(). Returns { open(), close(), isOpen() }. */
export function createWhatsNew(root, api) {
  const el = document.createElement('section');
  el.className = 'whats-new'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wn-title');
  el.innerHTML = `<div class="wn-panel">
    <header class="wn-head"><div><p class="wn-kicker">Since your last flight</p><h1 id="wn-title">What's new in Aeronaut</h1></div>
      <button class="wn-close" id="wn-close" aria-label="Close">${icon('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
    <div class="wn-grid">${WHATS_NEW.map((t, i) => `<article class="wn-tile" style="--h:${t.hue};--i:${i}">
      <div class="wn-art" aria-hidden="true"><svg viewBox="0 0 64 64">${ART[t.id] ?? ''}</svg></div>
      <h2>${esc(t.title)}</h2><p>${esc(t.text)}</p>
      <div class="wn-foot">${t.action ? `<button data-action="${t.action}">${esc(t.label)}${icon('<path d="M7 17 17 7M9 7h8v8"/>')}</button>` : ''}${t.keys.map(k => `<kbd>${esc(k)}</kbd>`).join('')}${!t.action && t.keys.length ? '<span>in flight</span>' : ''}</div>
    </article>`).join('')}</div>
    <footer class="wn-footer"><span>Edition ${esc(WHATS_NEW_EDITION.split('-').reverse().join('.'))} · the hangar's "What's new" pill brings this back</span><button class="wn-go" id="wn-go">To the hangar <kbd>Esc</kbd></button></footer>
  </div>`;
  root.append(el);
  const $ = id => el.querySelector(`#${id}`);
  let open = false;
  el.querySelectorAll('[data-action]').forEach(b => { b.onclick = () => { close(false); api.act(b.dataset.action); }; });
  $('wn-close').onclick = () => close(); $('wn-go').onclick = () => close();
  el.addEventListener('click', e => { if (e.target === el) close(); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  function close(notify = true) { if (!open) return; open = false; el.hidden = true; if (notify) api.closed?.(); }
  return {
    open() { if (open) return; open = true; el.hidden = false; $('wn-go').focus({ preventScroll: true }); },
    close, isOpen: () => open,
  };
}
