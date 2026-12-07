import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/500.css';
import { places, field, snapshots, createState, choose, activeDestination, leaveMission, matches, reading } from './model.js';

const $ = id => document.getElementById(id);
let state = createState(), preview = places[0];
for (const [value, snapshot] of Object.entries(snapshots)) $('snapshot').add(new Option(snapshot.label, value));
for (const id of [...new Set(places.map(p => p.region))]) $('region').add(new Option(places.find(p => p.region === id).regionName, id));
function renderPlaces() {
  const visible = places.filter(p => matches(p, $('search').value, $('region').value));
  $('places').replaceChildren();
  for (const place of visible) {
    const label = document.createElement('label'); label.className = 'place';
    const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'place'; radio.value = place.id; radio.checked = place.id === preview.id;
    const text = document.createElement('span'); text.textContent = place.name;
    const small = document.createElement('small'); small.textContent = `${place.type} · ${place.regionName}`; text.append(small);
    label.append(radio, text); $('places').append(label);
    radio.addEventListener('change', () => { preview = place; renderDetail(); });
  }
  $('count').textContent = `${visible.length} ${visible.length === 1 ? 'place' : 'places'}`;
  $('empty').hidden = visible.length !== 0;
  $('clear').hidden = !$('search').value && !$('region').value;
}
function renderDetail() {
  const r = reading(state, preview), active = activeDestination(state), a = reading(state, active);
  $('place-type').textContent = preview.type; $('place-title').textContent = preview.name; $('place-region').textContent = preview.regionName;
  $('bearing').textContent = `${r.bearingText}°`; $('distance').textContent = r.distanceText; $('estimate').textContent = r.ete || '—'; $('estimate-note').textContent = r.reason;
  $('active-kind').textContent = state.mode === 'mission' ? 'Landing mission · Navigation stays with the field' : active === field ? 'Navigating to airfield' : 'Navigating to scenic place';
  $('active-name').textContent = active.name; $('active-reading').textContent = `${a.bearingText}° · ${a.distanceText}`;
  $('navigate').firstChild.textContent = state.mode === 'mission' ? 'Use after mission ' : 'Navigate here ';
  $('effect').textContent = state.mode === 'mission' ? 'Keep the mission field now. Use this place when the mission ends.' : 'Changes navigation only. Your aircraft and departure airfield stay as they are.';
  $('queue').textContent = state.queued ? `${places.find(p => p.id === state.queued).name} queued for after this mission. Navigation still points to Alpine Field.` : '';
  $('leave-mission').hidden = state.mode !== 'mission'; $('cancel-queue').hidden = !state.queued; $('return').hidden = state.mode === 'mission' || active === field;
  const from = snapshots[state.mode].position, dx = preview.x - from.x, dz = preview.z - from.z;
  const scale = 70 / Math.max(1, Math.abs(dx), Math.abs(dz));
  const x = 300 + dx * scale, y = 110 + dz * scale;
  $('plot').innerHTML = `<text x="22" y="26">N ↑</text><line class="bearing-line" x1="300" y1="110" x2="${x}" y2="${y}"/><path class="aircraft" d="M300 100 306 118 300 114 294 118Z"/><circle class="point" cx="${x}" cy="${y}" r="5"/><text x="${x + 10}" y="${y - 10}">Place</text><text x="310" y="134">Your position</text>`;
}
$('search').addEventListener('input', renderPlaces); $('region').addEventListener('change', renderPlaces);
$('clear').onclick = () => { $('search').value = ''; $('region').value = ''; renderPlaces(); $('search').focus(); };
$('snapshot').onchange = () => { state = createState($('snapshot').value); renderDetail(); $('announcement').textContent = 'Sample flight changed. No live flight was changed.'; };
$('navigate').onclick = () => { state = choose(state, preview.id); renderDetail(); $('announcement').textContent = state.mode === 'mission' ? `${preview.name} queued. Mission navigation remains Alpine Field.` : `Navigation set to ${preview.name}. Aircraft position unchanged.`; };
$('return').onclick = () => { state = { ...state, chosen: null }; renderDetail(); $('navigate').focus(); $('announcement').textContent = 'Navigation returned to Alpine Field. Aircraft position unchanged.'; };
$('cancel-queue').onclick = () => { state = { ...state, queued: null }; renderDetail(); $('navigate').focus(); $('announcement').textContent = 'Queued place cancelled. Mission navigation remains Alpine Field.'; };
$('leave-mission').onclick = () => { state = leaveMission(state); $('snapshot').value = 'free'; renderDetail(); $('snapshot').focus(); $('announcement').textContent = 'Sample mission ended. Navigation now uses the queued place, if any.'; };
renderPlaces(); renderDetail();
