// Photo mode: the flight holds still and the interface steps away. A camera of its own orbits the aircraft (drag,
// scroll to move in, Shift + scroll for the lens), a glass panel sets the look (exposure, contrast, saturation,
// warmth, vignette, focus blur, or a one-click preset), the lens, distance and tilt, and the frame (screen, 16:9,
// 2.39:1, 4:5, 1:1, with a thirds grid). A free camera flies anywhere within 3 km (W A S D, Q E, drag to look). A share
// card (src/share-card.js) captions the photo. The shutter bakes look, crop and card into a PNG and opens a share sheet
// (Download, Copy, Share). The arithmetic is in src/photo-look.js; main.js pauses the flight and hands this module the
// camera while it is active.
import './photo-mode.css';
import * as THREE from 'three';
import { CARD_STYLES, drawShareCard } from './share-card.js';
import { LOOK_SLIDERS, LOOK_PRESETS, NEUTRAL_LOOK, normalizeLook, lookFilter, lookExposure, warmthOverlay, vignetteStrength, blurRadius,
  LENS, lensFov, orbitOffset, FRAMES, frameRect } from './photo-look.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/**
 * Builds photo mode into `stage` (the flight stage). `api`: canvas (the renderer's), render() (draw one frame now,
 * at full resolution) and shot() (the photo is taken: back to the usual resolution), radius() (the aircraft's bounding radius, metres), baseExposure() (the renderer's exposure outside photo mode), setExposure(v), heightAt(x, z),
 * enter() / exit() (pause and resume the flight around it), changed() (the scene needs drawing), info() (what the share
 * card says: src/share-card.js drawShareCard).
 * Returns { open(), close(), active, place(camera, state, radius), key(event) }.
 */
