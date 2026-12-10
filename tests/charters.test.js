import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { airportById, suitability } from '../src/airports.js';
import { MISSIONS, MISSION_KINDS, missionById, registerMissions, registeredMissions, missionDestination, buildCharter } from '../src/mission-catalog.js';
import { MissionRun } from '../src/mission.js';
import { payFor, maxPay } from '../src/career.js';
import { payloadFor } from '../src/payload.js';
import { missionBriefMarkup } from '../src/mission-screens.js';
import { CHARTERS, charterBoard, charterBoardMarkup, normalizeCharters, loadCharters, saveCharters, recordCharter, isCharter, dayKey } from '../src/charters.js';

const memory = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), map }; };

test('a day has six charters between different fields, the same for everyone, each a mission its aircraft can fly end to end', () => {
  const day = '2026-12-10', board = charterBoard(day, { home: 'alpine-field' });
  assert.equal(board.length, CHARTERS.jobs); assert.deepEqual(charterBoard(day, { home: 'alpine-field' }).map(j => j.id), board.map(j => j.id), 'deterministic');
  assert.notDeepEqual(charterBoard('2026-12-11', { home: 'alpine-field' }).map(j => j.to), board.map(j => j.to), 'another day, other jobs');
  assert.ok(board.slice(0, 2).every(j => j.from === 'alpine-field'), 'the first two leave from home');
  for (const j of board) {
    const m = j.mission, a = airportById(j.from), b = airportById(j.to);
    assert.ok(a && b && a.id !== b.id && j.distance >= CHARTERS.minDistance, j.id);
    assert.ok(suitability(a, j.aircraft).rating !== 'unsuitable' && suitability(b, j.aircraft).rating !== 'unsuitable', `${j.id}: ${j.aircraft} fits both ends`);
    assert.equal(m.kind, 'charter'); assert.equal(m.start.kind, 'runway'); assert.equal(m.start.airport, j.from); assert.equal(m.objectives[0].kind, 'takeoff'); assert.equal(m.objectives.at(-1).kind, 'land'); assert.equal(m.objectives.at(-1).airport, j.to);
    assert.equal(missionDestination(m).id, j.to); assert.ok(m.pay === j.pay && j.pay >= CHARTERS.base && m.par > 100 && m.limits.time === m.par * 3);
    assert.ok(['cargo', 'passengers'].includes(j.load.kind)); if (j.load.kind === 'passengers') assert.notEqual(j.aircraft, 'cargo', 'no passengers in the freighter');
    if (j.distance > 14000) { const w = m.objectives[1]; assert.equal(w.kind, 'waypoint'); assert.ok(w.y > groundHeight(w.x, w.z) + 300, 'the halfway beacon clears the ground'); }
    assert.ok(m.name.includes(' to ') && m.briefing.length === 2 && m.tagline.includes(a.name));
    const p = payloadFor(m); assert.equal(p.kind, j.load.kind); if (p.kind === 'cargo') assert.equal(p.title, j.load.title); else assert.equal(p.count, j.load.count);
    assert.equal(maxPay(m), Math.round(j.pay / 100) * 100); assert.ok(payFor(m, { score: 750 }) < maxPay(m));
  }
  assert.ok(MISSION_KINDS.charter && !MISSIONS.some(m => m.kind === 'charter'), 'charters are never in the catalog');
  assert.equal(buildCharter({ id: 'x', from: 'nowhere', to: 'alpine-field', aircraft: 'trainer', par: 100, pay: 1000 }), null);
});

test('registered charters are found by id, brief and start like any mission, and record on the day\'s board', () => {
  const board = charterBoard('2026-12-10', { home: 'alpine-field' }), job = board[0];
  assert.equal(missionById(job.id), null, 'not until registered');
  registerMissions(board.map(j => j.mission)); assert.equal(missionById(job.id), job.mission); assert.ok(registeredMissions().length >= board.length);
  const html = missionBriefMarkup({ mission: job.mission, type: FLEET[job.aircraft], progress: {}, availability: { available: true, reason: '' } });
  assert.ok(html.includes('Charter') && html.includes(`data-mission="${job.id}"`));
  const flight = new FlightController(groundHeight, job.aircraft), m = new MissionRun(); assert.ok(m.start(flight, job.mission)); assert.equal(m.status, 'flying'); assert.equal(m.total, job.mission.objectives.length);
  const store = memory(); let state = loadCharters(store, '2026-12-10'); assert.deepEqual(state, { day: '2026-12-10', flown: {} });
  state = recordCharter(state, job.id, { score: 1200, stars: 2 }, 3100); assert.deepEqual(state.flown[job.id], { score: 1200, stars: 2, pay: 3100 });
  state = recordCharter(state, job.id, { score: 900, stars: 1 }, 2000); assert.equal(state.flown[job.id].score, 1200, 'the better score stays');
  state = recordCharter(state, 'charter-2026-12-09-1', { score: 1200, stars: 2 }, 0); assert.equal(Object.keys(state.flown).length, 1, 'yesterday\'s job is not today\'s');
  assert.ok(saveCharters(state, store)); assert.deepEqual(loadCharters(store, '2026-12-10'), state); assert.deepEqual(loadCharters(store, '2026-12-11').flown, {}, 'a new day starts clean');
  assert.deepEqual(normalizeCharters({ day: '2026-12-10', flown: { [job.id]: { score: 'x' }, nope: { score: 1 } } }, '2026-12-10').flown, {});
  assert.ok(isCharter(job.id) && !isCharter('race-azure-sprint')); assert.match(dayKey(new Date('2026-12-10T23:00:00Z')), /^2026-12-10$/);
  const markup = charterBoardMarkup(board, state, { typeId: job.aircraft, owned: [] });
  assert.ok(markup.includes('Charter board') && board.every(j => markup.includes(`data-mission="${j.id}"`)) && markup.includes('1 of 6 flown today') && markup.includes('class="charter done'));
  assert.equal(charterBoardMarkup([], state), '');
});
