import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { MISSIONS, MISSION_POOL, MISSION_KINDS, missionAvailability } from '../src/mission-catalog.js';
import { dayKey, dayNumber, keyOfDay, hashDay, dailyChallenge, normalizeDaily, loadDaily, saveDaily, recordDaily, streak, history, dailyView, WINDS, WEATHERS, DAILY_KEY, validDay } from '../src/daily-challenge.js';
import { dailyCardMarkup, dailyEntryText, dailySetupText, dailyResultView, historyMarkup } from '../src/daily-screens.js';

const days = (from, n) => Array.from({ length: n }, (_, i) => keyOfDay(dayNumber(from) + i));

test('the day key is the UTC day and the challenge is a pure function of it', () => {
  assert.equal(dayKey(new Date('2026-12-09T23:59:59Z')), '2026-12-09');
  assert.equal(dayKey(new Date('2026-12-10T00:00:01Z')), '2026-12-10');
  assert.ok(validDay('2026-12-09') && !validDay('2026-13-40') && !validDay('nope'));
  assert.equal(hashDay('2026-12-09'), hashDay('2026-12-09'));
  assert.notEqual(hashDay('2026-12-09'), hashDay('2026-12-10'));
  const a = dailyChallenge('2026-12-09'), b = dailyChallenge('2026-12-09');
  assert.equal(a.mission.id, b.mission.id); assert.equal(a.wind, b.wind); assert.equal(a.weather, b.weather);
  assert.equal(a.aircraft, a.mission.aircraft.recommended);
  assert.ok(WINDS.includes(a.wind) && WEATHERS.includes(a.weather));
  assert.match(a.title, /^Daily challenge · Wednesday 9 December$/);
});

test('the kinds take turns, every day is flyable in its aircraft, and rescues and aerobatics never get gusts', () => {
  const week = days('2026-12-07', 14).map(k => dailyChallenge(k));
  const kinds = Object.keys(MISSION_KINDS).filter(k => k !== 'lesson' && k !== 'charter');
  for (let i = 1; i < week.length; i++) assert.notEqual(week[i].kind, week[i - 1].kind, 'consecutive days differ in kind');
  assert.equal(new Set(week.slice(0, kinds.length).map(c => c.kind)).size, kinds.length, 'a full week covers every kind');
  for (const c of days('2026-01-01', 400).map(k => dailyChallenge(k))) {
    assert.ok(MISSIONS.includes(c.mission));
    assert.ok(missionAvailability(c.mission, FLEET[c.aircraft]).available, `${c.key} is flyable in ${c.aircraft}`);
    if (c.kind === 'rescue' || c.kind === 'aerobatic') assert.notEqual(c.wind, 'gusts');
  }
  const year = days('2026-01-01', 365).map(k => dailyChallenge(k));
  assert.ok(new Set(year.map(c => c.mission.id)).size >= MISSION_POOL.length - 2, 'a year reaches nearly every mission');
  assert.ok(new Set(year.map(c => c.wind)).size === 3 && new Set(year.map(c => c.weather)).size === 3);
});

test('records: every run counts, the best of the day stands, streaks and the week read right', () => {
  let r = recordDaily({}, '2026-12-09', 'race-azure-sprint', null);
  assert.deepEqual(r.records['2026-12-09'], { mission: 'race-azure-sprint', runs: 1, score: null, stars: 0, time: null });
  assert.ok(!r.improved && !r.first);
  r = recordDaily(r.records, '2026-12-09', 'race-azure-sprint', { score: 1100, stars: 2, time: 170 });
  assert.ok(r.improved && r.first && r.records['2026-12-09'].runs === 2 && r.records['2026-12-09'].score === 1100);
  r = recordDaily(r.records, '2026-12-09', 'race-azure-sprint', { score: 900, stars: 1, time: 200 });
  assert.ok(!r.improved && r.records['2026-12-09'].score === 1100 && r.records['2026-12-09'].stars === 2 && r.records['2026-12-09'].runs === 3);
  r = recordDaily(r.records, '2026-12-09', 'race-azure-sprint', { score: 1450, stars: 3, time: 150 });
  assert.ok(r.improved && !r.first && r.records['2026-12-09'].time === 150);
  assert.equal(recordDaily(r.records, 'bad', 'x').records['2026-12-09'].runs, 4, 'an invalid day changes nothing');
  let recs = {};
  for (const k of ['2026-12-05', '2026-12-06', '2026-12-07']) recs = recordDaily(recs, k, 'tour-lake-azure-loop', { score: 1200, stars: 2 }).records;
  assert.equal(streak(recs, '2026-12-07'), 3);
  assert.equal(streak(recs, '2026-12-08'), 3, 'today still open: the streak stands from yesterday');
  assert.equal(streak(recs, '2026-12-09'), 0, 'a day missed ends it');
  recs = recordDaily(recs, '2026-12-08', 'x', null).records;
  assert.equal(streak(recs, '2026-12-08'), 3, 'a run without a completion keeps today open');
  const h = history(recs, '2026-12-08');
  assert.equal(h.length, 7); assert.equal(h[6].key, '2026-12-08'); assert.ok(h[6].today && h[6].stars === null && h[6].runs === 1);
  assert.deepEqual(h.slice(3, 6).map(d => d.stars), [2, 2, 2]); assert.equal(h[0].stars, null);
});

test('records survive storage and drop malformed days; the view sums today up', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const recs = recordDaily({}, '2026-12-09', 'race-azure-sprint', { score: 1300, stars: 2, time: 160 }).records;
  assert.ok(saveDaily(recs, storage)); assert.deepEqual(loadDaily(storage), recs); assert.equal(DAILY_KEY, 'aeronaut-daily');
  assert.deepEqual(normalizeDaily({ 'nope': { runs: 1 }, '2026-12-09': { runs: 1, score: 9999, stars: 1 }, '2026-12-08': { runs: 'x' }, '2026-12-07': { runs: 2, score: null, mission: 'bogus' } }), { '2026-12-07': { mission: null, runs: 2, score: null, stars: 0, time: null } });
  assert.deepEqual(loadDaily({ getItem: () => '{' }), {});
  const v = dailyView(recs, '2026-12-09');
  assert.equal(v.key, '2026-12-09'); assert.deepEqual(v.best, { score: 1300, stars: 2, time: 160 }); assert.equal(v.runs, 1); assert.equal(v.streak, 1); assert.equal(v.completedDays, 1);
  assert.equal(dailyView({}, '2026-12-09').best, null);
});

test('the screens name the mission, the setup, the week and the result', () => {
  const v = dailyView(recordDaily({}, '2026-12-09', 'x', { score: 1200, stars: 2, time: 100 }).records, '2026-12-09');
  const card = dailyCardMarkup(v, { typeId: 'jet', compact: true });
  assert.ok(card.includes('id="start-daily"') && card.includes(v.mission.name) && card.includes('Fly it again') && card.includes('1,200'));
  assert.ok(dailyCardMarkup(v, { compact: false }).includes('midnight UTC'));
  assert.ok(dailyCardMarkup(dailyView({}, '2026-12-09')).includes("Fly today's challenge"));
  assert.equal(dailyEntryText(v), `Today's challenge · ${v.mission.name}`);
  assert.ok(dailySetupText(v).includes(FLEET[v.aircraft].name));
  assert.ok(historyMarkup(v).includes('class="today done"') || historyMarkup(v).includes('today done'));
  assert.equal(dailyResultView(v, { improved: true, first: true }).status, 'Daily challenge · completed');
  assert.match(dailyResultView(v, { improved: false }).text, /Today's best 1,200 in 1 run; streak 1 day\./);
});
