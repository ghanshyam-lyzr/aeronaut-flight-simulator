// The world map selector: a full-screen painted relief of the whole world, opened from the main menu, to choose
// where to fly. Airports are pins (sized by class, tinted by how they suit the selected aircraft), regions zoom the
// map to their country, and the card on the right previews the chosen field: a close-up chart with its runways,
// its numbers and notes, its runway ends, and the conditions (time of day and weather) to fly in. Reliefs are painted
// in a worker (src/world-map-worker.js); everything else is drawn here on a 2D canvas and DOM pins.
import { WORLD } from './regions.js';
import { mapPlaces } from './navigation.js';
import { measure, unitLabel } from './units.js';
import { WORLD_BOUNDS, project, unproject, fitBounds, clampView, zoomAbout, blendView, maxMpp, mapAirports, mapRegions,
  regionBounds, previewBounds, airportDiagram } from './world-map.js';
import { airportById } from './airports.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: '<path d="m15 5-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  'cloud-sun': '<path d="M12 3v1.5M5.6 5.6l1 1M3 12h1.5M18.4 5.6l-1 1"/><path d="M8.5 11a3.5 3.5 0 0 1 6.6-1.6"/><path d="M8 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.6A2.8 2.8 0 0 0 8 20Z"/>',
  cloud: '<path d="M7 19h10a4 4 0 0 0 .4-8A6 6 0 0 0 5.8 12.4 3.4 3.4 0 0 0 7 19Z"/>', plane: '<path d="M10.5 21 12 17l1.5 4M12 3c.8 0 1.3 1 1.3 2.2V10l7.7 4.5v2L13.3 14v3.2M12 3c-.8 0-1.3 1-1.3 2.2V10L3 14.5v2l7.7-2.5v3.2"/>',
};
const FIT_LABEL = { recommended: 'Good fit', suitable: 'Tight fit', unsuitable: 'Cannot land' };
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Builds the screen into `root` and returns { open, close, isOpen, key }. `api`: selected() → { id, runway },
 * aircraft() → { id, name }, units(), weathers() → [{ id, label, time, icon }], weather() → id, setWeather(id),
 * choose(id, runway) (make it the departure and go back to the menu), fly(id, runway) (take off from it now),
 * closed() (the screen has closed).
 */
