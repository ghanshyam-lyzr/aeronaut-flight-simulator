// Replays: watch the last flight again. The flight holds still, the interface steps away, and the aircraft flies its
// recorded path (src/flight-recorder.js) under a cinematic camera of your choice (chase, flyby, tower or a free
// orbit; src/replay-cameras.js), along its own route drawn in the sky. A glass timeline scrubs, plays, pauses and
// changes speed; photo mode opens on any moment. The real flight is snapshotted on entry and put back on exit.
import * as THREE from 'three';
import './replay-mode.css';
import { REPLAY_CAMERAS, REPLAY_SPEEDS, chasePose, flybyAnchor, flybyPassed, towerSpot, towerFov, clockText } from './replay-cameras.js';
import { orbitOffset } from './photo-look.js';
import { measure, unitLabel } from './units.js';
import { AIRPORTS } from './airports.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PLAY = '<path d="M7 4.5v15l12-7.5Z"/>', PAUSE = '<path d="M8 5v14M16 5v14"/>';

/** Copy every vector, quaternion and plain value of a flight state, to put back later. */
function snapshot(state) {
  const out = {};
  for (const [k, v] of Object.entries(state)) out[k] = v && typeof v.clone === 'function' ? v.clone() : v && typeof v === 'object' ? v : v;
  return out;
}
function restore(state, saved) {
  for (const [k, v] of Object.entries(saved)) { if (state[k] && typeof state[k].copy === 'function' && v && typeof v.clone === 'function') state[k].copy(v); else state[k] = v; }
}

/**
 * Builds replays into `stage`. `api`: recorder, state() (the flight state), radius(), heightAt(x, z), scene, units(),
 * title() ({ aircraft, place }), enter() / exit() (pause the flight and hide its cards around it), changed(),
 * photo() (open photo mode). Returns { open(), close(), active, step(dt), place(camera, dt), key(event), available() }.
 */
/** Where the aircraft sits in an ambient replay: shifted right and up by these shares of the frame. */
export const AMBIENT_FRAME = Object.freeze({ x: .2, y: .25 });

