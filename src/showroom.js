// The aircraft showroom: the whole fleet as studio photographs in a filterable grid, the chosen aircraft large on a
// turntable in a softly lit studio (drag to turn it, scroll to come closer), its specs as bars against the fleet,
// its liveries, and whether the career owns it (with a Buy button through career.js). A walkaround eases the camera
// to the nose, profile, tail or above; Compare stands a second aircraft beside it at true scale with paired spec bars.
// Two small WebGL renderers of its own: one for the turntable, one that photographs each aircraft once for the grid.
// It draws only while open. Data in src/showroom-data.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './showroom.css';
import { showroomEntries, showroomFilters, filterEntries, studioFraming, WALKAROUND, walkaroundPose, walkaroundCaption, modelDims, pairLayout, compareSpecs, buyState, RUN_UP, runUp } from './showroom-data.js';
import { AIRCRAFT_THEME_PRESETS, normalizeAircraftTheme } from './aircraft-themes.js';
import { flightTestCard } from './performance.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A still, gear-down, rotors-at-rest state for models that read one when they pose.
const POSE = () => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), velocity: new THREE.Vector3(), gearDown: true, flaps: 0, grounded: true,
  speed: 0, airspeed: 0, throttle: .3, spool: .3, time: 0, bank: 0, pitch: 0, heading: 0, rotorSpeed: .4, bodyRates: { pitch: 0, roll: 0, yaw: 0 }, verticalSpeed: 0 });

/** A studio: environment lighting, a key light, a soft floor and a contact shadow, for `renderer`. */
function studio(renderer) {
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environment = env; pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff4e6, 1.6); key.position.set(-6, 10, 7); scene.add(key, new THREE.HemisphereLight(0xdde8f0, 0x2a2f35, .5));
  const glow = document.createElement('canvas'); glow.width = glow.height = 256;
  const g = glow.getContext('2d'), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(.55, 'rgba(0,0,0,.18)'); grad.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const shadowTexture = new THREE.CanvasTexture(glow), shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .01; scene.add(shadow);
  // A polished floor that fades into the backdrop at its edge, so no horizon line shows.
  const fade = document.createElement('canvas'); fade.width = fade.height = 256;
  const f = fade.getContext('2d'), ramp = f.createRadialGradient(128, 128, 0, 128, 128, 128);
  ramp.addColorStop(0, '#fff'); ramp.addColorStop(.45, '#bbb'); ramp.addColorStop(1, '#000'); f.fillStyle = ramp; f.fillRect(0, 0, 256, 256);
  const fadeTexture = new THREE.CanvasTexture(fade);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: .32, metalness: .25, transparent: true, alphaMap: fadeTexture, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  return { scene, shadow, floor, dispose() { env.dispose(); shadowTexture.dispose(); fadeTexture.dispose(); shadow.geometry.dispose(); shadow.material.dispose(); floor.geometry.dispose(); floor.material.dispose(); } };
}

/** Build an aircraft for the studio: posed, painted, standing on the floor. Returns { model, radius }. */
function buildModel(api, id) {
  const model = api.create(id);
  try { model.paint?.apply(api.theme(id)); } catch { /* factory paint */ }
  try { model.update?.(0, .3, POSE()); } catch { /* some models pose without a state */ }
  const box = new THREE.Box3().setFromObject(model.group), sphere = box.getBoundingSphere(new THREE.Sphere());
  model.group.position.y = -box.min.y; model.group.position.x = -sphere.center.x; model.group.position.z = -sphere.center.z;
  return { model, radius: Math.max(2, sphere.radius), height: box.max.y - box.min.y, dims: modelDims(box, sphere.center.z) };
}
function disposeModel(model) {
  if (!model) return;
  model.group.removeFromParent();
  if (model.dispose) { model.dispose(); return; }
  model.group.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); });
}

/**
 * Builds the showroom into `root`. `api`: fleet, create(id) (createAircraft), theme(id) / saveTheme(id, theme),
 * career(), units(), current() (the selected aircraft's id), choose(id) (fly it), paint(id) (open the Paint Hangar
 * for it), buy(id) (career.js buyAircraft: { ok, reason }), notes(id) (pilotNotes), audio { enabled(), start(), stop() }, closed(). Returns { open(id), close(), isOpen(), select(id),
 * stop(id), compare(id), buy(id) }.
 */