export function createWorldMap(root, api) {
  const section = document.createElement('section');
  section.className = 'world-map'; section.id = 'world-map'; section.hidden = true;
  section.setAttribute('aria-label', 'World map'); section.setAttribute('role', 'dialog'); section.setAttribute('aria-modal', 'true');
  section.innerHTML = `<canvas class="wm-canvas" id="wm-canvas" aria-hidden="true"></canvas>
  <div class="wm-pins" id="wm-pins"></div>
  <div class="wm-vignette" aria-hidden="true"></div>
  <header class="wm-head">
    <button class="wm-back" id="wm-back" aria-label="Back to the hangar">${icon(ICONS.back)}<span>Hangar</span></button>
    <div><p class="wm-kicker">World map</p><h1>Choose where to fly</h1></div>
  </header>
  <nav class="wm-regions" id="wm-regions" aria-label="Regions"></nav>
  <div class="wm-tools">
    <button id="wm-zoom-in" aria-label="Zoom in">${icon(ICONS.plus)}</button><button id="wm-zoom-out" aria-label="Zoom out">${icon(ICONS.minus)}</button>
    <div class="wm-scale" id="wm-scale"><i></i><span></span></div>
  </div>
  <ul class="wm-legend" aria-label="Legend"><li><i class="wm-dot recommended"></i>Good fit</li><li><i class="wm-dot suitable"></i>Tight fit</li><li><i class="wm-dot unsuitable"></i>Too small</li></ul>
  <aside class="wm-card" id="wm-card" aria-live="polite">
    <div class="wm-preview"><canvas id="wm-preview" aria-hidden="true"></canvas><span class="wm-preview-note" id="wm-preview-note"></span></div>
    <div class="wm-card-body">
      <p class="wm-card-kicker" id="wm-card-kicker"></p>
      <h2 id="wm-card-name"></h2>
      <p class="wm-card-ident" id="wm-card-ident"></p>
      <dl class="wm-facts" id="wm-facts"></dl>
      <p class="wm-summary" id="wm-summary"></p>
      <p class="wm-caution" id="wm-caution"></p>
      <p class="wm-fit" id="wm-fit"></p>
      <div class="wm-row"><h3>Departure runway</h3><div class="wm-chips" id="wm-runways" role="radiogroup" aria-label="Departure runway"></div></div>
      <h3>Conditions</h3><div class="wm-conditions" id="wm-conditions" role="radiogroup" aria-label="Time of day and weather"></div>
    </div>
    <div class="wm-actions">
      <button class="wm-fly" id="wm-fly"><span><strong>Fly from here</strong><small id="wm-fly-detail"></small></span><kbd>Enter</kbd></button>
      <button class="wm-choose" id="wm-choose">Set as departure</button>
    </div>
  </aside>`;
  root.append(section);
  const $ = id => section.querySelector(`#${id}`), canvas = $('wm-canvas'), ctx = canvas.getContext('2d'), pinsLayer = $('wm-pins');
  const preview = $('wm-preview'), pctx = preview.getContext('2d');
  const regions = mapRegions(), places = mapPlaces().filter(p => p.kind !== 'station');
  let airports = [], pins = new Map(), selected = null, runway = null, open = false;
  let view = null, width = 0, height = 0, dpr = 1, animation = null, frame = 0, settle = 0;

  // ---- Reliefs from the worker ----------------------------------------------------------------------------------
  let worker = null, requestId = 0;
  const waiting = new Map(), images = { world: null, detail: null, preview: new Map() };
  function relief(bounds, cols, rows, options) {
    worker ??= new Worker(new URL('./world-map-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage ??= ({ data: { id, data } }) => { const w = waiting.get(id); waiting.delete(id); w?.(data); };
    return new Promise(resolve => {
      const id = ++requestId; waiting.set(id, data => {
        const c = document.createElement('canvas'); c.width = cols; c.height = rows;
        c.getContext('2d').putImageData(new ImageData(data, cols, rows), 0, 0); resolve({ canvas: c, bounds });
      });
      worker.postMessage({ id, bounds, cols, rows, options });
    });
  }
  function loadWorld() {
    if (images.world || images.worldLoading) return;
    images.worldLoading = relief(WORLD_BOUNDS, 1024, 1024, {}).then(img => { images.world = img; draw(); });
  }
  // A sharper relief of what is on screen once the map has stopped moving close in.
  function requestDetail() {
    if (!view || view.mpp > WORLD.size / 1024 * .8) return;
    const [x0, z0] = unproject(view, width, height, -width * .1, -height * .1), [x1, z1] = unproject(view, width, height, width * 1.1, height * 1.1);
    const bounds = [x0, z0, x1, z1], scale = Math.min(1, 900 / Math.max(width, height) / 1.2), key = bounds.map(Math.round).join();
    if (images.detailKey === key) return; images.detailKey = key;
    relief(bounds, Math.round(width * 1.2 * scale), Math.round(height * 1.2 * scale), { exaggeration: 1.3, contour: view.mpp < 40 ? 50 : 0 })
      .then(img => { if (images.detailKey === key) { images.detail = img; draw(); } });
  }

  // ---- Layout and view ------------------------------------------------------------------------------------------
  const phone = () => width <= 640;
  // Pins and names under the region rail or the card are hidden rather than shown through them.
  let covers = [], pinBoxes = [];
  // The card reaches to the right edge and the rail to the left one, so nothing peeks out beside them.
  const measureCovers = () => {
    if (phone()) {
      // The title and region chips across the top, the sheet across the bottom.
      const c = section.querySelector('.wm-card').getBoundingClientRect(), r = $('wm-regions').getBoundingClientRect();
      covers = [{ left: -Infinity, right: Infinity, top: -Infinity, bottom: r.bottom }, { left: -Infinity, right: Infinity, top: c.top, bottom: Infinity }]; return;
    }
    const c = section.querySelector('.wm-card').getBoundingClientRect(), r = $('wm-regions').getBoundingClientRect();
    covers = [{ left: c.left, right: Infinity, top: c.top, bottom: c.bottom }, { left: -Infinity, right: r.right, top: r.top, bottom: r.bottom },
      ...[section.querySelector('.wm-legend'), section.querySelector('.wm-tools')].map(e => e.getBoundingClientRect()).filter(b => b.width)];
  };
  const covered = (x, y, w = 0, h = 0) => covers.some(r => x + w / 2 > r.left - 6 && x - w / 2 < r.right + 6 && y + h / 2 > r.top - 6 && y - h / 2 < r.bottom + 6);
  const inset = () => phone() ? { top: 120, bottom: Math.round(height * .46) } : { left: width > 1100 ? 250 : 210, right: width > 1100 ? 430 : 380 };
  function fit() {
    const w = section.clientWidth, h = section.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
    if (w === width && h === height && ratio === dpr) return;
    width = w; height = h; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (view) view = clampView(view, width, height, inset());
  }
  function setView(next, animate = true) {
    next = clampView(next, width, height, inset());
    if (!animate || !view || reducedMotion()) { animation = null; view = next; draw(); return; }
    animation = { from: view, to: next, start: performance.now(), duration: 1100 }; tick();
  }
  function tick() {
    cancelAnimationFrame(frame);
    if (!animation || !open) return;
    const t = Math.min(1, (performance.now() - animation.start) / animation.duration);
    view = blendView(animation.from, animation.to, t); draw();
    if (t < 1) frame = requestAnimationFrame(tick); else { animation = null; scheduleDetail(); }
  }
  function scheduleDetail() { clearTimeout(settle); settle = setTimeout(requestDetail, 250); }
  const regionOf = a => regions.find(r => r.id === a.region);
  function focusAirport(a, animate = true) {
    const r = regionOf(a), b = r ? regionBounds(r) : [a.x - 12000, a.z - 9000, a.x + 12000, a.z + 9000];
    setView(fitBounds(b, width, height, inset(), 30), animate);
  }

  // ---- Drawing --------------------------------------------------------------------------------------------------
  function drawImage(img) {
    const [x0, z0, x1, z1] = img.bounds, [px0, py0] = project(view, width, height, x0, z0), [px1, py1] = project(view, width, height, x1, z1);
    ctx.drawImage(img.canvas, px0, py0, px1 - px0, py1 - py0);
  }
  function draw() {
    if (!open || !view) return;
    fit(); measureCovers();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#101417'; ctx.fillRect(0, 0, width, height);
    if (images.world) drawImage(images.world);
    else { ctx.fillStyle = '#1b2227'; const [a, b] = project(view, width, height, WORLD.minX, WORLD.minZ), [c, d] = project(view, width, height, WORLD.maxX, WORLD.maxZ); ctx.fillRect(a, b, c - a, d - b); }
    if (images.detail) drawImage(images.detail);
    // A faint 10 km grid, as on a chart, and the edge of the world.
    const step = view.mpp > 60 ? 20000 : view.mpp > 20 ? 10000 : 5000;
    ctx.strokeStyle = 'hsl(60 9% 96% / .07)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = Math.ceil(WORLD.minX / step) * step; x <= WORLD.maxX; x += step) { const [px] = project(view, width, height, x, 0); ctx.moveTo(Math.round(px) + .5, 0); ctx.lineTo(Math.round(px) + .5, height); }
    for (let z = Math.ceil(WORLD.minZ / step) * step; z <= WORLD.maxZ; z += step) { const [, py] = project(view, width, height, 0, z); ctx.moveTo(0, Math.round(py) + .5); ctx.lineTo(width, Math.round(py) + .5); }
    ctx.stroke();
    const [ex0, ez0] = project(view, width, height, WORLD.minX, WORLD.minZ), [ex1, ez1] = project(view, width, height, WORLD.maxX, WORLD.maxZ);
    ctx.strokeStyle = 'hsl(60 9% 96% / .35)'; ctx.strokeRect(ex0 + .5, ez0 + .5, ex1 - ex0 - 1, ez1 - ez0 - 1);
    if (view.mpp < 45) for (const a of airports) drawDiagram(ctx, airportById(a.id), (x, z) => project(view, width, height, x, z), view.mpp, a.id === selected?.id);
    placePins();
    drawLabels();
    drawScale();
  }
  function drawLabels() {
    // Airport pins and their names keep their space.
    const span = view.mpp * width, taken = [...pinBoxes];
    const free = box => !taken.some(t => box.x < t.x + t.w && box.x + box.w > t.x && box.y < t.y + t.h && box.y + box.h > t.y);
    const list = places.filter(p => span >= p.minSpan && span <= p.maxSpan && (p.kind === 'region' ? span > 26000 : span < 90000)).sort((a, b) => a.priority - b.priority);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of list) {
      const [x, y] = project(view, width, height, p.x, p.z);
      if (x < -50 || y < -20 || x > width + 50 || y > height + 20) continue;
      const region = p.kind === 'region', water = ['lake', 'sea', 'river', 'fjord'].includes(p.kind), peak = ['peak', 'cone', 'butte'].includes(p.kind);
      const text = region ? p.name.toUpperCase().split('').join(' ') : (peak ? `▲ ${p.name}` : p.name);
      ctx.font = region ? `600 ${phone() ? 11 : 13}px 'DM Sans', sans-serif` : water ? `italic 500 12px 'DM Sans', sans-serif` : `500 11px 'DM Sans', sans-serif`;
      const w = ctx.measureText(text).width + 8, h = region ? 18 : 15, box = { x: x - w / 2, y: y - h / 2, w, h };
      if (!free(box) || covered(x, y, w, h)) continue; taken.push(box);
      ctx.lineWidth = region ? 4 : 3; ctx.strokeStyle = region ? 'hsl(210 20% 8% / .55)' : 'hsl(210 20% 8% / .5)';
      ctx.fillStyle = region ? 'hsl(60 20% 97%)' : water ? 'hsl(195 70% 88%)' : 'hsl(60 12% 92%)';
      ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
    }
  }
  function drawScale() {
    const target = 110 * view.mpp, pow = 10 ** Math.floor(Math.log10(target)), nice = [5, 2, 1].map(n => n * pow).find(n => n <= target);
    const scale = $('wm-scale'); scale.querySelector('i').style.width = `${Math.round(nice / view.mpp)}px`;
    scale.querySelector('span').textContent = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
  }

  // ---- Pins -----------------------------------------------------------------------------------------------------
  function buildPins() {
    airports = mapAirports(api.aircraft().id); pinsLayer.innerHTML = ''; pins.clear();
    for (const a of airports) {
      const b = document.createElement('button');
      b.className = `wm-pin ${a.pin} ${a.fit}`; b.dataset.airport = a.id; b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', `${a.name}, ${a.regionName}, ${FIT_LABEL[a.fit].toLowerCase()} for the ${api.aircraft().name}`);
      b.innerHTML = `<i class="wm-pin-mark"><b style="transform:rotate(${(a.heading * 180 / Math.PI).toFixed(1)}deg)"></b></i><span class="wm-pin-label"><strong>${esc(a.name)}</strong><small>${a.ident}</small></span>`;
      b.onclick = () => select(a.id, undefined, true);
      pinsLayer.append(b); pins.set(a.id, b);
    }
  }
  // Names go right of their pins, or left when that side is taken; the selected field first, then the big airports.
  // A name with no room on either side waits for a closer zoom (hover still shows it).
  const rank = a => a.id === selected?.id ? 0 : a.pin === 'major' ? 1 : a.pin === 'field' ? 2 : 3;
  function placePins() {
    const zoomed = view.mpp < 70, boxes = [], overlaps = b => boxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    const located = airports.map(a => { const [x, y] = project(view, width, height, a.x, a.z); return { a, x, y }; });
    for (const { x, y } of located) boxes.push({ x: x - 12, y: y - 12, w: 24, h: 24 });
    for (const { a, x, y } of located.sort((p, q) => rank(p.a) - rank(q.a))) {
      const b = pins.get(a.id), on = a.id === selected?.id;
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
      b.hidden = x < -40 || y < -40 || x > width + 40 || y > height + 40 || (!on && covered(x, y, 24, 24));
      let named = !b.hidden && (on || zoomed || a.pin === 'major'), left = false;
      if (named) {
        const w = a.name.length * (on ? 7.4 : 7) + 54, right = { x: x + 18, y: y - 13, w, h: 26 }, other = { x: x - 18 - w, y: y - 13, w, h: 26 };
        const fits = box => !overlaps(box) && !covered(box.x + box.w / 2, box.y + box.h / 2, box.w, box.h) && box.x > 0 && box.x + box.w < width;
        if (fits(right)) boxes.push(right); else if (fits(other)) { boxes.push(other); left = true; } else if (on) boxes.push(right); else named = false;
      }
      b.classList.toggle('named', named); b.classList.toggle('left', left);
    }
    // Canvas place names keep clear of pin names: draw them after (see drawLabels' own boxes).
    pinBoxes = boxes;
  }

  // ---- Card -----------------------------------------------------------------------------------------------------
  function select(id, rw, zoom = false) {
    const a = airports.find(f => f.id === id) ?? airports[0];
    const changed = a !== selected; selected = a;
    runway = rw && [a.runway, a.reciprocal].includes(rw) ? rw : changed ? (api.selected().id === a.id ? api.selected().runway : a.runway) : runway;
    renderCard(); draw();
    if (zoom && changed && view.mpp > 60) focusAirport(a);
    else if (zoom && changed) {
      const [x, y] = project(view, width, height, a.x, a.z), ins = inset();
      const visible = x > (ins.left ?? 0) + 30 && x < width - (ins.right ?? 0) - 30 && y > (ins.top ?? 0) + 30 && y < height - (ins.bottom ?? 0) - 30;
      if (!visible) focusAirport(a);
    }
    if (changed) drawPreview();
  }
  function renderCard() {
    const a = selected, u = api.units(), elev = `${measure('altitude', a.elevation, u).toLocaleString('en')} ${unitLabel('altitude', u)}`;
    $('wm-card-kicker').textContent = `${a.kind} · ${a.regionName}`;
    $('wm-card-name').textContent = a.name;
    $('wm-card-ident').textContent = `${a.ident} · runway ${a.runway}/${a.reciprocal}${a.parallel ? ' and a parallel runway' : ''}`;
    $('wm-facts').innerHTML = [['Runway', `${a.runwayLength.toLocaleString('en')}<small>m</small>`], ['Width', `${a.runwayWidth}<small>m</small>`],
      ['Surface', a.surface === 'grass' ? 'Grass' : 'Asphalt'], ['Elevation', elev.replace(/ (\S+)$/, '<small>$1</small>')], ['Lights', a.lit ? 'Lit' : 'Day only']]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('wm-summary').textContent = a.summary;
    $('wm-caution').textContent = a.caution; $('wm-caution').hidden = !a.caution;
    const fit = $('wm-fit'); fit.className = `wm-fit ${a.fit}`;
    fit.innerHTML = `${icon(ICONS.plane)}<span><strong>${FIT_LABEL[a.fit]} for the ${esc(api.aircraft().name)}</strong>${esc(a.fitReason)}</span>`;
    $('wm-runways').innerHTML = [a.runway, a.reciprocal].map(r => `<button role="radio" data-runway="${r}" aria-checked="${r === runway}" aria-label="Runway ${r}">${r}</button>`).join('');
    $('wm-runways').querySelectorAll('button').forEach(b => { b.onclick = () => { runway = b.dataset.runway; renderCard(); drawPreview(); }; });
    $('wm-runways').previousElementSibling.hidden = phone();
    const weather = api.weather();
    $('wm-conditions').innerHTML = api.weathers().map(w => `<button role="radio" data-weather="${w.id}" aria-checked="${w.id === weather}" class="${w.id}">${icon(ICONS[w.icon] ?? ICONS.sun)}<span><strong>${esc(w.label)}</strong><small>${esc(w.time)}</small></span></button>`).join('');
    $('wm-conditions').querySelectorAll('button').forEach(b => { b.onclick = () => { api.setWeather(b.dataset.weather); renderCard(); drawPreview(); }; });
    $('wm-fly-detail').textContent = `${a.ident} · runway ${runway}`;
    $('wm-choose').textContent = api.selected().id === a.id && api.selected().runway === runway ? 'Back to the hangar' : 'Set as departure';
  }
  // The preview: a close-up chart around the field (painted in the worker), its runways and apron, the departure
  // runway's end marked, tinted by the chosen conditions.
  async function drawPreview() {
    const a = selected, w = preview.clientWidth || 380, h = preview.clientHeight || 214, r = Math.min(devicePixelRatio || 1, 2);
    preview.width = Math.round(w * r); preview.height = Math.round(h * r);
    // The field sits in the top of the preview, clear of the fade the card's title sits on.
    const clear = phone() ? .8 : .66, b = previewBounds(airportById(a.id), w / (h * clear)), bounds = [b[0], b[1], b[2], b[1] + (b[3] - b[1]) / clear], key = `${a.id}|${w}x${h}`;
    let img = images.preview.get(key);
    $('wm-preview-note').textContent = img ? '' : 'Charting…';
    if (!img) {
      pctx.fillStyle = '#1b2227'; pctx.fillRect(0, 0, preview.width, preview.height);
      img = await relief(bounds, Math.round(w * 1.25), Math.round(h * 1.25), { exaggeration: 1.6, contour: 20 });
      images.preview.set(key, img);
      if (selected !== a) return;
    }
    $('wm-preview-note').textContent = '';
    const pview = { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2, mpp: (bounds[2] - bounds[0]) / w };
    pctx.setTransform(r, 0, 0, r, 0, 0); pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(img.canvas, 0, 0, w, h);
    const tint = { golden: 'hsl(30 90% 55% / .16)', overcast: 'hsl(210 12% 60% / .22)' }[api.weather()];
    if (tint) { pctx.fillStyle = tint; pctx.fillRect(0, 0, w, h); }
    drawDiagram(pctx, airportById(a.id), (x, z) => project(pview, w, h, x, z), pview.mpp, true, runway);
  }

  // ---- Interaction ----------------------------------------------------------------------------------------------
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, view, moved: false }; canvas.setPointerCapture?.(e.pointerId); animation = null; });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    view = clampView({ x: drag.view.x - dx * view.mpp, z: drag.view.z - dy * view.mpp, mpp: view.mpp }, width, height, inset()); draw();
  });
  const endDrag = () => { if (drag?.moved) scheduleDetail(); drag = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); animation = null;
    const r = canvas.getBoundingClientRect();
    view = zoomAbout(view, width, height, e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .0015), inset()); draw(); scheduleDetail();
  }, { passive: false });
  canvas.addEventListener('dblclick', e => { const r = canvas.getBoundingClientRect(); setView(zoomAbout(view, width, height, e.clientX - r.left, e.clientY - r.top, 2.2, inset())); });
  const zoomCentre = f => { const ins = inset(); setView(zoomAbout(view, width, height, (width + (ins.left ?? 0) - (ins.right ?? 0)) / 2, (height + (ins.top ?? 0) - (ins.bottom ?? 0)) / 2, f, ins)); };
  $('wm-zoom-in').onclick = () => zoomCentre(2);
  $('wm-zoom-out').onclick = () => zoomCentre(.5);
  $('wm-back').onclick = () => close();
  $('wm-fly').onclick = () => { const a = selected, rw = runway; close(false); api.fly(a.id, rw); };
  $('wm-choose').onclick = () => { const a = selected, rw = runway; close(false); api.choose(a.id, rw); };
  function renderRegions() {
    $('wm-regions').innerHTML = `<p>Regions</p><button data-region="world">${icon(ICONS.world)}<span><strong>Whole world</strong><small>${airports.length} airports</small></span></button>` +
      regions.map(r => `<button data-region="${r.id}"><i class="wm-swatch"></i><span><strong>${esc(r.name)}</strong><small>${r.airports.length} airport${r.airports.length === 1 ? '' : 's'} · ${esc(r.kind)}</small></span></button>`).join('');
    $('wm-regions').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        $('wm-regions').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        if (b.dataset.region === 'world') { setView(fitBounds(WORLD_BOUNDS, width, height, inset(), 10)); return; }
        const r = regions.find(x => x.id === b.dataset.region);
        setView(fitBounds(regionBounds(r), width, height, inset(), 30));
        if (selected.region !== r.id) select(r.airports[0]);
      };
    });
  }
  // Arrow keys step through the airports from west to east; Enter flies.
  const order = () => [...airports].sort((a, b) => a.x - b.x);
  section.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.target.closest('.wm-card') && e.key !== 'Enter') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault(); const list = order(), i = list.indexOf(selected);
      select(list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length].id, undefined, true); pins.get(selected.id).focus({ preventScroll: true });
    } else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); $('wm-fly').click(); }
    else if (e.key === '+' || e.key === '=') zoomCentre(2);
    else if (e.key === '-') zoomCentre(.5);
  });
  window.addEventListener('resize', () => { if (open) { fit(); draw(); drawPreview(); } });

  function close(notify = true) {
    if (!open) return;
    open = false; section.hidden = true; cancelAnimationFrame(frame); clearTimeout(settle);
    if (notify) api.closed?.();
  }

  return {
    /** Opens on the whole world, then flies in to the selected field's region. */
    open() {
      open = true; section.hidden = false; buildPins(); renderRegions(); width = 0; fit(); loadWorld();
      const current = api.selected();
      view = fitBounds(WORLD_BOUNDS, width, height, inset(), 10);
      select(current.id, current.runway);
      draw(); focusAirport(selected);
      pins.get(selected.id)?.focus({ preventScroll: true });
    },
    close,
    isOpen: () => open,
    /** Select an airport (and runway) on the open map, for captures and tests. */
    select: (id, rw) => { if (open) select(id, rw, true); },
    view: () => view && { ...view },
  };
}

