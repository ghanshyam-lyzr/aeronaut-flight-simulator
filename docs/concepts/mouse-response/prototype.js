import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/barlow-condensed/400.css';
import { bounded, positionAt, targetAt, percent } from './model.js';

const $ = selector => document.querySelector(selector);
const rail = $('#rail'), slider = $('#position');
let mode = 'default', input = 0, pointerId = null;
const name = () => mode === 'fine' ? 'Fine centre' : 'Default';
const announce = message => { $('#announcement').textContent = message; };

function render() {
  const target = targetAt(input, mode);
  slider.value = Math.round(input * 100);
  slider.setAttribute('aria-valuetext', `${percent(input)} mouse position`);
  $('#position-value').textContent = percent(input);
  $('#target-value').textContent = percent(target);
  $('#position-marker').style.left = `${50 + input * 50}%`;
  $('#target-marker').style.left = `${50 + target * 50}%`;
  $('#curve-point').setAttribute('cx', 112 + input * 100);
  $('#curve-point').setAttribute('cy', 72 - target * 60);
  rail.dataset.dragging = String(pointerId !== null);
  $('#drag-state').textContent = pointerId !== null ? 'Dragging · Release to centre' : input === 0 ? 'Ready to compare' : 'Position set with slider';
  $('#mode-label').textContent = name();
  $('#curve-note').textContent = mode === 'fine' ? 'Fine centre asks for more travel for intermediate targets.' : 'Default follows mouse travel evenly.';
}

function clearDrag(message) {
  if (pointerId === null) return;
  const captured = pointerId;
  pointerId = null; input = 0;
  if (rail.hasPointerCapture(captured)) rail.releasePointerCapture(captured);
  render(); announce(message || 'Drag ended. Preview centred.');
}

function setPosition(event) {
  input = positionAt(event.clientX, rail.getBoundingClientRect()); render();
}

rail.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary || pointerId !== null) return;
  pointerId = event.pointerId;
  rail.setPointerCapture(pointerId); setPosition(event);
});
rail.addEventListener('pointermove', event => { if (event.pointerId === pointerId) setPosition(event); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) rail.addEventListener(type, event => {
  if (event.pointerId === pointerId) clearDrag();
});
window.addEventListener('blur', () => clearDrag('Window left. Preview centred.'));
window.addEventListener('resize', () => clearDrag('Preview resized and centred.'));
document.addEventListener('visibilitychange', () => { if (document.hidden) clearDrag('Page hidden. Preview centred.'); });
slider.addEventListener('input', () => {
  const next = bounded(Number(slider.value) / 100);
  clearDrag(); input = next; render();
});
for (const radio of document.querySelectorAll('[name=response]')) radio.addEventListener('change', () => {
  clearDrag(); mode = radio.value; input = 0; render();
  announce(`${name()} selected. Preview centred.`);
});
$('#reset').addEventListener('click', () => {
  clearDrag(); mode = 'default'; input = 0;
  $('[name=response][value=default]').checked = true;
  render(); announce('Comparison reset to Default and centre.');
});
render();
await document.fonts.ready;
// Read-only snapshot for repeatable proposal evidence.
window.mouseResponseSample = () => ({ mode, input, target:targetAt(input, mode), dragging:pointerId !== null });