export function createShowroom(root, api) {
  const el = document.createElement('section');
  el.className = 'showroom'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Aircraft showroom');
  el.innerHTML = `<canvas class="sr-stage" id="sr-stage"></canvas>
    <header class="sr-head"><button class="sr-back" id="sr-back">${icon('<path d="m15 5-7 7 7 7"/>')}<span>Hangar</span></button><div><p class="sr-kicker">Showroom</p><h1 id="sr-count">The fleet</h1></div></header>
    <div class="sr-detail" id="sr-detail" aria-live="polite">
      <p class="sr-family" id="sr-family"></p><h2 id="sr-name"></h2><p class="sr-type" id="sr-type"></p>
      <p class="sr-dims" id="sr-dims"></p>
      <p class="sr-choice" id="sr-choice"></p>
      <div class="sr-tabs" role="tablist" aria-label="About this aircraft"><button role="tab" data-tab="specs" aria-selected="true">Specs</button><button role="tab" data-tab="notes" aria-selected="false">Pilot's notes</button>
        <button class="sr-sound" id="sr-sound" aria-pressed="false" title="Hear the engine run up (E)">${icon('<path d="M11 5 6 9H3v6h3l5 4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>')}<span>Hear the engine</span></button></div>
      <div class="sr-runup" id="sr-runup" hidden><span id="sr-runup-phase">Start</span><i><b id="sr-runup-bar"></b></i><span id="sr-runup-power">0%</span></div>
      <dl class="sr-specs" id="sr-specs"></dl>
      <div class="sr-notes" id="sr-notes" role="tabpanel" hidden></div>
      <div class="sr-buy" id="sr-buy"></div>
      <h3>Livery</h3><div class="sr-liveries" id="sr-liveries" role="radiogroup" aria-label="Livery"></div>
      <div class="sr-actions"><button class="sr-compare" id="sr-compare" aria-pressed="false" title="Compare with another aircraft (V)">${icon('<path d="M8 3v18M16 3v18M3 8h5M16 16h5"/>')}Compare</button></div>
      <div class="sr-actions"><button class="sr-fly" id="sr-fly"><span><strong>Fly this aircraft</strong><small id="sr-fly-note"></small></span><kbd>Enter</kbd></button><button class="sr-paint" id="sr-paint">${icon('<path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8 9 15l.2-3Z"/><path d="M8 16c-2.5 0-4 1.5-4 4 2 0 4-.5 5-2"/>')}Paint Hangar</button></div>
    </div>
    <div class="sr-walk"><p class="sr-caption" id="sr-caption" aria-live="polite">Drag to turn · scroll to look closer</p>
      <div class="sr-stops" role="radiogroup" aria-label="Walkaround">${WALKAROUND.map((w, i) => `<button role="radio" data-stop="${w.id}" aria-checked="${i === 0}">${w.label}<kbd>${i + 1}</kbd></button>`).join('')}</div></div>
    <div class="sr-delivered" id="sr-delivered" hidden>${icon('<path d="M20 6 9 17l-5-5"/>')}<span></span></div>
    <aside class="sr-roster" aria-label="Fleet">
      <div class="sr-filters" id="sr-filters" role="radiogroup" aria-label="Filter the fleet"></div>
      <div class="sr-grid" id="sr-grid" role="listbox" aria-label="Aircraft"></div>
    </aside>`;
  root.append(el);
  const $ = id => el.querySelector(`#${id}`);
  let open = false, entries = [], filter = 'all', selected = null, frame = 0, spin = { yaw: .9, pitch: 0, zoom: 1, drag: null, idle: 0, focus: { x: 0, y: 0, z: 0 } }, last = 0;
  // A walkaround stop eases the camera to its pose; compare stands a second aircraft beside the first at true scale.
  let stop = 'overview', goal = null, compare = null, compareMode = false, tab = 'specs';
  // The engine preview: a run-up played through the game's own engine sounds (api.audio), with its phase and power.
  let sound = null;

  // ---- The turntable ---------------------------------------------------------------------------------------------
  let renderer = null, set = null, camera = null, current = null, other = null, frameRadius = 10;
  function ensureRenderer() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ canvas: $('sr-stage'), antialias: true, alpha: true }); } catch { return false; }
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    set = studio(renderer); camera = new THREE.PerspectiveCamera(30, 1, .1, 5000);
    return true;
  }
  function show(id) {
    if (!ensureRenderer()) return;
    if (current) { disposeModel(current.model); current = null; }
    if (other) { disposeModel(other.model); other = null; }
    current = buildModel(api, id); set.scene.add(current.model.group); frameRadius = current.radius;
    if (compare && compare !== id) {
      // Side by side, wingtip to wingtip, at true scale: the size difference is the point.
      other = buildModel(api, compare); set.scene.add(other.model.group);
      const pair = pairLayout(current.dims, other.dims, Math.max(3, Math.min(current.dims.span, other.dims.span) * .25));
      current.model.group.position.x += pair.ax; other.model.group.position.x += pair.bx; frameRadius = pair.radius;
    }
    const r = frameRadius; set.shadow.scale.set(r * 2.6, r * 2.6, 1); set.floor.scale.setScalar(r * 7);
    setStop(other ? 'overview' : stop, true); frameLoop();
  }
  /** Ease to a walkaround stop (instantly with `now` or reduced motion). */
  function setStop(id, now = false) {
    stop = other ? 'overview' : id;
    const dims = other ? { ...current.dims, height: Math.max(current.dims.height, other.dims.height) } : current.dims;
    // Side by side, seen from ahead and a little above, so the smaller aircraft is never behind the larger one.
    const pose = other ? { yaw: Math.PI + .22, pitch: .16, zoom: 1.2, focus: { x: 0, y: dims.height * .35, z: 0 } } : walkaroundPose(stop, dims);
    goal = pose; spin.idle = 0;
    if (now || reducedMotion()) { Object.assign(spin, { yaw: stop === 'overview' && !now ? spin.yaw : pose.yaw, pitch: pose.pitch, zoom: pose.zoom }); spin.focus = { ...pose.focus }; goal = stop === 'overview' && !other ? null : goal; }
    el.querySelectorAll('[data-stop]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.stop === stop)));
    const e = entries.find(x => x.id === selected);
    $('sr-caption').textContent = other ? `Side by side at true scale · ${e.name} and ${entries.find(x => x.id === compare).name}` : walkaroundCaption(stop, current.dims, e);
    frameLoop();
  }
  function frameLoop() {
    cancelAnimationFrame(frame);
    if (!open || !current) return;
    const now = performance.now() / 1000, dt = Math.min(.1, now - (last || now)); last = now;
    const c = $('sr-stage'), w = c.clientWidth, h = c.clientHeight;
    if (w && h) {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
      // The aircraft stands left of the detail panel on wide screens, above it on phones and portrait tablets; on
      // tablets it is sized to the room the panels leave.
      const card = $('sr-detail').getBoundingClientRect(), roster = el.querySelector('.sr-roster').getBoundingClientRect();
      const phone = w < 700, upright = !phone && w <= 1100 && h > w, tablet = !phone && w <= 1100;
      const share = upright ? .92 : tablet ? Math.min(.62, Math.max(.25, (roster.left - card.right) / w * 1.35)) : undefined;
      const f = studioFraming(frameRadius, w / h, share), d = f.distance * spin.zoom;
      if (goal) {
        // Ease toward the stop, the short way round.
        const k = 1 - Math.exp(-dt * 3.2), dy = Math.atan2(Math.sin(goal.yaw - spin.yaw), Math.cos(goal.yaw - spin.yaw));
        spin.yaw += dy * k; spin.pitch += (goal.pitch - spin.pitch) * k; spin.zoom += (goal.zoom - spin.zoom) * k;
        for (const a of ['x', 'y', 'z']) spin.focus[a] += (goal.focus[a] - spin.focus[a]) * k;
        if (Math.abs(dy) + Math.abs(goal.pitch - spin.pitch) + Math.abs(goal.zoom - spin.zoom) < .002) goal = null;
      } else if (stop === 'overview' && !other && !spin.drag && !reducedMotion() && (spin.idle += dt) > 1.2) spin.yaw += dt * .22;
      camera.fov = f.fov; camera.aspect = w / h;
      // Centre the aircraft in the space the panels leave: between the card (left) and the roster (right) on wide
      // screens, above the card on phones.
      const freeX = phone || upright ? w / 2 : (card.right + roster.left) / 2, freeY = phone ? card.top * .5 : upright ? (card.top - 20) * .5 : h * .46;
      camera.setViewOffset(w, h, w / 2 - freeX, h / 2 - freeY, w, h); camera.updateProjectionMatrix();
      const e = f.elevation + spin.pitch, o = spin.focus;
      camera.position.set(o.x + Math.sin(spin.yaw) * Math.cos(e) * d, o.y + Math.sin(e) * d, o.z + Math.cos(spin.yaw) * Math.cos(e) * d);
      camera.lookAt(o.x, o.y, o.z);
      renderer.render(set.scene, camera);
    }
    if (!reducedMotion() || spin.drag || goal) frame = requestAnimationFrame(frameLoop);
  }
  const stage = $('sr-stage');
  stage.addEventListener('pointerdown', e => { spin.drag = { x: e.clientX, y: e.clientY }; stage.setPointerCapture?.(e.pointerId); frameLoop(); });
  stage.addEventListener('pointermove', e => {
    if (!spin.drag) return;
    spin.yaw -= (e.clientX - spin.drag.x) * .008; spin.pitch = Math.max(-.15, Math.min(1.1, spin.pitch + (e.clientY - spin.drag.y) * .005));
    spin.drag = { x: e.clientX, y: e.clientY }; spin.idle = 0; goal = null;
  });
  const endDrag = () => { spin.drag = null; spin.idle = 0; };
  stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('wheel', e => { e.preventDefault(); spin.zoom = Math.max(.45, Math.min(1.6, spin.zoom * Math.exp(e.deltaY * .001))); spin.idle = 0; frameLoop(); }, { passive: false });

  // ---- Photographs for the grid -------------------------------------------------------------------------------------
  const photos = new Map();
  let photoRenderer = null, photoSet = null, photoQueue = [], photoTimer = 0;
  function photograph(id) {
    if (!photoRenderer) {
      try { photoRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return null; }
      photoRenderer.setSize(320, 200, false); photoRenderer.setPixelRatio(1); photoRenderer.outputColorSpace = THREE.SRGBColorSpace;
      photoRenderer.toneMapping = THREE.ACESFilmicToneMapping; photoRenderer.toneMappingExposure = 1.1; photoSet = studio(photoRenderer); photoSet.floor.visible = false;
    }
    const built = buildModel(api, id), r = built.radius, cam = new THREE.PerspectiveCamera(28, 1.6, .1, 5000), d = r / Math.sin(14 * Math.PI / 180) * .58, yaw = .75, e = .2;
    photoSet.scene.add(built.model.group); photoSet.shadow.scale.set(r * 2.6, r * 2.6, 1);
    cam.position.set(Math.sin(yaw) * Math.cos(e) * d, built.height * .45 + Math.sin(e) * d, Math.cos(yaw) * Math.cos(e) * d); cam.lookAt(0, built.height * .45, 0);
    photoRenderer.render(photoSet.scene, cam);
    const url = photoRenderer.domElement.toDataURL('image/webp', .85);
    disposeModel(built.model);
    return url;
  }
  function queuePhotos(ids) {
    photoQueue = ids.filter(id => !photos.has(id)); clearTimeout(photoTimer);
    const next = () => {
      if (!open || !photoQueue.length) return;
      const id = photoQueue.shift(), url = photograph(id);
      if (url) { photos.set(id, url); const img = el.querySelector(`[data-aircraft="${id}"] img`); if (img) { img.src = url; img.closest('button').classList.add('photographed'); } }
      photoTimer = setTimeout(next, 30);
    };
    photoTimer = setTimeout(next, 200);
  }

  // ---- Roster and detail -----------------------------------------------------------------------------------------
  function renderFilters() {
    $('sr-filters').innerHTML = showroomFilters(api.fleet).map(f => `<button role="radio" data-filter="${f.id}" aria-checked="${f.id === filter}">${esc(f.label)}${f.count === null ? '' : ` <small>${f.count}</small>`}</button>`).join('');
    $('sr-filters').querySelectorAll('button').forEach(b => { b.onclick = () => { filter = b.dataset.filter; renderFilters(); renderGrid(); }; });
  }
  function renderGrid() {
    const list = filterEntries(entries, api.fleet, filter);
    $('sr-grid').innerHTML = list.map(e => `<button role="option" data-aircraft="${e.id}" aria-selected="${e.id === selected}" class="${photos.has(e.id) ? 'photographed' : ''}">
      <img alt="" src="${photos.get(e.id) ?? 'data:image/gif;base64,R0lGODlhAQABAAAAACw='}"><span class="sr-card-text"><strong>${esc(e.name)}</strong><small>${esc(e.type)}</small></span>
      <span class="sr-tag ${e.owned ? 'owned' : ''}">${e.owned ? 'In hangar' : esc(e.priceText)}</span></button>`).join('') || '<p class="sr-empty">No aircraft here yet: missions earn the money to buy them.</p>';
    $('sr-grid').querySelectorAll('[data-aircraft]').forEach(b => { b.onclick = () => select(b.dataset.aircraft); });
    queuePhotos(list.map(e => e.id));
  }
  function select(id) {
    // While comparing, picks from the fleet set the second aircraft.
    if (compareMode && selected && id !== selected) { compare = id; el.querySelectorAll('[data-aircraft]').forEach(b => b.classList.toggle('compared', b.dataset.aircraft === id)); show(selected); renderCard(); return; }
    const e = entries.find(x => x.id === id) ?? entries[0]; selected = e.id;
    el.querySelectorAll('[data-aircraft]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.aircraft === e.id)));
    $('sr-family').innerHTML = `${esc(e.familyName)} <span class="sr-tag ${e.owned ? 'owned' : ''}">${e.owned ? 'In your hangar' : e.price === 0 ? 'Starter' : `${esc(e.priceText)} to buy`}</span>`;
    $('sr-name').textContent = e.name; $('sr-type').textContent = `${e.type} · ${e.registration}`; $('sr-choice').textContent = e.choice;
    show(e.id);
    renderCard();
    $('sr-count').textContent = e.name;
    el.querySelector(`[data-aircraft="${e.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  /** The card's specs (or the side-by-side comparison), dimensions, buying and notes for the selected aircraft. */
  function renderCard() {
    const e = entries.find(x => x.id === selected), b = compare && compareMode ? entries.find(x => x.id === compare) : null, d = current?.dims;
    $('sr-dims').textContent = d ? `Length ${d.length.toFixed(1)} m · ${e.rotorcraft ? 'Width' : 'Span'} ${d.span.toFixed(1)} m · Height ${d.height.toFixed(1)} m` : '';
    el.classList.toggle('comparing', compareMode);
    if (b) {
      $('sr-specs').innerHTML = `<div class="sr-vs"><span class="a">${esc(e.name)}</span><span class="b">${esc(b.name)}</span></div>` + compareSpecs(e, b).map(s => `<div class="sr-pair"><dt>${esc(s.label)}</dt>
        <dd class="a ${s.better === 'a' ? 'best' : ''}">${esc(s.a)}</dd><i class="a" style="--f:${(s.fa * 100).toFixed(1)}%"></i><dd class="b ${s.better === 'b' ? 'best' : ''}">${esc(s.b)}</dd><i class="b" style="--f:${(s.fb * 100).toFixed(1)}%"></i></div>`).join('')
        + (other ? `<p class="sr-scale">${esc(e.name)} ${current.dims.span.toFixed(0)} m and ${esc(b.name)} ${other.dims.span.toFixed(0)} m across, side by side.</p>` : '');
    } else if (compareMode) {
      $('sr-specs').innerHTML = `<p class="sr-pick">${icon('<path d="M8 3v18M16 3v18M3 8h5M16 16h5"/>')}Pick an aircraft from the fleet to stand beside the ${esc(e.name)}.</p>`;
    } else if (tab === 'notes') {
      $('sr-specs').innerHTML = '';
    } else {
      $('sr-specs').innerHTML = e.specs.map(s => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.text)}</dd><i class="${s.higher ? '' : 'lower'}" style="--f:${(s.fraction * 100).toFixed(1)}%"></i></div>`).join('')
        + flightTestMarkup(api.fleet?.[e.id]);
      drawFlightTest(api.fleet?.[e.id]);
    }
    renderNotes(e, !b && !compareMode && tab === 'notes');
    const buy = buyState(e, api.career().balance ?? 0);
    $('sr-buy').innerHTML = buy.owned ? '' : `<button class="sr-buy-btn" id="sr-buy-btn" ${buy.can ? '' : 'disabled'}>${icon('<path d="M3 7h18l-2 12H5Z"/><path d="M8 7a4 4 0 0 1 8 0"/>')}${esc(buy.label)}</button><span>${esc(buy.note)}</span>`;
    $('sr-buy-btn')?.addEventListener('click', () => purchase(e.id));
    $('sr-compare').setAttribute('aria-pressed', String(compareMode)); $('sr-compare').lastChild.textContent = compareMode ? 'Done comparing' : 'Compare';
    $('sr-fly-note').textContent = e.owned || e.price === 0 ? 'Free flight, and missions pay in it' : 'Free flight · missions pay once it is in your hangar';
    renderLiveries();
  }
  // Flight model 2.0 (src/performance.js): for an aircraft flown from forces, its flight-test card — the airframe, the
  // figures the forces give and the thrust-against-drag chart they come from.
  const KT = 0.514444, FT = 0.3048;
  function flightTestMarkup(type) {
    const c = type && flightTestCard(type);
    if (!c) return '';
    const cell = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
    if (c.glider) return `<section class="sr-ft" aria-label="Flight test">
      <p class="sr-ft-head"><span class="sr-ft-badge">Forces</span>Glide polar · flies like a ${esc(c.analogue)}</p>
      <canvas class="sr-ft-chart" id="sr-ft-chart" width="640" height="220" aria-label="Drag against airspeed"></canvas>
      <div class="sr-ft-grid">${cell('Weight', `${c.mass.toLocaleString('en')} kg`)}${cell('Wing loading', `${Math.round(c.wingLoading)} kg/m²`)}${cell('Best L/D', c.ldMax.toFixed(1))}${cell('Best glide', `${Math.round(c.bestGlide / KT)} kt`)}
        ${cell('Min sink', `${c.minSink.toFixed(2)} m/s`)}${cell('at', `${Math.round(c.minSinkSpeed / KT)} kt`)}${cell('From 1,000 m', `${Math.round(c.glideRatio)} km`)}${cell('Stall', `${Math.round(c.stall / KT)} kt`)}</div>
    </section>`;
    return `<section class="sr-ft" aria-label="Flight test">
      <p class="sr-ft-head"><span class="sr-ft-badge">Forces</span>Flight test · flies like a ${esc(c.analogue)}</p>
      <canvas class="sr-ft-chart" id="sr-ft-chart" width="640" height="220" aria-label="Thrust available and drag against airspeed"></canvas>
      <div class="sr-ft-grid">${cell('Weight', `${c.mass.toLocaleString('en')} kg`)}${cell('Wing loading', `${Math.round(c.wingLoading)} kg/m²`)}${cell('Engine', c.engine)}${cell('Best L/D', c.ldMax.toFixed(1))}
        ${cell('Vx · steepest', `${Math.round(c.vx / KT)} kt`)}${cell('Vy · fastest', `${Math.round(c.vy / KT)} kt`)}${cell('Climb', `${Math.round(c.climb).toLocaleString('en')} ft/min`)}${cell('Ceiling', `${(Math.round(c.ceiling / FT / 100) * 100).toLocaleString('en')} ft`)}</div>
    </section>`;
  }
  function drawFlightTest(type) {
    const canvas = $('sr-ft-chart'), c = type && flightTestCard(type);
    if (!canvas || !c) return;
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, pad = { l: 18, r: 14, t: 16, b: 34 };
    const vMax = c.curve.at(-1).v, fMax = c.glider ? Math.max(...c.curve.map(p => p.drag)) * 0.6
      : Math.max(...c.curve.map(p => Math.min(p.drag, p.thrust * 2.2)), ...c.curve.map(p => p.thrust)) * 1.05;
    const x = v => pad.l + (v - c.curve[0].v) / (vMax - c.curve[0].v) * (W - pad.l - pad.r), y = f => H - pad.b - f / fMax * (H - pad.t - pad.b);
    g.clearRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(0, pad.t - 6, W, H - pad.b - pad.t + 6); g.clip();
    g.font = '600 28px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle';
    // The excess thrust between the curves is the climb: shade it.
    g.beginPath(); c.curve.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x(p.v), y(p.thrust)));
    [...c.curve].reverse().forEach(p => g.lineTo(x(p.v), y(Math.min(p.drag, p.thrust))));
    g.closePath(); g.fillStyle = 'hsla(77, 88%, 67%, .16)'; g.fill();
    const line = (key, color) => { g.beginPath(); c.curve.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x(p.v), y(p[key]))); g.strokeStyle = color; g.lineWidth = 3.5; g.stroke(); };
    line('drag', 'hsl(20, 95%, 62%)'); if (!c.glider) line('thrust', 'hsl(77, 88%, 67%)');
    g.restore();
    g.font = '600 28px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle';
    const mark = (v, label, dash = true) => { if (dash) { g.strokeStyle = 'hsla(60, 9%, 96%, .55)'; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(x(v), pad.t); g.lineTo(x(v), H - pad.b); g.stroke(); g.setLineDash([]); }
      g.fillStyle = 'hsl(60, 9%, 96%)'; g.textAlign = 'center'; g.fillText(label, Math.max(60, Math.min(W - 60, x(v))), H - pad.b + 22); };
    if (c.glider) {
      mark(c.minSinkSpeed, ''); mark(c.bestGlide, `Min sink ${Math.round(c.minSinkSpeed / KT)} · best glide ${Math.round(c.bestGlide / KT)} kt`);
      g.textAlign = 'right'; g.fillStyle = 'hsl(20, 95%, 62%)'; g.fillText('Drag', W - pad.r, pad.t + 12);
      return;
    }
    const vx = Math.round(c.vx / KT), vy = Math.round(c.vy / KT);
    // Vx and Vy close together (a trainer's are 2 kt apart) share one label.
    if (Math.abs(x(c.vy) - x(c.vx)) < 90) { mark(c.vx, '', true); mark(c.vy, `Vx ${vx} · Vy ${vy}`, true); } else { mark(c.vx, `Vx ${vx}`); mark(c.vy, `Vy ${vy}`); }
    if (c.top < vMax) mark(c.top, `Top ${Math.round(c.top / KT)} kt`);
    g.textAlign = 'right'; g.fillStyle = 'hsl(77, 88%, 67%)'; g.fillText('Thrust', W - pad.r - 80, pad.t + 12);
    g.fillStyle = 'hsl(20, 95%, 62%)'; g.fillText('Drag', W - pad.r, pad.t + 12);
  }
  // Pilot's notes: how to fly it, approach speed and gear, the fields it suits, and the missions built for it.
  const KIND_LETTER = { cargo: 'C', tour: 'T', race: 'R', landing: 'L', rescue: 'H', aerobatic: 'A', lesson: 'S' };
  function renderNotes(e, show) {
    const box = $('sr-notes'); box.hidden = !show; $('sr-specs').hidden = show;
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === (show ? 'notes' : 'specs'))));
    if (!show) return;
    const n = api.notes?.(e.id); if (!n) { box.innerHTML = ''; return; }
    const shown = n.fields.slice(0, 6), more = n.fields.length + n.tight.length - shown.length;
    box.innerHTML = `<p class="sr-notes-text">${esc(n.flying)}</p>
      <dl class="sr-notes-facts">${n.approach ? `<div><dt>Approach</dt><dd>${esc(n.approach)}</dd></div>` : `<div><dt>Approach</dt><dd>Vertical</dd></div>`}<div><dt>Undercarriage</dt><dd>${esc(n.gear)}</dd></div><div><dt>Airfields</dt><dd>${n.fieldCount}<small> of ${n.airportCount}</small></dd></div></dl>
      <h4>Lands well at</h4><p class="sr-chiplist">${shown.map(f => `<span>${esc(f)}</span>`).join('')}${more > 0 ? `<span class="more">+${more} more</span>` : ''}${!n.fieldCount ? '<span class="more">Water and open country only</span>' : ''}</p>
      <h4>Built for</h4>${n.missions.length ? `<ul class="sr-built">${n.missions.slice(0, 4).map(m => `<li><b class="k-${m.kind}">${KIND_LETTER[m.kind] ?? (m.kind?.[0]?.toUpperCase() ?? '•')}</b>${esc(m.name)}</li>`).join('')}${n.missions.length > 4 ? `<li class="more">and ${n.missions.length - 4} more missions</li>` : ''}</ul>` : '<p class="sr-empty-note">Free flight: no mission is built around it yet.</p>'}`;
  }
  function setTab(t) { tab = t; renderCard(); }
  // ---- Engine run-up --------------------------------------------------------------------------------------------
  async function hear() {
    if (sound) { stopSound(); return; }
    if (!api.audio) return;
    const wasOn = api.audio.enabled(); if (!wasOn) await api.audio.start();
    sound = { id: selected, start: performance.now(), wasOn };
    $('sr-sound').setAttribute('aria-pressed', 'true'); $('sr-sound').querySelector('span').textContent = 'Stop'; $('sr-runup').hidden = false;
    tickSound();
  }
  function tickSound() {
    if (!sound) return;
    const t = (performance.now() - sound.start) / 1000, r = runUp(t);
    if (!r || sound.id !== selected) { stopSound(); return; }
    $('sr-runup-phase').textContent = r.phase; $('sr-runup-power').textContent = `${Math.round(r.spool * 100)}%`;
    $('sr-runup-bar').style.width = `${(r.spool * 100).toFixed(1)}%`;
    sound.frame = requestAnimationFrame(tickSound);
  }
  function stopSound() {
    if (!sound) return;
    cancelAnimationFrame(sound.frame); const wasOn = sound.wasOn; sound = null;
    if (!wasOn) setTimeout(() => api.audio?.stop(), 250);
    $('sr-sound').setAttribute('aria-pressed', 'false'); $('sr-sound').querySelector('span').textContent = 'Hear the engine'; $('sr-runup').hidden = true;
  }
  /** The engine state the game's audio should play while the run-up is on, or null. */
  function soundState() {
    if (!sound) return null;
    const r = runUp((performance.now() - sound.start) / 1000); if (!r) return null;
    return { aircraft: sound.id, throttle: r.throttle, spool: r.spool, rotorSpeed: r.rotorSpeed, speed: 0, airspeed: 0, grounded: true, crashed: r.fade < .05, stalled: false, afterburner: false, gearDown: true };
  }
  function purchase(id) {
    const r = api.buy?.(id); if (!r) return;
    if (!r.ok) { const note = $('sr-buy').querySelector('span'); if (note) note.textContent = r.reason; return r; }
    entries = showroomEntries(api.fleet, api.career(), api.units()); const e = entries.find(x => x.id === id);
    renderFilters(); renderGrid(); renderCard();
    $('sr-family').innerHTML = `${esc(e.familyName)} <span class="sr-tag owned">In your hangar</span>`;
    const banner = $('sr-delivered'); banner.querySelector('span').textContent = `${e.name} delivered to your hangar`;
    banner.hidden = false; void banner.offsetWidth; banner.classList.add('show');
    clearTimeout(purchase.timer); purchase.timer = setTimeout(() => { banner.classList.remove('show'); purchase.timer = setTimeout(() => { banner.hidden = true; }, 350); }, 3000);
    return r;
  }
  function toggleCompare() {
    compareMode = !compareMode; if (!compareMode) compare = null;
    el.querySelectorAll('[data-aircraft]').forEach(b => b.classList.remove('compared'));
    show(selected); renderCard();
  }
  function renderLiveries() {
    const theme = normalizeAircraftTheme(api.theme(selected)), all = [...AIRCRAFT_THEME_PRESETS, ...(theme.preset === 'custom' ? [{ id: 'custom', label: 'Custom', colors: theme.colors }] : [])];
    $('sr-liveries').innerHTML = all.map(p => `<button role="radio" data-livery="${p.id}" aria-checked="${p.id === theme.preset}" title="${esc(p.label)}"><i style="${p.colors ? `--a:${p.colors.body};--b:${p.colors.accent};--c:${p.colors.stripe}` : ''}" class="${p.colors ? '' : 'factory'}"></i><span>${esc(p.label)}</span></button>`).join('');
    $('sr-liveries').querySelectorAll('button').forEach(b => { b.onclick = () => {
      const theme = b.dataset.livery === 'custom' ? normalizeAircraftTheme(api.theme(selected)) : normalizeAircraftTheme(b.dataset.livery);
      api.saveTheme(selected, theme); photos.delete(selected); renderLiveries(); show(selected);
      const img = el.querySelector(`[data-aircraft="${selected}"] img`); if (img) { const url = photograph(selected); if (url) { photos.set(selected, url); img.src = url; } }
    }; });
  }

  $('sr-back').onclick = () => close();
  $('sr-compare').onclick = toggleCompare;
  el.querySelectorAll('[data-tab]').forEach(t => { t.onclick = () => setTab(t.dataset.tab); });
  $('sr-sound').onclick = hear;
  el.querySelectorAll('[data-stop]').forEach(b => { b.onclick = () => setStop(b.dataset.stop); });
  $('sr-fly').onclick = () => { const id = selected; close(false); api.choose(id); };
  $('sr-paint').onclick = () => { const id = selected; close(false); api.paint(id); };
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); if (compareMode) toggleCompare(); else close(); return; }
    const n = Number(e.key); if (n >= 1 && n <= WALKAROUND.length && !e.target.closest('input')) { e.preventDefault(); setStop(WALKAROUND[n - 1].id); return; }
    if ((e.key === 'v' || e.key === 'V') && !e.repeat) { e.preventDefault(); toggleCompare(); return; }
    if ((e.key === 'e' || e.key === 'E') && !e.repeat) { e.preventDefault(); hear(); return; }
    if ((e.key === 'n' || e.key === 'N') && !e.repeat) { e.preventDefault(); setTab(tab === 'notes' ? 'specs' : 'notes'); return; }
    if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); $('sr-fly').click(); return; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest('.sr-grid, .sr-stage, .showroom')) {
      const list = filterEntries(entries, api.fleet, filter), i = list.findIndex(x => x.id === selected), step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      if (!list.length) return; e.preventDefault(); select(list[(i + step + list.length) % list.length].id); el.querySelector(`[data-aircraft="${selected}"]`)?.focus({ preventScroll: true });
    }
  });

  function close(notify = true) {
    if (!open) return;
    open = false; el.hidden = true; cancelAnimationFrame(frame); clearTimeout(photoTimer);
    if (current) { disposeModel(current.model); current = null; }
    if (other) { disposeModel(other.model); other = null; }
    compareMode = false; compare = null; stop = 'overview'; stopSound();
    if (notify) api.closed?.();
  }
  return {
    open(id) {
      if (open) return;
      open = true; el.hidden = false; entries = showroomEntries(api.fleet, api.career(), api.units()); last = 0;
      renderFilters(); renderGrid(); select(id ?? api.current());
      el.querySelector(`[data-aircraft="${selected}"]`)?.focus({ preventScroll: true });
    },
    close, isOpen: () => open, select: id => { if (open) select(id); },
    stop: id => { if (open) setStop(id); }, tab: t => { if (open) setTab(t); }, hear: () => hear(), sound: soundState, compare: id => { if (!open) return; if (!compareMode) toggleCompare(); if (id) select(id); }, buy: id => purchase(id ?? selected),
    photographed: () => photos.size,
  };
}