export function createReplayMode(stage, api) {
  const root = document.createElement('div');
  root.className = 'replay-root'; root.hidden = true;
  root.innerHTML = `<div class="replay-drag" id="replay-drag" aria-hidden="true"></div>
    <header class="replay-head"><span class="replay-badge"><i></i>Replay</span><div><b id="replay-aircraft"></b><small id="replay-place"></small></div></header>
    <div class="replay-cams" role="radiogroup" aria-label="Replay camera">${REPLAY_CAMERAS.map(c => `<button role="radio" data-camera="${c.id}" aria-checked="false">${c.label}<kbd>${c.key}</kbd></button>`).join('')}</div>
    <p class="replay-readout" id="replay-readout"></p>
    <div class="replay-bar">
      <button class="replay-play" id="replay-play" aria-label="Play (Space)">${icon(PLAY)}</button>
      <span class="replay-time" id="replay-time">0:00</span>
      <input class="replay-scrub" id="replay-scrub" type="range" min="0" max="1" step="0.01" value="0" aria-label="Replay position">
      <span class="replay-time" id="replay-length">0:00</span>
      <div class="replay-speeds" role="radiogroup" aria-label="Speed">${REPLAY_SPEEDS.map(s => `<button role="radio" data-speed="${s}" aria-checked="${s === 1}">${s === .25 ? '¼' : s === .5 ? '½' : s}×</button>`).join('')}</div>
      <button class="replay-tool" id="replay-path" aria-pressed="true" title="Flight path">${icon('<path d="M3 17c4-8 7 2 10-6s5-5 8-6"/>')}Path</button>
      <button class="replay-tool" id="replay-photo" title="Photo mode (O)">${icon('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>')}Photo</button>
      <button class="replay-tool replay-exit" id="replay-exit">Back to flight <kbd>Esc</kbd></button>
    </div>`;
  stage.append(root);
  const $ = id => root.querySelector(`#${id}`);
  const sample = { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ahead = { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };
  let active = false, playing = true, speed = 1, time = 0, cameraId = 'chase', saved = null, path = null, uiClock = 0;
  // Ambient: the mission debrief's backdrop. No controls; the last stretch loops, cutting between cameras.
  let ambient = false, loopStart = 0, cut = 0;
  const AMBIENT_CUTS = ['flyby', 'chase', 'tower', 'orbit'], AMBIENT_SHOT = 7;
  let anchor = null, side = 1, orbit = { yaw: .6, pitch: .2, distance: 0 }, smooth = null, radius = 10;

  // ---- The recorded route, drawn in the sky ----------------------------------------------------------------------
  function buildPath() {
    removePath();
    const points = api.recorder.route(.5).map(p => new THREE.Vector3(p.x, p.y, p.z));
    if (points.length < 2) return;
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    path = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xc9f461, transparent: true, opacity: .75, depthWrite: false }));
    path.frustumCulled = false; path.visible = $('replay-path').getAttribute('aria-pressed') === 'true'; api.scene.add(path);
  }
  function removePath() { if (!path) return; path.removeFromParent(); path.geometry.dispose(); path.material.dispose(); path = null; }

  // ---- Playback -------------------------------------------------------------------------------------------------
  const rec = () => api.recorder;
  function apply() {
    const s = api.state(); rec().sample(time, sample);
    s.position.set(sample.position.x, sample.position.y, sample.position.z); s.quaternion.set(sample.quaternion.x, sample.quaternion.y, sample.quaternion.z, sample.quaternion.w);
    Object.assign(s, { gearDown: sample.gearDown, flaps: sample.flaps, throttle: sample.throttle, airspeed: sample.airspeed, speed: sample.airspeed,
      verticalSpeed: sample.verticalSpeed, heading: sample.heading, grounded: sample.grounded, crashed: false });
    api.changed();
  }
  function step(dt) {
    if (!active) return;
    if (playing) {
      time += dt * speed;
      if (time >= rec().end) { if (ambient) { time = loopStart; anchor = null; smooth = null; } else { time = rec().end; setPlaying(false); } }
    }
    apply();
    if (ambient) { if ((cut += dt) > AMBIENT_SHOT) { cut = 0; setCamera(AMBIENT_CUTS[(AMBIENT_CUTS.indexOf(cameraId) + 1) % AMBIENT_CUTS.length]); } return; }
    uiClock += dt; if (uiClock > .1 || !playing) { uiClock = 0; renderTime(); }
  }
  function setPlaying(on) {
    playing = on && rec().duration > 0;
    if (playing && time >= rec().end - .05) time = rec().start;
    $('replay-play').innerHTML = icon(playing ? PAUSE : PLAY); $('replay-play').setAttribute('aria-label', playing ? 'Pause (Space)' : 'Play (Space)');
  }
  function seek(t) { time = Math.min(rec().end, Math.max(rec().start, t)); anchor = null; smooth = null; apply(); renderTime(); }
  function renderTime() {
    const r = rec(), u = api.units();
    $('replay-time').textContent = clockText(time - r.start); $('replay-length').textContent = clockText(r.duration);
    const scrub = $('replay-scrub'); scrub.max = String(r.duration || 1); if (document.activeElement !== scrub) scrub.value = String(time - r.start);
    scrub.style.setProperty('--progress', `${r.duration ? (time - r.start) / r.duration * 100 : 0}%`);
    const vs = measure('climb', sample.verticalSpeed ?? 0, u);
    $('replay-readout').innerHTML = `<b>${measure('speed', sample.airspeed ?? 0, u).toLocaleString('en')}</b> ${unitLabel('speed', u)} <i></i> <b>${measure('altitude', sample.position.y, u).toLocaleString('en')}</b> ${unitLabel('altitude', u)} <i></i> ${vs > 0 ? '▲' : vs < 0 ? '▼' : ''} ${Math.abs(vs).toLocaleString('en')} ${unitLabel('climb', u)}${sample.gearDown ? ' <i></i> Gear down' : ''}`;
  }

  // ---- Cameras --------------------------------------------------------------------------------------------------
  function setCamera(id) {
    cameraId = id; anchor = null; smooth = null;
    root.querySelectorAll('[data-camera]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.camera === id)));
    root.classList.toggle('orbiting', id === 'orbit'); api.changed();
  }
  function place(cam, dt) {
    const s = api.state(), p = s.position, r = radius = api.radius() || radius, h = s.heading ?? 0;
    let pos, fov = 50;
    if (cameraId === 'chase') {
      const pose = chasePose(p, h, r); pos = pose.position; fov = pose.fov;
      // The chase lags a little behind the aircraft, so turns and climbs read.
      if (smooth) { const k = 1 - Math.exp(-Math.max(0, dt) * 3); smooth.x += (pos.x - smooth.x) * k; smooth.y += (pos.y - smooth.y) * k; smooth.z += (pos.z - smooth.z) * k; pos = smooth; } else smooth = { ...pos };
    } else if (cameraId === 'flyby') {
      if (!anchor || flybyPassed(anchor, p, h, r)) { rec().sample(time + 2.5, ahead); side = -side; anchor = flybyAnchor(ahead, r, side); }
      // A spotter's long lens that widens as the aircraft sweeps past.
      pos = anchor; fov = towerFov(Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z), r, .4);
    } else if (cameraId === 'tower') {
      const spot = towerSpot(AIRPORTS, p); pos = spot ?? chasePose(p, h, r).position;
      fov = towerFov(Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z), r);
    } else {
      if (!orbit.distance) orbit.distance = r * 3.4;
      if (ambient) orbit.yaw += Math.max(0, dt) * .16;
      const o = orbitOffset(h, orbit.yaw, orbit.pitch, orbit.distance); pos = { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
    }
    cam.position.set(pos.x, pos.y, pos.z);
    const floor = api.heightAt(cam.position.x, cam.position.z) + 1.5; if (cam.position.y < floor) cam.position.y = floor;
    cam.up.set(0, 1, 0); cam.lookAt(p.x, p.y, p.z); cam.fov = fov;
    // Ambient: the aircraft sits up and to the right of the frame, clear of the debrief's column.
    if (ambient) { const W = 1000, H = W / (cam.aspect || 1.6); cam.setViewOffset(W, H, -W * AMBIENT_FRAME.x, H * AMBIENT_FRAME.y, W, H); }
  }
  let drag = null;
  $('replay-drag').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; $('replay-drag').setPointerCapture?.(e.pointerId); if (cameraId !== 'orbit') setCamera('orbit'); });
  $('replay-drag').addEventListener('pointermove', e => {
    if (!drag) return;
    orbit.yaw -= (e.clientX - drag.x) * .006; orbit.pitch = Math.max(-1.1, Math.min(1.4, orbit.pitch + (e.clientY - drag.y) * .005)); drag = { x: e.clientX, y: e.clientY }; api.changed();
  });
  $('replay-drag').addEventListener('pointerup', () => { drag = null; }); $('replay-drag').addEventListener('pointercancel', () => { drag = null; });
  $('replay-drag').addEventListener('wheel', e => { e.preventDefault(); if (cameraId !== 'orbit') setCamera('orbit'); orbit.distance = Math.max(radius, Math.min(radius * 14, (orbit.distance || radius * 3.4) * Math.exp(e.deltaY * .0012))); api.changed(); }, { passive: false });

  // ---- Controls -------------------------------------------------------------------------------------------------
  root.querySelectorAll('[data-camera]').forEach(b => { b.onclick = () => setCamera(b.dataset.camera); });
  root.querySelectorAll('[data-speed]').forEach(b => { b.onclick = () => { speed = Number(b.dataset.speed); root.querySelectorAll('[data-speed]').forEach(x => x.setAttribute('aria-checked', String(x === b))); }; });
  $('replay-play').onclick = () => setPlaying(!playing);
  $('replay-scrub').addEventListener('input', e => { seek(rec().start + Number(e.target.value)); });
  $('replay-path').onclick = e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); if (path) path.visible = on; api.changed(); };
  $('replay-photo').onclick = () => { setPlaying(false); api.photo(); };
  $('replay-exit').onclick = () => close();

  /**
   * Opens the replay: from the start, or the last 20 s (`from: 'end'`). `ambient` plays the last `window` seconds on a
   * loop behind another screen: no controls, keys left alone, the cameras cutting every few seconds.
   */
  function open({ from = 'start', ambient: quiet = false, window: span = 45 } = {}) {
    if (active || rec().duration < 1) return false;
    if (quiet) {
      active = ambient = true; saved = snapshot(api.state()); api.enter(true);
      loopStart = time = Math.max(rec().start, rec().end - span); cut = 0; orbit.distance = 0; orbit.yaw = 0; buildPath(); setCamera('flyby'); setPlaying(true); apply();
      return true;
    }
    active = true; root.hidden = false; saved = snapshot(api.state()); api.enter();
    const t = api.title(); $('replay-aircraft').textContent = t.aircraft; $('replay-place').textContent = `${t.place} · ${clockText(rec().duration)} recorded`;
    time = from === 'end' ? Math.max(rec().start, rec().end - 20) : rec().start; orbit.distance = 0; buildPath(); setCamera(cameraId); setPlaying(true); apply(); renderTime();
    $('replay-play').focus({ preventScroll: true });
    return true;
  }
  function close() {
    if (!active) return;
    const was = ambient; active = ambient = false; root.hidden = true; removePath();
    if (was) api.camera?.()?.clearViewOffset();
    if (saved) restore(api.state(), saved); saved = null; api.exit(was);
  }
  /** Keys while replaying: Space plays and pauses, ← → seek 5 s, 1–4 cameras, O photo, Esc leaves. True when handled. */
  function key(e) {
    if (ambient) return false;
    if (e.key === 'Escape' || e.code === 'KeyL') { close(); return true; }
    if (e.repeat && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return false;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { setPlaying(!playing); return true; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { if (e.target === $('replay-scrub')) return false; seek(time + (e.code === 'ArrowLeft' ? -5 : 5)); return true; }
    const cam = REPLAY_CAMERAS.find(c => c.key === e.key); if (cam) { setCamera(cam.id); return true; }
    if (e.code === 'KeyO') { $('replay-photo').click(); return true; }
    return false;
  }
  return { open, close, step, place, key, available: () => rec().duration >= 1, get active() { return active; }, get ambient() { return ambient; }, get camera() { return cameraId; }, get time() { return time; }, setCamera, seek, setPlaying };
}