/** Runways, apron and the departure end of a field, drawn with `to(x, z)` → [px, py] at `mpp` metres per pixel. */
function drawDiagram(ctx, airport, to, mpp, strong, departure) {
  if (!airport) return;
  const d = airportDiagram(airport), poly = (points, grow = 0) => {
    // Thin runways are drawn at least `grow` px wide so they read at any zoom.
    ctx.beginPath();
    if (grow) {
      const p = points.map(([x, z]) => to(x, z)), cx = (p[0][0] + p[2][0]) / 2, cy = (p[0][1] + p[2][1]) / 2;
      const ax = (p[1][0] - p[0][0]) / 2, ay = (p[1][1] - p[0][1]) / 2, len = Math.hypot(ax, ay) || 1;
      const bw = Math.max(Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]) / 2, grow / 2), nx = -ay / len * bw, ny = ax / len * bw;
      ctx.moveTo(cx - ax - nx, cy - ay - ny); ctx.lineTo(cx + ax - nx, cy + ay - ny); ctx.lineTo(cx + ax + nx, cy + ay + ny); ctx.lineTo(cx - ax + nx, cy - ay + ny);
    } else points.forEach(([x, z], i) => { const [px, py] = to(x, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.closePath();
  };
  ctx.save();
  poly(d.apron); ctx.fillStyle = 'hsl(40 10% 72% / .55)'; ctx.fill();
  for (const r of d.runways) {
    poly(r.polygon, 3.2); ctx.fillStyle = d.surface === 'grass' ? 'hsl(95 40% 34%)' : 'hsl(210 8% 16%)'; ctx.fill();
    ctx.lineWidth = strong ? 1.6 : 1; ctx.strokeStyle = strong ? 'hsl(77 88% 67%)' : 'hsl(60 9% 96% / .8)'; ctx.stroke();
  }
  if (strong && (departure || mpp < 30)) {
    ctx.font = `600 12px 'Barlow Condensed', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const l of d.runways[0].labels) {
      const [x, y] = to(l.x + l.ux * 15 * mpp, l.z + l.uz * 15 * mpp), dep = l.text === departure;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fillStyle = dep ? 'hsl(77 88% 67%)' : 'hsl(210 10% 8% / .82)'; ctx.fill();
      ctx.fillStyle = dep ? 'hsl(77 65% 12%)' : 'hsl(60 9% 96%)'; ctx.fillText(l.text, x, y + .5);
    }
  }
  ctx.restore();
}
