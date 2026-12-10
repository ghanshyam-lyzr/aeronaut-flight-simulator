// The world map selector: a full-screen painted relief of the whole world, opened from the main menu, to choose
// where to fly. Airports are pins (sized by class, tinted by how they suit the selected aircraft), regions zoom the
// map to their country, and the card on the right previews the chosen field: a close-up chart with its runways,
// its numbers and notes, its runway ends, and the conditions (time of day and weather) to fly in. A click anywhere
// else drops an air start there (height and heading to choose); the Missions layer draws every catalog mission's
// route with a badge that opens its card; clouds over the map follow the chosen weather; search finds fields, regions
// and places. Reliefs are painted in a worker (src/world-map-worker.js); everything else is drawn here on a 2D canvas
// and DOM pins.
import { WORLD } from './regions.js';
import { mapPlaces } from './navigation.js';
import { measure, unitLabel } from './units.js';
import { WORLD_BOUNDS, project, unproject, fitBounds, clampView, zoomAbout, blendView, mapAirports, mapRegions,
  regionBounds, previewBounds, airportDiagram, AIR_START_HEIGHTS, headingToward, airStartHeight, nearestPlace, compassWord, headingText,
  missionRoutes, searchMap, MAP_WEATHER, CLOUD_TILE, cloudField, fanOut, kindStyle } from './world-map.js';
