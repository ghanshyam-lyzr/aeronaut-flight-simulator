import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/500.css';
import { DEFAULT_AIRCRAFT } from '../../../src/fleet.js';
import { aircraft, findAircraft } from './catalog.js';

// Intentionally page-local. No imports from the simulator runtime, settings or storage.
const $ = id => document.getElementById(id);
let current = aircraft.find(type => type.id === DEFAULT_AIRCRAFT);
let inspected = current;
let family = 'all';
let pending = null;
const dialog = $('switch-dialog');
const familyNames = { all: 'all families', prop: 'propeller', jet: 'jets', rotor: 'helicopters' };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function metric(label, value) {
  const wrapper = element('div');
  wrapper.append(element('dt', label), element('dd', value));
  return wrapper;
}
function updateSelection() {
  for (const button of $('aircraft-list').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.aircraft === inspected.id));
  }
}
function renderDetails() {
  const rotor = inspected.flight.rotorcraft;
  const content = $('detail-content');
  const title = element('h2', inspected.name); title.id = 'detail-name';
  const metrics = element('dl', undefined, 'metrics');
  metrics.append(
    metric(rotor ? 'Hover collective' : 'Approach target', rotor ? `${Math.round(inspected.flight.hoverCollective * 100)}%` : `${Math.round(inspected.landing.speed * 1.943844)} kt`),
    metric('Landing gear', rotor || inspected.fixedGear ? 'Fixed' : 'Retractable'),
  );
  const tuning = element('p', 'Simulator tuning · Not real aircraft operating data', 'small-note');
  content.replaceChildren(element('p', 'Inspecting aircraft', 'eyebrow'), title,
    element('p', inspected.type, 'aircraft-type'), element('p', inspected.choice, 'choice'), metrics, tuning,
    element('h3', 'What to expect'), element('p', inspected.help, 'flying-notes'));
  $('current-aircraft').textContent = current.name;
  const same = current.id === inspected.id;
  $('switch-aircraft').disabled = same;
  $('switch-aircraft').textContent = same ? 'Current aircraft' : `Switch to ${inspected.name} →`;
  $('switch-consequence').textContent = same ? 'You are already flying this aircraft.' : 'Switching saves your current flight and starts the new aircraft in the air.';
  updateSelection();
}
function renderList() {
  const results = findAircraft($('aircraft-search').value, family);
  $('result-count').textContent = `${results.length} of ${aircraft.length} aircraft · ${familyNames[family]}`;
  const buttons = results.map(type => {
    const button = element('button', undefined, 'aircraft-row');
    button.type = 'button';
    button.dataset.aircraft = type.id;
    button.setAttribute('aria-pressed', String(type.id === inspected.id));
    button.setAttribute('aria-controls', 'aircraft-details');
    const copy = element('span');
    copy.append(element('strong', type.name), element('span', type.type, 'row-description'));
    button.append(copy, element('span', type.badge, 'badge'));
    button.addEventListener('click', () => { inspected = type; renderDetails(); });
    return button;
  });
  $('aircraft-list').replaceChildren(...buttons);
  $('aircraft-list').hidden = !results.length;
  $('empty-state').hidden = !!results.length;
  $('clear-filters').disabled = !$('aircraft-search').value && family === 'all';
}
function clearFilters() {
  $('aircraft-search').value = '';
  setFamily('all');
  $('aircraft-search').focus();
}
function setFamily(value) {
  family = value;
  for (const button of document.querySelectorAll('[data-family]')) {
    button.setAttribute('aria-pressed', String(button.dataset.family === family));
  }
  renderList();
}
$('aircraft-search').addEventListener('input', renderList);
for (const button of document.querySelectorAll('[data-family]')) button.addEventListener('click', () => setFamily(button.dataset.family));
$('clear-filters').addEventListener('click', clearFilters);
$('empty-clear').addEventListener('click', clearFilters);
$('switch-aircraft').addEventListener('click', () => {
  pending = inspected;
  $('switch-title').textContent = `Switch to ${pending.name}?`;
  $('confirm-description').textContent = `Your ${current.name} flight will be saved. The ${pending.name} will start in the air.`;
  $('confirm-switch').textContent = `Switch to ${pending.name}`;
  dialog.showModal();
});
dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'confirm' && pending) {
    current = pending;
    $('switch-status').textContent = `Current aircraft: ${current.name}.`;
    renderDetails();
    // The triggering switch is now disabled; return focus to the updated details.
    $('aircraft-details').focus({ preventScroll: true });
  } else {
    $('switch-aircraft').focus({ preventScroll: true });
  }
  pending = null;
  dialog.returnValue = '';
});
renderList();
renderDetails();
