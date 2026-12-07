import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/500.css';
import { defaultSettings, DISPLAY, anyDisplayHidden, flightPathShown } from '../../../src/settings.js';

// The settings module's pure defaults and display rules are reused. Never load/save settings,
// access storage or import the live simulator. Apply and Undo affect only these local objects.
const $ = id => document.getElementById(id);
const definitions = [
  ['showHud', 'Flight panels', 'Flight details, weather, camera and the panels below.'],
  ['showInstruments', 'Instrument strip', 'Airspeed, altitude, attitude, power and pause.'],
  ['showHints', 'Key hints', 'Keyboard reminders and frame rate.'],
  ['showCrosshair', 'Crosshair', 'The centre marker ahead of the aircraft.'],
  ['showMap', 'Navigation map', 'Your position and route over the valley.'],
  ['showFlightPath', 'Flight path marker', 'Your direction of travel, separate from the nose.'],
];
const keys = definitions.map(([key]) => key);
const initial = defaultSettings();
let applied = Object.fromEntries(keys.map(key => [key, initial[key]]));
let draft = { ...applied };
let previous = null;
let mission = false;
const differences = () => keys.filter(key => draft[key] !== applied[key]);
const visible = state => definitions.filter(([key]) => key === 'showHud' ? state[key] : state.showHud && state[key]).map(([, label]) => label);
const summary = state => visible(state).join(', ') || 'No optional panels';

$('visibility').innerHTML = definitions.map(([key, label, help]) => `<label class="choice"><input id="${key}" type="checkbox" aria-describedby="${key}-help ${key}-state"><span><strong>${label}</strong><span class="help" id="${key}-help">${help}</span><span class="choice-state" id="${key}-state"></span></span></label>`).join('');
for (const key of keys) $(key).addEventListener('change', event => {
  draft[key] = event.target.checked;
  render();
});
function render() {
  const changed = differences().length;
  for (const key of keys) {
    $(key).checked = draft[key];
    $(`${key}-state`).textContent = key !== 'showHud' && !draft.showHud ? `${draft[key] ? 'On' : 'Off'} · hidden with Flight panels` : draft[key] ? 'Shown' : 'Hidden';
  }
  $('apply').disabled = $('discard').disabled = changed === 0;
  $('undo').disabled = previous === null;
  $('restore').disabled = !anyDisplayHidden(draft);
  $('draft-status').textContent = changed ? `${changed} unapplied ${changed === 1 ? 'change' : 'changes'}.` : 'Preview matches the applied layout.';
  $('applied-summary').textContent = summary(applied) + '.';
  const panel = (key, className, content, force = false) => `<div class="sample ${className}" data-panel="${key}" ${force || draft.showHud && draft[key] ? '' : 'hidden'}>${content}</div>`;
  $('deck').innerHTML = `<svg class="landscape" viewBox="0 0 700 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 210 80 130 155 200 260 80 375 205 465 115 570 220 700 150v290H0Z"/><path d="m0 290 140-55 155 100 155-95 250 60v140H0Z"/><path class="route" d="M300 440q90-95 40-160t60-110"/><path class="aircraft" d="m350 226-5 15-31 15v5l31-7-2 17-10 6v4l17-3 17 3v-4l-10-6-2-17 31 7v-5l-31-15Z"/></svg>
    <span class="sample warning" data-panel="warnings">Warnings stay visible</span>
    ${panel('showHud', 'flight-details', mission ? '<b>Active mission</b><span>Guidance stays visible</span>' : '<b>Free flight</b><span>Aircraft & flight details</span>', mission)}
    ${panel('showHud', 'weather', '<b>Weather</b><span>Light & wind</span>')}
    ${panel('showHud', 'camera', 'Camera controls')}
    ${panel('showMap', 'map', '<b>Navigation</b><span>↑</span><small>Position & route</small>')}
    ${panel('showInstruments', 'instruments', '<span>Airspeed</span><span>Altitude</span><span>Heading</span><span>Power / pause</span>')}
    ${panel('showHints', 'hints', 'Keyboard reminders · frame rate')}
    ${panel('showCrosshair', 'crosshair', '− ◇ −')}
    <div class="flight-path" data-panel="showFlightPath" ${flightPathShown(draft) ? '' : 'hidden'}>⊕<span>Flight path</span></div>`;
  $('deck').setAttribute('aria-label', `${mission ? 'Active mission' : 'Free flight'} layout. Visible optional panels: ${summary(draft)}. Warnings${mission ? ' and active mission guidance' : ''} stay visible.`);
}
$('apply').addEventListener('click', () => {
  if (!differences().length) return;
  previous = { ...applied };
  applied = { ...draft };
  $('apply-status').textContent = 'Layout applied on this page. Undo is available.';
  render();
  // Applying disables this button. Send keyboard users to the matching recovery action.
  $('undo').focus();
});
$('discard').addEventListener('click', () => {
  draft = { ...applied };
  render();
  $('showHud').focus();
});
$('undo').addEventListener('click', () => {
  if (!previous) return;
  applied = { ...previous };
  draft = { ...applied };
  previous = null;
  $('apply-status').textContent = 'Previous layout restored. Unapplied changes were discarded.';
  render();
  $('showHud').focus();
});
$('restore').addEventListener('click', () => {
  // Like H in the simulator, recovery restores DISPLAY only, leaving the opt-in path marker alone.
  for (const key of DISPLAY) draft[key] = true;
  render();
  $('showHud').focus();
});
for (const radio of document.querySelectorAll('[name=situation]')) radio.addEventListener('change', event => {
  mission = event.target.value === 'mission';
  render();
});
render();