import { airportById } from './airports.js';
import { regionAt, inWorld } from './regions.js';
import { MISSIONS, MISSION_KINDS, DIFFICULTY, missionLength } from './mission-catalog.js';
import { createDiorama } from './world-map-diorama.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: '<path d="m15 5-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  'cloud-sun': '<path d="M12 3v1.5M5.6 5.6l1 1M3 12h1.5M18.4 5.6l-1 1"/><path d="M8.5 11a3.5 3.5 0 0 1 6.6-1.6"/><path d="M8 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.6A2.8 2.8 0 0 0 8 20Z"/>',
  cloud: '<path d="M7 19h10a4 4 0 0 0 .4-8A6 6 0 0 0 5.8 12.4 3.4 3.4 0 0 0 7 19Z"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  turnLeft: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', turnRight: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>', plane: '<path d="M10.5 21 12 17l1.5 4M12 3c.8 0 1.3 1 1.3 2.2V10l7.7 4.5v2L13.3 14v3.2M12 3c-.8 0-1.3 1-1.3 2.2V10L3 14.5v2l7.7-2.5v3.2"/>',
};
const FIT_LABEL = { recommended: 'Good fit', suitable: 'Tight fit', unsuitable: 'Cannot land' };
const routes = missionRoutes(MISSIONS), routeById = new Map(routes.map(r => [r.id, r]));
// Cloud textures per weather: white cloud tops and their dark shadows, built once.
const cloudCache = new Map();
function clouds(weather, cover) {
  if (!cloudCache.has(weather)) {
    const size = 512, alpha = cloudField(cover, size, weather === 'overcast' ? 11 : 7), make = rgb => {
      const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), img = g.createImageData(size, size);
      for (let k = 0; k < alpha.length; k++) { img.data.set(rgb, k * 4); img.data[k * 4 + 3] = alpha[k]; }
      g.putImageData(img, 0, 0); return c;
    };
    cloudCache.set(weather, { light: make(weather === 'golden' ? [255, 236, 214] : weather === 'overcast' ? [226, 230, 236] : [252, 253, 255]), shadow: make([8, 14, 22]) });
  }
  return cloudCache.get(weather);
}
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Builds the screen into `root` and returns { open, close, isOpen, key }. `api`: selected() → { id, runway },
 * aircraft() → { id, name }, units(), weathers() → [{ id, label, time, icon }], weather() → id, setWeather(id),
 * choose(id, runway) (make it the departure and go back to the menu), fly(id, runway) (take off from it now),
 * heightAt(x, z) (the ground), airStart(x, y, z, heading) (start in the air there now), mission(id) (open its briefing),
 * missionBest(id) → { stars } or null, aircraftName(fleetId), closed() (the screen has closed).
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
  <div class="wm-search" role="search">
    ${icon(ICONS.search)}<input id="wm-search" type="search" placeholder="Search airports, regions and places" aria-label="Search the map" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="wm-results">
    <ul id="wm-results" role="listbox" hidden></ul>
  </div>
  <div class="wm-layers" role="group" aria-label="Map layers">
    <button id="wm-layer-missions" aria-pressed="false">${icon(ICONS.flag)}Missions <small>${MISSIONS.length}</small></button>
    <button id="wm-layer-clouds" aria-pressed="true">${icon(ICONS.cloud)}Clouds</button>
  </div>
  <div class="wm-missions" id="wm-missions"></div>
  <div class="wm-drop" id="wm-drop" hidden><i>${icon(ICONS.plane)}</i></div>
  <p class="wm-hint" id="wm-hint">Click anywhere on the map to start in the air there</p>
  <div class="wm-tools">
    <button id="wm-zoom-in" aria-label="Zoom in">${icon(ICONS.plus)}</button><button id="wm-zoom-out" aria-label="Zoom out">${icon(ICONS.minus)}</button>
    <div class="wm-scale" id="wm-scale"><i></i><span></span></div>
  </div>
  <ul class="wm-legend" aria-label="Legend"><li><i class="wm-dot recommended"></i>Good fit</li><li><i class="wm-dot suitable"></i>Tight fit</li><li><i class="wm-dot unsuitable"></i>Too small</li></ul>
  <aside class="wm-card" id="wm-card" aria-live="polite">
    <div class="wm-preview" id="wm-preview-box"><canvas id="wm-preview" aria-hidden="true"></canvas><canvas class="wm-diorama" id="wm-diorama" aria-hidden="true"></canvas><span class="wm-preview-note" id="wm-preview-note"></span>
      <div class="wm-view" role="group" aria-label="Preview"><button data-view="3d" aria-pressed="true">3D</button><button data-view="chart" aria-pressed="false">Chart</button></div></div>
    <div class="wm-card-body">
      <p class="wm-card-kicker" id="wm-card-kicker"></p>
      <h2 id="wm-card-name"></h2>
      <p class="wm-card-ident" id="wm-card-ident"></p>
      <div id="wm-details"></div>
      <h3>Conditions</h3><div class="wm-conditions" id="wm-conditions" role="radiogroup" aria-label="Time of day and weather"></div>
    </div>
    <div class="wm-actions">
      <button class="wm-fly" id="wm-fly"><span><strong>Fly from here</strong><small id="wm-fly-detail"></small></span><kbd>Enter</kbd></button>
      <button class="wm-choose" id="wm-choose"></button>
    </div>
  </aside>`;
  root.append(section);
  const $ = id => section.querySelector(`#${id}`), canvas = $('wm-canvas'), ctx = canvas.getContext('2d'), pinsLayer = $('wm-pins');
  const preview = $('wm-preview'), pctx = preview.getContext('2d');
  // The 3D preview, made on first use; without WebGL the card keeps the chart.
  let diorama = null, view3d = true;
  const previewView = () => {
    if (view3d && !diorama) { diorama = createDiorama($('wm-diorama'), { reducedMotion }); if (!diorama) { view3d = false; section.querySelector('.wm-view').hidden = true; } }
    $('wm-preview-box').dataset.view = view3d ? '3d' : 'chart';
    return view3d ? '3d' : 'chart';
  };
  section.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => {
    view3d = b.dataset.view === '3d'; section.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (!view3d) diorama?.hide(); drawPreview();
  }; });
  const regions = mapRegions(), places = mapPlaces().filter(p => p.kind !== 'station');
  let airports = [], pins = new Map(), selected = null, runway = null, open = false;
  // What the card shows: 'airport' (the selected field), 'air' (an air start at `drop`) or 'mission' (`mission`).
  let mode = 'airport', drop = null, mission = null, layers = { missions: false, clouds: true };
  const missionBadges = new Map();
  let view = null, width = 0, height = 0, dpr = 1, animation = null, frame = 0, settle = 0;

  // ---- Reliefs from the worker ----------------------------------------------------------------------------------
  let worker = null, requestId = 0;
  const waiting = new Map(), images = { world: null, detail: null, preview: new Map() };
  function relief(bounds, cols, rows, options) {
    worker ??= new Worker(new URL('./world-map-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage ??= ({ data: { id, data } }) => { const w = waiting.get(id); waiting.delete(id); w?.(data); };
    return new Promise(resolve => {
      const id = ++requestId; waiting.set(id, data => {
        if (options?.heights) { resolve({ data, bounds }); return; }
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
  // Phones and portrait tablets lay the card out as a bottom sheet under the map.
  const sheet = () => phone() || (width <= 1100 && height > width);
  // Pins and names under the region rail or the card are hidden rather than shown through them.
  let covers = [], pinBoxes = [];
  // The card reaches to the right edge and the rail to the left one, so nothing peeks out beside them.
  const measureCovers = () => {
    if (sheet()) {
      // The title, region chips and layers across the top, the sheet across the bottom (and the legend and hint
      // above it on tablets).
      const c = section.querySelector('.wm-card').getBoundingClientRect(), r = $('wm-regions').getBoundingClientRect();
      covers = [{ left: -Infinity, right: Infinity, top: -Infinity, bottom: Math.max(r.bottom, section.querySelector('.wm-layers').getBoundingClientRect().bottom) }, { left: -Infinity, right: Infinity, top: c.top, bottom: Infinity },
        ...(phone() ? [] : ['.wm-legend', '.wm-hint', '.wm-tools'].map(q => section.querySelector(q).getBoundingClientRect()).filter(b => b.width))]; return;
    }
    const c = section.querySelector('.wm-card').getBoundingClientRect(), r = $('wm-regions').getBoundingClientRect();
    covers = [{ left: c.left, right: Infinity, top: c.top, bottom: c.bottom }, { left: -Infinity, right: r.right, top: r.top, bottom: r.bottom },
      ...['.wm-legend', '.wm-tools', '.wm-search', '.wm-layers'].map(q => section.querySelector(q).getBoundingClientRect()).filter(b => b.width)];
  };
  const covered = (x, y, w = 0, h = 0) => covers.some(r => x + w / 2 > r.left - 6 && x - w / 2 < r.right + 6 && y + h / 2 > r.top - 6 && y - h / 2 < r.bottom + 6);
  const inset = () => phone() ? { top: 150, bottom: Math.round(height * .46) } : sheet() ? { top: 180, bottom: Math.round(Math.min(560, Math.max(420, height * .46))) + 60 } : { left: width > 1100 ? 250 : 210, right: width > 1100 ? 430 : 380 };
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
    drawWeather();
    if (view.mpp < 45) for (const a of airports) drawDiagram(ctx, airportById(a.id), (x, z) => project(view, width, height, x, z), view.mpp, a.id === selected?.id && mode === 'airport');
    if (layers.missions || mode === 'mission') drawRoutes();
    if (mode === 'air' && drop) drawDrop();
    placePins();
    placeBadges();
    drawLabels();
    drawScale();
  }
  // The chosen weather over the land: a colour grade (warm at golden hour, grey under cloud) and world-anchored
  // clouds with their shadows, thick for Cloud cover and a few fair-weather cumulus otherwise.
  function drawWeather() {
    const w = MAP_WEATHER[api.weather()] ?? MAP_WEATHER.clear, [x0, y0] = project(view, width, height, WORLD.minX, WORLD.minZ), [x1, y1] = project(view, width, height, WORLD.maxX, WORLD.maxZ);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    if (w.grade) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = w.grade.color; ctx.globalAlpha = w.grade.alpha; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (layers.clouds) {
      const { light, shadow } = clouds(api.weather(), w.cover), tile = CLOUD_TILE / view.mpp / 512, [ox, oy] = project(view, width, height, 0, 0);
      // Close in, the map is below the cloud: it thins so the ground stays readable.
      const thin = Math.min(1, Math.max(.35, (view.mpp - 6) / 40));
      const draw = (img, dx, dy, alpha) => { const pattern = ctx.createPattern(img, 'repeat'); pattern.setTransform(new DOMMatrix().translate(ox + dx, oy + dy).scale(tile)); ctx.globalAlpha = alpha; ctx.fillStyle = pattern; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); };
      const lift = Math.min(18, 900 / view.mpp);
      draw(shadow, lift * .7, lift, (api.weather() === 'overcast' ? .2 : .3) * thin);
      draw(light, 0, 0, (api.weather() === 'overcast' ? .6 : .85) * thin);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  // Mission routes: a dashed line per mission in its kind's colour; the mission on the card solid, with its stops.
  function drawRoutes() {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const r of routes) {
      const on = mode === 'mission' && mission?.id === r.id;
      if (!layers.missions && !on) continue;
      ctx.beginPath(); r.points.forEach(([x, z], i) => { const [px, py] = project(view, width, height, x, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.setLineDash(on ? [] : [5, 5]); ctx.lineWidth = on ? 3.2 : 1.6; ctx.strokeStyle = 'hsl(210 20% 6% / .55)'; ctx.lineWidth += 2; ctx.stroke();
      ctx.lineWidth -= 2; ctx.strokeStyle = kindStyle(r.kind)[0]; ctx.globalAlpha = on ? 1 : .75; ctx.stroke(); ctx.globalAlpha = 1;
      if (on) for (const [x, z] of r.points.slice(1)) { const [px, py] = project(view, width, height, x, z); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fillStyle = kindStyle(r.kind)[0]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'hsl(210 20% 6%)'; ctx.stroke(); }
    }
    ctx.restore();
  }
  // The air start: a ring at the point and a dashed track ahead along the chosen heading.
  function drawDrop() {
    const [px, py] = project(view, width, height, drop.x, drop.z), reach = Math.max(70, Math.min(160, 6000 / view.mpp));
    const ex = px + Math.sin(drop.heading) * reach, ey = py - Math.cos(drop.heading) * reach;
    ctx.save(); ctx.lineCap = 'round';
    ctx.setLineDash([7, 6]); ctx.lineWidth = 4; ctx.strokeStyle = 'hsl(210 20% 6% / .5)'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'hsl(77 88% 67%)'; ctx.stroke(); ctx.setLineDash([]);
    const a = drop.heading, head = 9; ctx.beginPath(); ctx.moveTo(ex + Math.sin(a) * 4, ey - Math.cos(a) * 4);
    ctx.lineTo(ex + Math.sin(a + 2.5) * head, ey - Math.cos(a + 2.5) * head); ctx.lineTo(ex + Math.sin(a - 2.5) * head, ey - Math.cos(a - 2.5) * head); ctx.closePath(); ctx.fillStyle = 'hsl(77 88% 67%)'; ctx.fill();
    ctx.restore();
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
    if (mode === 'air' && drop) { const [x, y] = project(view, width, height, drop.x, drop.z); boxes.push({ x: x - 24, y: y - 24, w: 48, h: 48 }); }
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

  // Mission badges: one per catalog mission, where its route first leaves its start.
  function buildBadges() {
    $('wm-missions').innerHTML = ''; missionBadges.clear();
    for (const r of routes) {
      const b = document.createElement('button'), [colour, letter] = kindStyle(r.kind), best = api.missionBest?.(r.id);
      b.className = `wm-badge${best ? ' done' : ''}`; b.dataset.mission = r.id; b.style.setProperty('--kind', colour); b.textContent = letter;
      b.setAttribute('aria-label', `${r.name}: ${(MISSION_KINDS[r.kind]?.label ?? r.kind).toLowerCase()} mission${best ? ', flown' : ''}`);
      b.onclick = () => showMission(r.id);
      $('wm-missions').append(b); missionBadges.set(r.id, b);
    }
  }
  function placeBadges() {
    const on = layers.missions || mode === 'mission', spots = fanOut(routes.map(r => project(view, width, height, r.badge.x, r.badge.z)), 20, 30);
    routes.forEach((r, i) => {
      const b = missionBadges.get(r.id), [x, y] = spots[i], current = mode === 'mission' && mission?.id === r.id;
      b.hidden = !(layers.missions || current) || !on || x < -20 || y < -20 || x > width + 20 || y > height + 20 || (!current && covered(x, y, 22, 22));
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; b.classList.toggle('selected', current);
    });
    const d = $('wm-drop');
    d.hidden = !(mode === 'air' && drop);
    if (!d.hidden) { const [x, y] = project(view, width, height, drop.x, drop.z); d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; d.querySelector('svg').style.transform = `rotate(${(drop.heading * 180 / Math.PI).toFixed(1)}deg)`; }
  }

  // ---- Card -----------------------------------------------------------------------------------------------------
  function select(id, rw, zoom = false) {
    const a = airports.find(f => f.id === id) ?? airports[0];
    const changed = a !== selected || mode !== 'airport'; selected = a; mode = 'airport';
    runway = rw && [a.runway, a.reciprocal].includes(rw) ? rw : changed ? (api.selected().id === a.id ? api.selected().runway : a.runway) : runway;
    renderCard(); draw();
    if (zoom && changed && view.mpp > 60) focusAirport(a);
    else if (zoom && changed) revealPoint(a);
    if (changed) drawPreview();
  }
  // Fly the map to a point when it sits under the panels or off screen.
  function revealPoint(p, bounds = [p.x - 14000, p.z - 10000, p.x + 14000, p.z + 10000]) {
    const [x, y] = project(view, width, height, p.x, p.z), ins = inset();
    const visible = x > (ins.left ?? 0) + 30 && x < width - (ins.right ?? 0) - 30 && y > (ins.top ?? 0) + 30 && y < height - (ins.bottom ?? 0) - 30;
    if (!visible) setView(fitBounds(bounds, width, height, inset(), 30));
  }
  /** An air start at (x, z): heading toward the nearest airport, at cruise height above the ground. */
  function dropAt(x, z, heading) {
    const near = nearestAirport(x, z);
    drop = { x, z, heading: heading ?? (near.distance > 1500 ? headingToward({ x, z }, near.airport) : headingToward(near.airport, { x, z })), agl: drop?.agl ?? AIR_START_HEIGHTS[1].agl };
    mode = 'air'; renderCard(); draw(); drawPreview();
    if (view.mpp > 60) setView(fitBounds([x - 15000, z - 11000, x + 15000, z + 11000], width, height, inset(), 30)); else revealPoint(drop);
  }
  const nearestAirport = (x, z) => { const n = nearestPlace(airports, x, z); return { airport: n.place, distance: n.distance }; };
  function showMission(id) {
    const m = MISSIONS.find(x => x.id === id); if (!m) return;
    mission = m; mode = 'mission'; renderCard(); draw(); drawPreview();
    const r = routeById.get(id), xs = r.points.map(p => p[0]), zs = r.points.map(p => p[1]);
    const pad = 4000, b = [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad];
    setView(fitBounds(b, width, height, inset(), 40));
  }

  function renderCard() {
    $('wm-card').dataset.mode = section.dataset.mode = mode;
    if (mode === 'air') renderAir(); else if (mode === 'mission') renderMission(); else renderAirport();
    const weather = api.weather();
    $('wm-conditions').innerHTML = api.weathers().map(w => `<button role="radio" data-weather="${w.id}" aria-checked="${w.id === weather}" class="${w.id}">${icon(ICONS[w.icon] ?? ICONS.sun)}<span><strong>${esc(w.label)}</strong><small>${esc(w.time)}</small></span></button>`).join('');
    $('wm-conditions').querySelectorAll('button').forEach(b => { b.onclick = () => { api.setWeather(b.dataset.weather); renderCard(); drawPreview(); draw(); }; });
  }
  const facts = list => `<dl class="wm-facts">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const unitHtml = text => text.replace(/ (\S+)$/, '<small>$1</small>');
  const altitudeText = m => `${measure('altitude', m, api.units()).toLocaleString('en')} ${unitLabel('altitude', api.units())}`;
  function renderAirport() {
    const a = selected;
    $('wm-card-kicker').textContent = `${a.kind} · ${a.regionName}`;
    $('wm-card-name').textContent = a.name;
    $('wm-card-ident').textContent = `${a.ident} · runway ${a.runway}/${a.reciprocal}${a.parallel ? ' and a parallel runway' : ''}`;
    $('wm-details').innerHTML = facts([['Runway', `${a.runwayLength.toLocaleString('en')}<small>m</small>`], ['Width', `${a.runwayWidth}<small>m</small>`],
      ['Surface', a.surface === 'grass' ? 'Grass' : a.surface === 'snow' ? 'Snow' : 'Asphalt'], ['Elevation', unitHtml(altitudeText(a.elevation))], ['Lights', a.lit ? 'Lit' : 'Day only']])
      + `<p class="wm-summary">${esc(a.summary)}</p>${a.caution ? `<p class="wm-caution">${esc(a.caution)}</p>` : ''}`
      + `<p class="wm-fit ${a.fit}">${icon(ICONS.plane)}<span><strong>${FIT_LABEL[a.fit]} for the ${esc(api.aircraft().name)}</strong>${esc(a.fitReason)}</span></p>`
      + `<div class="wm-row"><h3${phone() ? ' hidden' : ''}>Departure runway</h3><div class="wm-chips" role="radiogroup" aria-label="Departure runway">${[a.runway, a.reciprocal].map(r => `<button role="radio" data-runway="${r}" aria-checked="${r === runway}" aria-label="Runway ${r}">${r}</button>`).join('')}</div></div>`;
    $('wm-details').querySelectorAll('[data-runway]').forEach(b => { b.onclick = () => { runway = b.dataset.runway; renderCard(); drawPreview(); }; });
    $('wm-fly').querySelector('strong').textContent = 'Fly from here';
    $('wm-fly-detail').textContent = `${a.ident} · runway ${runway}`;
    $('wm-choose').textContent = api.selected().id === a.id && api.selected().runway === runway ? 'Back to the hangar' : 'Set as departure';
  }
  function renderAir() {
    const ground = api.heightAt(drop.x, drop.z), y = airStartHeight(api.heightAt, drop.x, drop.z, drop.heading, drop.agl);
    const r = regionAt(drop.x, drop.z), place = nearestPlace(places.filter(p => p.kind !== 'region'), drop.x, drop.z), near = nearestAirport(drop.x, drop.z);
    const where = place && place.distance < 1500 ? `Over ${place.place.name}` : place ? `${(place.distance / 1000).toFixed(place.distance < 10000 ? 1 : 0)} km ${compassWord(place.bearing)} of ${place.place.name}` : 'Over open country';
    const rotor = api.rotorcraft?.();
    $('wm-card-kicker').textContent = `Air start · ${r?.name ?? 'Outer Ranges'}`;
    $('wm-card-name').textContent = where;
    $('wm-card-ident').textContent = `${near.airport.name} ${(near.distance / 1852).toFixed(1)} NM ${compassWord(headingToward({ x: drop.x, z: drop.z }, near.airport))}`;
    $('wm-details').innerHTML = facts([['Altitude', unitHtml(altitudeText(y))], ['Above ground', unitHtml(altitudeText(y - ground))], ['Heading', `${headingText(drop.heading)}<small>°</small>`], ['Ground', unitHtml(altitudeText(ground))]])
      + `<p class="wm-summary">${rotor ? 'Hovering, ready to fly.' : 'At cruise speed, flight assist on.'} The track ahead is drawn on the map; turn it, or head for ${esc(near.airport.name)}.</p>`
      + `<div class="wm-row"><h3>Height</h3><div class="wm-chips" role="radiogroup" aria-label="Height above the ground">${AIR_START_HEIGHTS.map(h => `<button role="radio" data-agl="${h.agl}" aria-checked="${h.agl === drop.agl}">${h.label}</button>`).join('')}</div></div>`
      + `<div class="wm-row"><h3>Heading</h3><div class="wm-chips"><button data-turn="-15" aria-label="Turn left 15 degrees">${icon(ICONS.turnLeft)}</button><button data-toward aria-label="Head for ${esc(near.airport.name)}">${esc(near.airport.ident)}</button><button data-turn="15" aria-label="Turn right 15 degrees">${icon(ICONS.turnRight)}</button></div></div>`;
    $('wm-details').querySelectorAll('[data-agl]').forEach(b => { b.onclick = () => { drop.agl = Number(b.dataset.agl); renderCard(); drawPreview(); }; });
    $('wm-details').querySelectorAll('[data-turn]').forEach(b => { b.onclick = () => { drop.heading = (drop.heading + Number(b.dataset.turn) * Math.PI / 180 + 2 * Math.PI) % (2 * Math.PI); renderCard(); draw(); drawPreview(); }; });
    $('wm-details').querySelector('[data-toward]').onclick = () => { drop.heading = headingToward(drop, near.airport); renderCard(); draw(); drawPreview(); };
    $('wm-fly').querySelector('strong').textContent = 'Start in the air';
    $('wm-fly-detail').textContent = `${altitudeText(y)} · heading ${headingText(drop.heading)}`;
    $('wm-choose').textContent = 'Back to airports';
  }
  function renderMission() {
    const m = mission, kind = MISSION_KINDS[m.kind], best = api.missionBest?.(m.id), r = routeById.get(m.id);
    $('wm-card-kicker').textContent = `${kind.label} · ${DIFFICULTY[m.difficulty]}`;
    $('wm-card-name').textContent = m.name;
    $('wm-card-ident').textContent = m.tagline;
    const objectives = m.objectives.length, km = missionLength(m) / 1000;
    $('wm-details').innerHTML = facts([['Route', `${km < 10 ? km.toFixed(1) : Math.round(km)}<small>km</small>`], ['Stops', String(r.points.length - 1)], ['Objectives', String(objectives)],
      ['Best', best ? `${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}` : 'New']])
      + `<p class="wm-summary">${esc(m.briefing[0])}</p>`
      + `<p class="wm-fit recommended">${icon(ICONS.plane)}<span><strong>Built for the ${esc(api.aircraftName?.(m.aircraft.recommended) ?? m.aircraft.recommended)}</strong>${esc(kind.summary)}</span></p>`;
    $('wm-fly').querySelector('strong').textContent = 'Open the briefing';
    $('wm-fly-detail').textContent = `${kind.label} · par ${Math.round(m.par / 60)} min`;
    $('wm-choose').textContent = 'Back to airports';
  }

  // The preview: a live 3D diorama of the subject (src/world-map-diorama.js) or the flat chart: around the field
  // (its runways, the departure end marked), around an air start (the aircraft and its track), or over a mission's
  // route; tinted by the chosen conditions. Reliefs and heights come from the worker.
  async function drawPreview() {
    const w = preview.clientWidth || 380, h = preview.clientHeight || 214, r = Math.min(devicePixelRatio || 1, 2), clear = phone() ? .8 : .66;
    const kind = mode, a = selected, d = drop && { ...drop }, m = mission, subject = { a, d, m };
    let b, key, centre;
    if (kind === 'air') { const half = 6000; b = [d.x - half, d.z - half, d.x + half, d.z + half]; key = `air|${Math.round(d.x / 200)}|${Math.round(d.z / 200)}`; centre = { x: d.x, z: d.z }; }
    else if (kind === 'mission') { const rt = routeById.get(m.id), xs = rt.points.map(p => p[0]), zs = rt.points.map(p => p[1]), pad = 2500; b = [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad]; key = `mission|${m.id}`; }
    else { b = previewBounds(airportById(a.id), w / (h * clear)); key = `airport|${a.id}`; centre = { x: a.x, z: a.z }; }
    centre ??= { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 };
    const stale = () => mode !== kind || (kind === 'airport' && selected !== a) || (kind === 'mission' && mission !== m) || (kind === 'air' && (drop?.x !== d.x || drop?.z !== d.z || drop?.heading !== d.heading || drop?.agl !== d.agl));
    if (previewView() === '3d') { await drawDiorama(kind, b, centre, key, subject, stale); return; }
    preview.width = Math.round(w * r); preview.height = Math.round(h * r);
    // Fit the subject into the clear top part of the preview, at the preview's aspect, clear of the title's fade.
    const cw = b[2] - b[0], ch = b[3] - b[1], aspect = w / (h * clear), fw = Math.max(cw, ch * aspect), fh = fw / aspect, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
    const bounds = [cx - fw / 2, cz - fh / 2, cx + fw / 2, cz - fh / 2 + fh / clear];
    key += `|${w}x${h}`;
    let img = images.preview.get(key);
    $('wm-preview-note').textContent = img ? '' : 'Charting…';
    if (!img) {
      pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.fillStyle = '#1b2227'; pctx.fillRect(0, 0, preview.width, preview.height);
      img = await relief(bounds, Math.round(w * 1.25), Math.round(h * 1.25), { exaggeration: 1.6, contour: fw > 30000 ? 100 : fw > 12000 ? 50 : 20 });
      images.preview.set(key, img);
      if (stale() || previewView() !== 'chart') return;
    }
    $('wm-preview-note').textContent = '';
    pctx.setTransform(r, 0, 0, r, 0, 0);
    paintChart(pctx, w, h, bounds, img, kind, subject);
  }
  /** The chart over `bounds` on a w × h (CSS pixel) context: relief, weather grade and the subject's overlays. */
  function paintChart(c, w, h, bounds, img, kind, { a, d, m }, { plane = true } = {}) {
    const pview = { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2, mpp: (bounds[2] - bounds[0]) / w }, to = (x, z) => project(pview, w, h, x, z);
    c.imageSmoothingQuality = 'high';
    c.drawImage(img.canvas, 0, 0, w, h);
    const grade = (MAP_WEATHER[api.weather()] ?? MAP_WEATHER.clear).grade;
    if (grade) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = grade.alpha; c.fillStyle = grade.color; c.fillRect(0, 0, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (kind === 'airport') drawDiagram(c, airportById(a.id), to, pview.mpp, true, runway);
    else if (kind === 'air') {
      const [px, py] = to(d.x, d.z), reach = 3500 / pview.mpp, hd = d.heading;
      c.save(); c.setLineDash([6, 5]); c.lineWidth = 2; c.strokeStyle = 'hsl(77 88% 67%)'; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.sin(hd) * reach, py - Math.cos(hd) * reach); c.stroke(); c.restore();
      if (plane) {
        c.save(); c.translate(px, py); c.rotate(hd); c.fillStyle = 'hsl(77 88% 67%)'; c.strokeStyle = 'hsl(210 20% 6%)'; c.lineWidth = 1.5;
        c.beginPath(); for (const [x, y] of [[0, -12], [2, -4], [11, 2], [11, 4], [2, 2], [1.5, 8], [5, 11], [5, 12.5], [0, 11], [-5, 12.5], [-5, 11], [-1.5, 8], [-2, 2], [-11, 4], [-11, 2], [-2, -4]]) c.lineTo(x, y);
        c.closePath(); c.stroke(); c.fill(); c.restore();
      } else { c.beginPath(); c.arc(px, py, 4, 0, Math.PI * 2); c.fillStyle = 'hsl(77 88% 67%)'; c.fill(); }
    } else {
      const rt = routeById.get(m.id), colour = kindStyle(m.kind)[0];
      c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); rt.points.forEach(([x, z], i) => { const [px, py] = to(x, z); i ? c.lineTo(px, py) : c.moveTo(px, py); });
      c.lineWidth = 5; c.strokeStyle = 'hsl(210 20% 6% / .55)'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = colour; c.stroke();
      rt.points.forEach(([x, z], i) => { const [px, py] = to(x, z); c.beginPath(); c.arc(px, py, i ? 5 : 7, 0, Math.PI * 2); c.fillStyle = i ? colour : 'hsl(60 9% 96%)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'hsl(210 20% 6%)'; c.stroke(); });
      c.restore();
    }
  }
  // The 3D preview: a square block of terrain around the subject (its preview bounds, a little more for routes and
  // air starts, at least 6 km), its top the chart, an air start's aircraft hung at its altitude. Heights and the
  // relief are cached per subject.
  const DIORAMA_GRID = 97, TEXTURE_SIZE = 420, TEXTURE_SCALE = 2.4;
  async function drawDiorama(kind, b, centre, key, subject, stale) {
    const size = Math.max(6000, Math.max(b[2] - b[0], b[3] - b[1]) * (kind === 'airport' ? 1 : 1.3)), square = [centre.x - size / 2, centre.z - size / 2, centre.x + size / 2, centre.z + size / 2];
    key += '|3d';
    let assets = images.preview.get(key);
    $('wm-preview-note').textContent = assets ? '' : 'Building the 3D view…';
    if (!assets) {
      const [img, heights] = await Promise.all([relief(square, 640, 640, { exaggeration: 1.4, contour: size > 30000 ? 100 : size > 12000 ? 50 : 20 }),
        relief(square, DIORAMA_GRID, DIORAMA_GRID, { heights: true })]);
      assets = { img, heights: heights.data };
      images.preview.set(key, assets);
      if (stale() || previewView() !== '3d') return;
    }
    $('wm-preview-note').textContent = '';
    const texture = document.createElement('canvas'); texture.width = texture.height = Math.round(TEXTURE_SIZE * TEXTURE_SCALE);
    const tctx = texture.getContext('2d'); tctx.scale(TEXTURE_SCALE, TEXTURE_SCALE);
    paintChart(tctx, TEXTURE_SIZE, TEXTURE_SIZE, square, assets.img, kind, subject, { plane: false });
    const d = subject.d, marker = kind === 'air' ? { x: d.x, z: d.z, heading: d.heading, y: airStartHeight(api.heightAt, d.x, d.z, d.heading, d.agl) } : null;
    diorama.show({ heights: assets.heights, n: DIORAMA_GRID, bounds: square, texture, subject: centre, extent: size, marker, weather: api.weather() });
  }

  // ---- Interaction ----------------------------------------------------------------------------------------------
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, view, moved: false }; canvas.setPointerCapture?.(e.pointerId); animation = null; });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    view = clampView({ x: drag.view.x - dx * view.mpp, z: drag.view.z - dy * view.mpp, mpp: view.mpp }, width, height, inset()); draw();
  });
  // A click that did not drag drops an air start there.
  canvas.addEventListener('pointerup', e => {
    if (drag?.moved) scheduleDetail();
    else if (drag) { const r = canvas.getBoundingClientRect(), [x, z] = unproject(view, width, height, e.clientX - r.left, e.clientY - r.top); if (inWorld(x, z, 1500)) dropAt(x, z); }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); animation = null;
    const r = canvas.getBoundingClientRect();
    view = zoomAbout(view, width, height, e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .0015), inset()); draw(); scheduleDetail();
  }, { passive: false });
  const zoomCentre = f => { const ins = inset(); setView(zoomAbout(view, width, height, (width + (ins.left ?? 0) - (ins.right ?? 0)) / 2, (height + (ins.top ?? 0) - (ins.bottom ?? 0)) / 2, f, ins)); };
  $('wm-zoom-in').onclick = () => zoomCentre(2);
  $('wm-zoom-out').onclick = () => zoomCentre(.5);
  $('wm-back').onclick = () => close();
  $('wm-fly').onclick = () => {
    if (mode === 'air') { const d = drop, y = airStartHeight(api.heightAt, d.x, d.z, d.heading, d.agl); close(false); api.airStart(d.x, y, d.z, d.heading); return; }
    if (mode === 'mission') { const id = mission.id; close(false); api.mission(id); return; }
    const a = selected, rw = runway; close(false); api.fly(a.id, rw);
  };
  $('wm-choose').onclick = () => {
    if (mode !== 'airport') { select(selected.id, runway); return; }
    const a = selected, rw = runway; close(false); api.choose(a.id, rw);
  };
  // Layers: mission routes, and the weather's clouds.
  const toggleLayer = (name, button) => { layers[name] = !layers[name]; button.setAttribute('aria-pressed', String(layers[name])); draw(); };
  $('wm-layer-missions').onclick = e => toggleLayer('missions', e.currentTarget);
  $('wm-layer-clouds').onclick = e => toggleLayer('clouds', e.currentTarget);
  // Search: fields select, regions frame, places drop an air start over them.
  const search = $('wm-search'), results = $('wm-results');
  let found = [], active = -1;
  function showResults() {
    found = searchMap(search.value, { airports, regions, places: places.filter(p => p.kind !== 'region') }); active = found.length ? 0 : -1;
    results.innerHTML = found.map((r, i) => `<li role="option" id="wm-result-${i}" aria-selected="${i === active}" data-index="${i}"><span class="wm-result-type ${r.type}"></span><strong>${esc(r.name)}</strong><small>${esc(r.detail)}</small></li>`).join('')
      || (search.value.trim() ? '<li class="wm-empty">Nothing by that name</li>' : '');
    results.hidden = !search.value.trim(); search.setAttribute('aria-expanded', String(!results.hidden));
    search.setAttribute('aria-activedescendant', active >= 0 ? `wm-result-${active}` : '');
    results.querySelectorAll('[data-index]').forEach(li => { li.onpointerdown = ev => { ev.preventDefault(); choose(found[Number(li.dataset.index)]); }; });
  }
  function choose(r) {
    if (!r) return;
    search.value = ''; results.hidden = true; search.setAttribute('aria-expanded', 'false'); search.blur();
    if (r.type === 'airport') { select(r.id); focusAirport(selected); }
    else if (r.type === 'region') $('wm-regions').querySelector(`[data-region="${r.id}"]`)?.click();
    else { dropAt(r.x, r.z); setView(fitBounds([r.x - 9000, r.z - 7000, r.x + 9000, r.z + 7000], width, height, inset(), 30)); }
  }
  search.addEventListener('input', showResults);
  search.addEventListener('blur', () => { results.hidden = true; search.setAttribute('aria-expanded', 'false'); });
  search.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (search.value) { search.value = ''; showResults(); } else search.blur(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) {
      e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
      results.querySelectorAll('[data-index]').forEach((li, i) => li.setAttribute('aria-selected', String(i === active))); search.setAttribute('aria-activedescendant', `wm-result-${active}`);
    } else if (e.key === 'Enter') { e.preventDefault(); choose(found[active]); }
  });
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
    if (e.key === 'Escape') { e.preventDefault(); if (mode !== 'airport') select(selected.id, runway); else close(); return; }
    if (e.target.closest('.wm-card') && e.key !== 'Enter') return;
    if (e.key === '/' ) { e.preventDefault(); search.focus(); return; }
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
    open = false; section.hidden = true; cancelAnimationFrame(frame); clearTimeout(settle); diorama?.hide();
    if (notify) api.closed?.();
  }

  return {
    /** Opens on the whole world, then flies in to the selected field's region. */
    open() {
      open = true; section.hidden = false; buildPins(); buildBadges(); renderRegions(); width = 0; fit(); loadWorld();
      const current = api.selected(); mode = 'airport'; drop = null; mission = null;
      view = fitBounds(WORLD_BOUNDS, width, height, inset(), 10);
      select(current.id, current.runway);
      draw(); focusAirport(selected);
      pins.get(selected.id)?.focus({ preventScroll: true });
    },
    close,
    isOpen: () => open,
    /** Select an airport (and runway) on the open map, for captures and tests. */
    select: (id, rw) => { if (open) select(id, rw, true); },
    /** An air start at (x, z), a mission's card, or a map layer, for captures and tests. */
    dropAt: (x, z, heading) => { if (open) dropAt(x, z, heading); },
    showMission: id => { if (open) showMission(id); },
    layer: (name, on) => { if (open && name in layers && layers[name] !== on) $(`wm-layer-${name}`).click(); },
    mode: () => mode,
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
    poly(r.polygon, 3.2); ctx.fillStyle = d.surface === 'grass' ? 'hsl(95 40% 34%)' : d.surface === 'snow' ? 'hsl(205 30% 90%)' : 'hsl(210 8% 16%)'; ctx.fill();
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
