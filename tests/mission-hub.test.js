import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/mission-catalog.js';
import { hubFilters, hubCards, filterCards, hubTotals, routeFrame, routePixels, objectiveLines, stepIndex, parText, kindLabel, HUB_KIND_ORDER } from '../src/mission-hub-data.js';

test('the filters list All, then every kind in the catalog with its count and colour', () => {
  const f = hubFilters(MISSIONS);
  assert.equal(f[0].id, 'all'); assert.equal(f[0].count, MISSIONS.length);
  assert.equal(f.slice(1).reduce((s, x) => s + x.count, 0), MISSIONS.length, 'kinds add up to the catalog');
  for (const k of new Set(MISSIONS.map(m => m.kind))) assert.ok(f.some(x => x.id === k), `${k} has a chip`);
  for (const x of f.slice(1)) assert.match(x.colour, /^hsl\(/, `${x.id} coloured`);
  const known = f.slice(1).filter(x => HUB_KIND_ORDER.includes(x.id)).map(x => HUB_KIND_ORDER.indexOf(x.id));
  assert.deepEqual(known, [...known].sort((a, b) => a - b), 'in the hub order');
});

test('a kind the catalog adds later still gets a chip and a label', () => {
  const f = hubFilters([{ kind: 'cargo' }, { kind: 'airshow' }]);
  assert.deepEqual(f.map(x => x.id), ['all', 'cargo', 'airshow']);
  assert.equal(kindLabel('airshow'), 'airshow');
});

test('every mission has a card with a route, its texts and its record', () => {
  const first = MISSIONS[0], cards = hubCards(MISSIONS, { [first.id]: { score: 900, stars: 2, completions: 3, time: 400, date: null } });
  assert.equal(cards.length, MISSIONS.length);
  for (const c of cards) {
    assert.ok(c.name && c.tagline && c.kindLabel && c.aircraft, `${c.id} named`);
    assert.ok(c.points.length >= 1 && c.points.every(p => p.every(Number.isFinite)), `${c.id} has a route`);
    assert.match(c.km, /^(\d+(\.\d)? km|At the field)$/, `${c.id} length`);
    assert.ok(c.letter && c.colour, `${c.id} badge`);
  }
  assert.equal(cards[0].stars, 2); assert.equal(cards[0].best.score, 900);
  assert.equal(cards[1].best, null); assert.equal(cards[1].stars, 0);
  assert.equal(filterCards(cards, 'all').length, cards.length);
  assert.ok(filterCards(cards, 'race').every(c => c.kind === 'race'));
});

test('totals count flown missions and stars', () => {
  const t = hubTotals({ [MISSIONS[0].id]: { score: 500, stars: 3, completions: 1 } }, MISSIONS);
  assert.equal(t.completed, 1); assert.equal(t.stars, 3); assert.equal(t.maxStars, MISSIONS.length * 3);
});

test('a route is framed with room around it, at the picture shape, and lands inside the picture', () => {
  const pts = [[0, 0], [10000, 2000], [12000, -3000]];
  for (const aspect of [16 / 9, 1, .6]) {
    const f = routeFrame(pts, aspect), w = f[2] - f[0], h = f[3] - f[1];
    assert.ok(Math.abs(w / h - aspect) < 1e-9, 'shape');
    for (const [x, y] of routePixels(pts, f, 320, 320 / aspect)) { assert.ok(x > 0 && x < 320, 'x inside'); assert.ok(y > 0 && y < 320 / aspect, 'y inside'); }
  }
  const hover = routeFrame([[500, 500]], 16 / 9);
  assert.ok(hover[2] - hover[0] >= 5000, 'a hover still shows 5 km'); assert.equal((hover[0] + hover[2]) / 2, 500);
  assert.deepEqual(routePixels([[0, 0]], [-10, -10, 10, 10], 100, 100), [[50, 50]]);
  assert.deepEqual(routePixels([[-10, -10]], [-10, -10, 10, 10], 100, 100), [[0, 0]], 'north (z0) is the top row');
});

test('objectives fold gates and figures, and keep every other name', () => {
  const race = MISSIONS.find(m => m.kind === 'race'), lines = objectiveLines(race);
  const gates = race.objectives.filter(o => o.kind === 'gate').length;
  assert.ok(lines.some(l => l.text === `${gates} gates in order`));
  const aero = MISSIONS.find(m => m.kind === 'aerobatic');
  assert.match(objectiveLines(aero)[0].text, /^\d+ figures: /);
  const cargo = MISSIONS.find(m => m.kind === 'cargo');
  assert.deepEqual(objectiveLines(cargo).map(l => l.text), cargo.objectives.map(o => o.name));
  for (const m of MISSIONS) assert.ok(objectiveLines(m).length >= 1, `${m.id} has objectives`);
});

test('par times and grid steps', () => {
  assert.equal(parText(540), '9:00'); assert.equal(parText(75), '1:15'); assert.equal(parText(0), null); assert.equal(parText(undefined), null);
  assert.equal(stepIndex(0, -1, 5), 0); assert.equal(stepIndex(3, 3, 5), 4); assert.equal(stepIndex(2, 1, 5), 3); assert.equal(stepIndex(0, 1, 0), -1);
});

test('search matches every word, ignoring accents and case, across name, region, kind and aircraft', async () => {
  const { searchCards } = await import('../src/mission-hub-data.js');
  const cards = hubCards(MISSIONS, {});
  assert.equal(searchCards(cards, '  ').length, cards.length);
  const serein = searchCards(cards, 'SEREIN circuit');
  assert.ok(serein.length >= 1 && serein.every(c => /serein/i.test(`${c.name} ${c.tagline} ${c.region}`)));
  const accents = searchCards(cards, 'cote'), withAccent = searchCards(cards, 'côte');
  assert.deepEqual(accents.map(c => c.id), withAccent.map(c => c.id));
  assert.ok(searchCards(cards, 'race').every(c => c.kind === 'race' || /race/i.test(`${c.name} ${c.tagline} ${c.aircraft}`)));
  assert.equal(searchCards(cards, 'zzzz-nothing').length, 0);
});

test('sorts are stable and put the right missions first', async () => {
  const { sortCards, HUB_SORTS } = await import('../src/mission-hub-data.js');
  const cards = hubCards(MISSIONS, { [MISSIONS[0].id]: { score: 1, stars: 1, completions: 1 } });
  assert.deepEqual(sortCards(cards, 'catalog'), cards);
  assert.equal(sortCards(cards, 'unflown').at(-1).id, MISSIONS[0].id);
  const short = sortCards(cards, 'short').map(c => parseFloat(c.km) || 0);
  assert.deepEqual(short, [...short].sort((a, b) => a - b));
  const easy = sortCards(cards, 'easy');
  assert.ok(easy[0].difficulty <= easy.at(-1).difficulty);
  assert.ok(sortCards(cards, 'hard')[0].difficulty >= sortCards(cards, 'hard').at(-1).difficulty);
  const mine = sortCards(cards, 'aircraft', cards[5].aircraftId);
  assert.equal(mine[0].aircraftId, cards[5].aircraftId);
  assert.ok(HUB_SORTS.every(s => s.id && s.label));
  assert.equal(sortCards(cards, 'catalog').length, cards.length);
});

test('up next suggests unflown missions, the selected aircraft first, then the easiest, never lessons or charters', async () => {
  const { upNext } = await import('../src/mission-hub-data.js');
  const { charterBoard } = await import('../src/charters.js');
  const cards = [...hubCards(MISSIONS, {}), ...hubCards(charterBoard('2026-12-10').map(j => j.mission), {})];
  const mine = cards.find(c => c.kind === 'tour').aircraftId, next = upNext(cards, mine);
  assert.equal(next.length, 3);
  assert.equal(next[0].aircraftId, mine);
  assert.ok(next.every(c => c.kind !== 'lesson' && c.kind !== 'charter' && !c.best));
  const flown = Object.fromEntries(next.map(c => [c.id, { score: 1, stars: 1, completions: 1 }]));
  assert.ok(upNext(hubCards(MISSIONS, flown), mine).every(c => !(c.id in flown)), 'flown ones drop out');
  const easiest = upNext(cards, 'no-such-aircraft');
  assert.ok(easiest.every(c => c.difficulty === Math.min(...cards.filter(x => x.kind !== 'lesson' && x.kind !== 'charter').map(x => x.difficulty))));
  assert.deepEqual(upNext([], mine), []);
});
