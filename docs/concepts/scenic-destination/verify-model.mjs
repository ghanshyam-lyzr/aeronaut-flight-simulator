import assert from 'node:assert/strict';
import { LANDMARKS } from '../../../src/regions.js';
import { places, field, createState, choose, leaveMission, activeDestination, matches, reading } from './model.js';

const checks = [];
const check = (name, fn) => { fn(); checks.push({ name, passed: true }); };
check('Curated places retain registry coordinates and have unique fixture IDs', () => {
  assert.equal(new Set(places.map(p => p.id)).size, places.length);
  for (const p of places) { const actual = LANDMARKS.find(l => l.name === p.name); assert.equal(p.x, actual.x); assert.equal(p.z, actual.z); assert.notEqual(p.type, 'airport'); }
});
check('Free exploration starts at the airfield and choosing a place preserves previous state', () => {
  const start = createState(); const next = choose(start, 'lake-azure');
  assert.equal(activeDestination(start), field); assert.equal(start.chosen, null); assert.equal(activeDestination(next).name, 'Lake Azure');
});
check('Mission choice queues a place while retaining the field, then applies after exit', () => {
  const queued = choose(createState('mission'), 'lac-serein');
  assert.equal(activeDestination(queued), field); assert.equal(queued.queued, 'lac-serein');
  assert.equal(activeDestination(leaveMission(queued)).name, 'Lac Serein');
});
check('Replacing or cancelling a queued choice never changes the mission field', () => {
  const queued = choose(choose(createState('mission'), 'lac-serein'), 'mont-argent');
  assert.equal(queued.queued, 'mont-argent'); assert.equal(activeDestination(queued), field);
  assert.equal(activeDestination(leaveMission({ ...queued, queued: null })), field);
});
check('Unsupported fixture IDs do not silently replace a valid choice', () => {
  const state = choose(createState(), 'lake-azure'); assert.equal(choose(state, 'missing'), state);
});
check('Search supports accents, type, region and combined filters', () => {
  const sea = places.find(p => p.id === 'mer-aurin');
  assert(matches(sea, 'sea', 'southern-coast')); assert(!matches(sea, 'sea', 'central-valley'));
  assert(matches({ ...sea, name: 'Lac Épreuve' }, 'epreuve', ''));
});
check('Known northbound sample uses actual bearing, distance and closing-time math', () => {
  const r = reading(createState(), places[0]);
  assert.equal(r.bearingText, '360'); assert.equal(r.distance, 8400); assert.equal(r.eteState, 'estimate'); assert.equal(r.ete, '2 min');
});
check('Outbound and near-target samples never imply arrival or a time estimate', () => {
  const away = reading(createState('away'), places[0]), near = reading(createState('near'), places[0]);
  assert.equal(away.eteState, 'not-closing'); assert.equal(away.ete, '');
  assert.equal(near.eteState, 'near-destination'); assert.equal(near.reason, 'Near destination'); assert.equal(near.ete, '');
});
console.log(JSON.stringify({ date: new Date().toISOString(), checks, passed: true }, null, 2));
