import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/barlow-condensed/500.css';
import { NavigationMap } from '../../../src/nav-map.js';
import { groundHeight } from '../../../src/terrain.js';
import { ALPINE_FIELD } from '../../../src/airports.js';
import { navigationReadout, ZOOM_SPANS, zoomFrom } from '../../../src/navigation.js';
import { canEnlarge, createState, toggleSize, resize, chart } from './model.js';

const $ = selector => document.querySelector(selector);
const viewport = () => ({ width: innerWidth, height: innerHeight });
let state = createState();
const framing = { framing: 'route', zoom: 3 };
const aircraft = { x: -100, z: 6000, heading: 0 };
const trail = [{ x: -100, z: 7800 }, { x: -100, z: 6900 }, { x: -100, z: 6000 }];
const scene = () => ({ framing, aircraft, destination: ALPINE_FIELD, trail });
const map = new NavigationMap($('#canvas'), { heightAt: groundHeight, compact: true, quality: 'low' });
const chartMap = new NavigationMap($('#chart-canvas'), { heightAt: groundHeight, quality: 'low' });
const chartFraming = { framing: 'route', zoom: 3 };
let refinementFrame = 0, refinementDraws = 0;
function redraw() {
  cancelAnimationFrame(refinementFrame); refinementDraws = 0;
  const step = () => {
    map.draw(scene());
    if (state.chartOpen) chartMap.draw({ ...scene(), framing: chartFraming });
    refinementDraws++;
    // A frozen sample has no HUD timer to finish pending tiles. Permit a finite
    // refinement sequence, retaining the renderer's existing per-draw budget.
    if ((map.pending || (state.chartOpen && chartMap.pending)) && refinementDraws < 48) refinementFrame = requestAnimationFrame(step);
    else refinementFrame = 0;
  };
  step();
}
const n = navigationReadout({ position: aircraft, heading: 0, groundVelocity: { x: 0, z: -65 } }, ALPINE_FIELD);
$('#map-reading').textContent = `QAAF · ${n.bearingText}° · ${n.distanceText}`;
const motion = document.createElement('span'); motion.textContent = `Track ${n.trackText} · ${n.groundSpeedText}`; $('#map-reading').append(motion);
$('#canvas').setAttribute('aria-label', `Navigation map to Alpine Field. Bearing ${n.bearingText} degrees, ${n.distanceText.replace('NM','nautical miles')}.`);
function render(message = '') {
  const allowed = canEnlarge(viewport());
  $('#map').dataset.enlarged = String(state.enlarged);
  $('#size').textContent = state.enlarged ? 'Compact' : 'Enlarge';
  $('#size').setAttribute('aria-label', state.enlarged ? 'Compact map' : 'Enlarge map');
  $('#size').setAttribute('aria-pressed', String(state.enlarged));
  $('#size').setAttribute('aria-disabled', String(!allowed));
  $('#size-note').textContent = allowed ? 'Two map areas · Chart remains a separate action' : 'Compact view fits this screen · Enlargement needs a larger viewport';
  $('#flight-status').textContent = state.chartOpen ? 'Sample · Paused' : 'Sample · Flying';
  redraw();
  $('#framing').value = framing.framing;
  $('#zoom-in').disabled = framing.framing === 'follow' && framing.zoom === 0;
  $('#zoom-out').disabled = framing.framing === 'follow' && framing.zoom === ZOOM_SPANS.length - 1;
  if (message) $('#announcement').textContent = message;
}
$('#size').addEventListener('click', () => {
  state = toggleSize(state, viewport());
  render(canEnlarge(viewport()) ? `${state.enlarged ? 'Enlarged' : 'Compact'} map. Flight state unchanged.` : 'Compact view fits this screen. Enlarge the viewport to use a larger map.');
});
$('#framing').addEventListener('change', event => { framing.framing = event.target.value; render(); });
for (const [id, direction] of [['zoom-in',1],['zoom-out',-1]]) $( `#${id}`).addEventListener('click', () => { Object.assign(framing, zoomFrom(framing, map.view, direction)); render(); });
$('#warning-toggle').addEventListener('change', event => { $('#warning').hidden = !event.target.checked; });
$('#chart-open').addEventListener('click', () => { state = chart(state, true); $('#chart').showModal(); render(); $('#chart-close').focus(); });
$('#chart-close').addEventListener('click', () => $('#chart').close());
$('#chart').addEventListener('close', () => { state = chart(state, false); render('Chart closed. Returned to the same map area.'); $('#chart-open').focus(); });
window.addEventListener('resize', () => {
  const wasEnlarged = state.enlarged; state = resize(state, viewport());
  render(wasEnlarged && !state.enlarged ? 'Map returned to compact to fit this screen.' : '');
});
await document.fonts.ready;
render();
// Read-only inspection surface for this frozen proposal, never the simulator API.
window.mapAreaSample = () => ({ ...state, framing: { ...framing }, aircraft: { ...aircraft }, destination: ALPINE_FIELD.id, trail: trail.map(p => ({ ...p })), width: map.width, height: map.height, backingWidth: map.canvas.width, backingHeight: map.canvas.height, dpr: map.dpr, pendingTiles: map.pending, chartPendingTiles: chartMap.pending, refining: !!refinementFrame, refinementDraws, scale: { ...map.scale } });