export function createPhotoMode(stage, api) {
  const root = document.createElement('div');
  root.className = 'photo-mode-root'; root.hidden = true;
  root.innerHTML = `<div class="photo-drag" id="photo-drag" aria-label="Drag to orbit the aircraft; scroll to move in"></div>
    <div class="photo-warmth" id="photo-warmth" aria-hidden="true"></div><div class="photo-blur" id="photo-blur" aria-hidden="true"></div>
    <div class="photo-vignette" id="photo-vignette" aria-hidden="true"></div>
    <div class="photo-frame" id="photo-frame" aria-hidden="true"><canvas class="photo-card" id="photo-card"></canvas><div class="photo-grid" id="photo-grid" hidden><i></i><i></i><i></i><i></i></div></div>
    <p class="photo-hint" id="photo-hint">Drag to orbit · scroll to move in · Shift + scroll for the lens</p>
    <aside class="photo-panel" id="photo-panel" aria-label="Photo settings">
      <p class="photo-kicker">${icon('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>')}Photo mode</p>
      <h2>Frame your shot</h2>
      <h3>Look</h3><div class="photo-chips" id="photo-presets" role="radiogroup" aria-label="Look presets"></div>
      <div class="photo-sliders" id="photo-look"></div>
      <h3>Camera</h3><div class="photo-chips" id="photo-modes" role="radiogroup" aria-label="Camera"><button role="radio" data-mode="orbit" aria-checked="true">Orbit</button><button role="radio" data-mode="free" aria-checked="false">Free camera</button></div>
      <div class="photo-sliders" id="photo-camera"></div>
      <h3>Frame</h3><div class="photo-chips" id="photo-frames" role="radiogroup" aria-label="Frame"></div>
      <label class="photo-toggle"><input type="checkbox" id="photo-grid-toggle"> Thirds grid</label>
      <h3>Card</h3><div class="photo-chips" id="photo-cards" role="radiogroup" aria-label="Caption card"></div>
    </aside>
    <div class="photo-bar">
      <button class="photo-exit" id="photo-exit">${icon('<path d="m15 5-7 7 7 7"/>')}Back to flight <kbd>Esc</kbd></button>
      <button class="photo-shutter" id="photo-shutter" aria-label="Take photo (Enter)"><i></i></button>
      <button class="photo-hide" id="photo-hide" aria-pressed="false">Hide panel <kbd>H</kbd></button>
    </div>
    <div class="photo-flash" id="photo-flash" aria-hidden="true"></div>
    <section class="photo-sheet" id="photo-sheet" role="dialog" aria-label="Your photo" hidden>
      <img id="photo-sheet-img" alt="The photo just taken">
      <div class="photo-sheet-side"><p class="photo-kicker">${icon('<path d="M20 6 9 17l-5-5"/>')}Photo taken</p><h2 id="photo-sheet-title">Your shot</h2><p class="photo-sheet-meta" id="photo-sheet-meta"></p>
        <button class="photo-sheet-primary" id="photo-download">${icon('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>')}Download PNG</button>
        <button id="photo-copy">${icon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>')}Copy image</button>
        <button id="photo-share" hidden>${icon('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>')}Share…</button>
        <p class="photo-sheet-note" id="photo-sheet-note" role="status"></p>
        <button class="photo-sheet-close" id="photo-again">Keep shooting <kbd>Esc</kbd></button></div>
    </section>`;
  stage.append(root);
  const $ = id => root.querySelector(`#${id}`);
  const camera = { yaw: .7, pitch: .16, distance: 0, lens: LENS.neutral, tilt: 0 };
  let look = { ...NEUTRAL_LOOK }, frame = 'free', card = 'postcard', mode = 'orbit', active = false, radius = 10, drag = null, info = null, last = null;
  // The free camera: its own position and look direction, flown with W A S D / Q E (Shift faster), dragged to look.
  const free = { position: new THREE.Vector3(), yaw: 0, pitch: 0, init: true, last: 0 }, held = new Set(), _dir = new THREE.Vector3();
  const FREE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'], FREE_RANGE = 3000;

  // ---- Panel ----------------------------------------------------------------------------------------------------
  const CAMERA_SLIDERS = [
    { key: 'lens', label: 'Lens', min: LENS.min, max: LENS.max, step: 1, unit: 'mm' },
    { key: 'distance', label: 'Distance', min: 1, max: 12, step: .1, unit: '×' },
    { key: 'tilt', label: 'Tilt', min: -30, max: 30, step: 1, unit: '°' },
  ];
  const slider = (s, value) => `<label class="photo-slider"><span>${s.label}<output id="photo-${s.key}-value">${format(s, value)}</output></span>
    <input type="range" id="photo-${s.key}" data-key="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${value}"></label>`;
  function format(s, v) {
    if (s.key === 'exposure') return `${v > 0 ? '+' : ''}${Number(v).toFixed(2)} EV`;
    if (s.key === 'distance') return `${Number(v).toFixed(1)}×`;
    return `${v > 0 && s.min < 0 ? '+' : ''}${Math.round(v)}${s.unit ? ` ${s.unit}` : ''}`.replace(' °', '°');
  }
  function renderPanel() {
    $('photo-presets').innerHTML = LOOK_PRESETS.map(p => `<button role="radio" data-preset="${p.id}" aria-checked="${matches(p.look)}">${esc(p.label)}</button>`).join('');
    $('photo-presets').querySelectorAll('button').forEach(b => { b.onclick = () => { look = { ...LOOK_PRESETS.find(p => p.id === b.dataset.preset).look }; renderPanel(); apply(); }; });
    $('photo-look').innerHTML = LOOK_SLIDERS.map(s => slider(s, look[s.key])).join('');
    $('photo-camera').innerHTML = CAMERA_SLIDERS.map(s => slider(s, s.key === 'distance' ? camera.distance / radius : camera[s.key])).join('');
    $('photo-frames').innerHTML = FRAMES.map(f => `<button role="radio" data-frame="${f.id}" aria-checked="${f.id === frame}">${f.label}</button>`).join('');
    $('photo-frames').querySelectorAll('button').forEach(b => { b.onclick = () => { frame = b.dataset.frame; renderPanel(); apply(); }; });
    $('photo-cards').innerHTML = CARD_STYLES.map(c => `<button role="radio" data-card="${c.id}" aria-checked="${c.id === card}">${c.label}</button>`).join('');
    $('photo-cards').querySelectorAll('button').forEach(b => { b.onclick = () => { card = b.dataset.card; renderPanel(); apply(); }; });
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    $('photo-distance')?.closest('label')?.toggleAttribute('hidden', mode === 'free');
    root.querySelectorAll('.photo-sliders input').forEach(input => {
      input.oninput = () => {
        const key = input.dataset.key, v = Number(input.value), s = [...LOOK_SLIDERS, ...CAMERA_SLIDERS].find(x => x.key === key);
        if (key in look) look[key] = v; else if (key === 'distance') camera.distance = v * radius; else camera[key] = v;
        $(`photo-${key}-value`).textContent = format(s, v);
        if (key in look) root.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-checked', String(matches(LOOK_PRESETS.find(p => p.id === b.dataset.preset).look))));
        apply();
      };
    });
  }
  const matches = l => LOOK_SLIDERS.every(s => Math.abs((l[s.key] ?? 0) - look[s.key]) < 1e-9);

  // ---- The look, previewed over the live canvas -------------------------------------------------------------------
  function apply() {
    const l = normalizeLook(look), w = warmthOverlay(l), h = stage.clientHeight;
    api.canvas.style.filter = lookFilter(l);
    api.setExposure(lookExposure(api.baseExposure(), l));
    $('photo-warmth').style.background = w?.color ?? 'transparent'; $('photo-warmth').style.opacity = w?.alpha ?? 0;
    const r = blurRadius(l, h); $('photo-blur').style.backdropFilter = $('photo-blur').style.webkitBackdropFilter = r > 0 ? `blur(${r.toFixed(1)}px)` : 'none';
    $('photo-vignette').style.setProperty('--vignette', vignetteStrength(l).toFixed(3));
    const f = FRAMES.find(x => x.id === frame), rect = frameRect(f.aspect, stage.clientWidth, h), box = $('photo-frame');
    Object.assign(box.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    box.classList.toggle('cropped', !!f.aspect);
    $('photo-grid').hidden = !$('photo-grid-toggle').checked;
    drawCardPreview(rect); root.classList.toggle('card-postcard', card === 'postcard');
    api.changed();
  }
  // The card over the frame, drawn with the same code as the PNG (src/share-card.js).
  function drawCardPreview(rect) {
    const cv = $('photo-card'), r = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(rect.w * r); cv.height = Math.round(rect.h * r); cv.style.width = `${rect.w}px`; cv.style.height = `${rect.h}px`;
    const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, rect.w, rect.h);
    drawShareCard(c, rect.w, rect.h, info, card);
  }
  function setMode(m) {
    mode = m; free.init = true; held.clear();
    $('photo-hint').textContent = m === 'free' ? 'Drag to look · W A S D to fly · Q E down and up · Shift faster · Shift + scroll for the lens' : 'Drag to orbit · scroll to move in · Shift + scroll for the lens';
    renderPanel(); apply();
  }
  root.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });

  // ---- Camera -----------------------------------------------------------------------------------------------------
  /** Place the camera for the aircraft state `s` (its bounding radius `r` metres). */
  function place(cam, s, r) {
    if (r && Math.abs(r - radius) > .01) { camera.distance = camera.distance ? camera.distance / radius * r : r * 3.2; radius = r; }
    if (mode === 'free') { placeFree(cam, s); return; }
    const target = { x: s.position.x, y: s.position.y + r * .08, z: s.position.z }, o = orbitOffset(s.heading ?? 0, camera.yaw, camera.pitch, camera.distance);
    cam.position.set(target.x + o.x, target.y + o.y, target.z + o.z);
    const floor = api.heightAt(cam.position.x, cam.position.z) + 1.2;
    if (cam.position.y < floor) cam.position.y = floor;
    cam.up.set(0, 1, 0); cam.lookAt(target.x, target.y, target.z); cam.rotateZ(camera.tilt * Math.PI / 180);
    cam.fov = lensFov(camera.lens);
  }
  function placeFree(cam, s) {
    const now = performance.now() / 1000, dt = Math.min(.1, Math.max(0, now - (free.last || now))); free.last = now;
    if (free.init) {
      // Start where the orbit camera stood, looking the same way.
      free.init = false; free.position.copy(cam.position); cam.getWorldDirection(_dir);
      free.yaw = Math.atan2(_dir.x, -_dir.z); free.pitch = Math.asin(Math.max(-1, Math.min(1, _dir.y)));
    }
    _dir.set(Math.sin(free.yaw) * Math.cos(free.pitch), Math.sin(free.pitch), -Math.cos(free.yaw) * Math.cos(free.pitch));
    if (held.size) {
      const speed = (held.has('ShiftLeft') || held.has('ShiftRight') ? 160 : 35) * dt, right = new THREE.Vector3(Math.cos(free.yaw), 0, Math.sin(free.yaw));
      const ahead = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0), side = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0), up = (held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0);
      free.position.addScaledVector(_dir, ahead * speed).addScaledVector(right, side * speed); free.position.y += up * speed;
      api.changed();
    }
    // Stay within reach of the aircraft (the world is built round it) and above the ground.
    const off = free.position.clone().sub(s.position); if (off.length() > FREE_RANGE) free.position.copy(s.position).addScaledVector(off.normalize(), FREE_RANGE);
    const floor = api.heightAt(free.position.x, free.position.z) + 1.5; if (free.position.y < floor) free.position.y = floor;
    cam.position.copy(free.position); cam.up.set(0, 1, 0); cam.lookAt(free.position.x + _dir.x, free.position.y + _dir.y, free.position.z + _dir.z);
    cam.rotateZ(camera.tilt * Math.PI / 180); cam.fov = lensFov(camera.lens);
  }
  $('photo-drag').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; $('photo-drag').setPointerCapture?.(e.pointerId); });
  $('photo-drag').addEventListener('pointermove', e => {
    if (!drag) return;
    const zoom = lensFov(camera.lens) / lensFov(LENS.neutral);
    if (mode === 'free') { free.yaw -= (e.clientX - drag.x) * .004 * zoom; free.pitch = Math.max(-1.45, Math.min(1.45, free.pitch + (e.clientY - drag.y) * .004 * zoom)); }
    else { camera.yaw -= (e.clientX - drag.x) * .006; camera.pitch = Math.max(-1.2, Math.min(1.45, camera.pitch + (e.clientY - drag.y) * .005)); }
    drag = { x: e.clientX, y: e.clientY }; api.changed();
  });
  const endDrag = () => { drag = null; };
  $('photo-drag').addEventListener('pointerup', endDrag); $('photo-drag').addEventListener('pointercancel', endDrag);
  $('photo-drag').addEventListener('wheel', e => {
    e.preventDefault();
    if (e.shiftKey) camera.lens = Math.max(LENS.min, Math.min(LENS.max, Math.round(camera.lens * Math.exp(-e.deltaY * .0015))));
    else if (mode === 'free') { _dir.set(Math.sin(free.yaw) * Math.cos(free.pitch), Math.sin(free.pitch), -Math.cos(free.yaw) * Math.cos(free.pitch)); free.position.addScaledVector(_dir, -e.deltaY * .08); }
    else camera.distance = Math.max(radius, Math.min(radius * 12, camera.distance * Math.exp(e.deltaY * .0012)));
    syncCameraSliders(); api.changed();
  }, { passive: false });
  function syncCameraSliders() {
    for (const [key, v] of [['lens', camera.lens], ['distance', camera.distance / radius], ['tilt', camera.tilt]]) {
      const input = $(`photo-${key}`); if (!input) continue; input.value = v;
      $(`photo-${key}-value`).textContent = format({ key, min: key === 'tilt' ? -1 : 0, unit: key === 'lens' ? 'mm' : key === 'tilt' ? '°' : '' }, v);
    }
  }

  // ---- Shutter ----------------------------------------------------------------------------------------------------
  async function shoot() {
    api.render();
    const src = api.canvas, W = src.width, H = src.height, l = normalizeLook(look), scale = W / (stage.clientWidth || W);
    const f = FRAMES.find(x => x.id === frame), r = frameRect(f.aspect, W, H), w = Math.round(r.w), h = Math.round(r.h), x0 = Math.round(r.x), y0 = Math.round(r.y);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const c = out.getContext('2d');
    c.filter = lookFilter(l); c.drawImage(src, -x0, -y0); c.filter = 'none';
    const warm = warmthOverlay(l);
    if (warm) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = warm.alpha; c.fillStyle = warm.color; c.fillRect(0, 0, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    const blur = blurRadius(l, stage.clientHeight) * scale;
    if (blur > .5) {
      // A blurred copy shows through toward the edges only: the centre stays in focus, as in the preview.
      const soft = document.createElement('canvas'); soft.width = w; soft.height = h;
      const s = soft.getContext('2d'); s.filter = `blur(${blur.toFixed(1)}px)`; s.drawImage(out, 0, 0); s.filter = 'none';
      s.globalCompositeOperation = 'destination-in'; s.save(); s.translate(w / 2, h / 2); s.scale(w / Math.max(w, h), h / Math.max(w, h));
      const m = Math.max(w, h) / 2, g = s.createRadialGradient(0, 0, m * .45, 0, 0, m * 1.1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      s.fillStyle = g; s.fillRect(-m, -m, m * 2, m * 2); s.restore();
      c.drawImage(soft, 0, 0);
    }
    const v = vignetteStrength(l);
    if (v > 0) {
      c.save(); c.translate(w / 2, h / 2); c.scale(w / Math.max(w, h), h / Math.max(w, h));
      const m = Math.max(w, h) / 2, g = c.createRadialGradient(0, 0, m * .55, 0, 0, m * 1.42); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${v})`);
      c.fillStyle = g; c.fillRect(-m * 1.5, -m * 1.5, m * 3, m * 3); c.restore();
    }
    drawShareCard(c, w, h, info, card);
    api.shot?.();
    const flash = $('photo-flash'); flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
    const blob = await new Promise(resolve => out.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    const name = `aeronaut-photo-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`, url = URL.createObjectURL(blob);
    if (last?.url) URL.revokeObjectURL(last.url);
    last = { name, url, blob, width: w, height: h };
    showSheet();
    return { name, width: w, height: h, size: blob.size };
  }

  // ---- The share sheet --------------------------------------------------------------------------------------------
  const file = () => new File([last.blob], last.name, { type: 'image/png' });
  function showSheet() {
    $('photo-sheet-img').src = last.url; $('photo-sheet-title').textContent = info ? `${info.aircraft}` : 'Your shot';
    $('photo-sheet-meta').textContent = `${last.width} × ${last.height} · ${(last.blob.size / 1048576).toFixed(1)} MB · ${CARD_STYLES.find(c => c.id === card).label} card`;
    $('photo-sheet-note').textContent = '';
    $('photo-share').hidden = !(navigator.canShare?.({ files: [file()] }));
    $('photo-sheet').hidden = false; root.classList.add('sheet-open'); $('photo-download').focus({ preventScroll: true });
  }
  function hideSheet() { $('photo-sheet').hidden = true; root.classList.remove('sheet-open'); $('photo-shutter').focus({ preventScroll: true }); }
  $('photo-download').onclick = () => { const a = document.createElement('a'); a.href = last.url; a.download = last.name; a.click(); $('photo-sheet-note').textContent = `Saved ${last.name}`; };
  $('photo-copy').onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': last.blob })]); $('photo-sheet-note').textContent = 'Copied: paste it anywhere'; }
    catch { $('photo-sheet-note').textContent = 'This browser will not copy images; use Download instead'; }
  };
  $('photo-share').onclick = async () => { try { await navigator.share({ files: [file()], title: info?.aircraft ?? 'Aeronaut', text: info?.place ?? '' }); } catch { /* the user closed the share sheet */ } };
  $('photo-again').onclick = hideSheet;

  // ---- Open / close -------------------------------------------------------------------------------------------------
  $('photo-exit').onclick = () => close();
  $('photo-shutter').onclick = () => shoot();
  $('photo-hide').onclick = () => togglePanel();
  $('photo-grid-toggle').onchange = apply;
  function togglePanel() { const hidden = root.classList.toggle('panel-hidden'); $('photo-hide').setAttribute('aria-pressed', String(hidden)); $('photo-hide').firstChild.textContent = hidden ? 'Show panel ' : 'Hide panel '; }
  // Keys reach photo mode from main.js's window handler; sliders keep their own arrow keys.
  window.addEventListener('keyup', e => { if (held.delete(e.code)) api.changed(); });
  window.addEventListener('blur', () => held.clear());

  function open() {
    if (active) return;
    active = true; root.hidden = false; api.enter(); info = api.info?.() ?? null; free.init = true;
    const r = api.radius?.(); if (r) { camera.distance = camera.distance ? camera.distance / radius * r : r * 3.2; radius = r; }
    renderPanel(); apply();
    $('photo-shutter').focus({ preventScroll: true });
  }
  function close() {
    if (!active) return;
    active = false; root.hidden = true; root.classList.remove('panel-hidden'); held.clear(); hideSheet();
    api.canvas.style.filter = ''; api.setExposure(api.baseExposure()); api.exit();
  }
  /** Keys while photo mode is open: Esc leaves, Enter shoots, H hides the panel. True when handled. */
  function key(e) {
    if (e.key === 'Escape') { if (!$('photo-sheet').hidden) hideSheet(); else close(); return true; }
    if (mode === 'free' && FREE_KEYS.includes(e.code) && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) { held.add(e.code); api.changed(); return true; }
    if (e.repeat) return false;
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { shoot(); return true; }
    if (e.code === 'KeyH') { togglePanel(); return true; }
    return false;
  }
  return { open, close, place, key, shoot, get active() { return active; }, set: patch => { Object.assign(camera, patch.camera ?? {}); if (patch.look) look = normalizeLook(patch.look); if (patch.frame) frame = patch.frame; if (active) { renderPanel(); apply(); } } };
}
