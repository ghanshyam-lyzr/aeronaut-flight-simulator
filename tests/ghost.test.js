import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { groundHeight } from '../src/world.js';
import { missionById } from '../src/mission-catalog.js';
import { MissionRun } from '../src/mission.js';
import { GHOST, GHOSTS_KEY, GhostTrace, ghostAt, makeGhost, normalizeGhosts, loadGhosts, saveGhosts, recordGhost, ghostStatus, ghostLine, ghostReading, ghostBriefLine, splitText } from '../src/ghost.js';

function run(id, type = 'racer') {
  const mission = missionById(id), flight = new FlightController(groundHeight, type), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (p, seconds = 0.5, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, m, s, fly };
}
const memory = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), map }; };

test('the trace samples twice a second, rounds, thins past the cap, and interpolates position and attitude between samples', () => {
  const tr = new GhostTrace(), state = { position: { x: 0, y: 100, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, grounded: false };
  assert.ok(tr.record(0, state)); assert.ok(!tr.record(0.2, state), 'too soon'); state.position.x = 100; assert.ok(tr.record(0.5, state));
  assert.deepEqual(tr.samples[1], [0.5, 100, 100, 0, 0, 0, 0, 1, 0]); assert.equal(tr.duration, 0.5);
  const at = ghostAt(tr.samples, 0.25); assert.equal(at.x, 50); assert.equal(at.y, 100); assert.ok(!at.ended);
  assert.equal(ghostAt(tr.samples, -1).x, 0); assert.ok(ghostAt(tr.samples, 9).ended && ghostAt(tr.samples, 9).x === 100);
  state.quaternion = { x: 0, y: 1, z: 0, w: 0 }; state.grounded = true; tr.record(1, state);
  const mid = ghostAt(tr.samples, 0.75); assert.ok(Math.abs(Math.hypot(mid.qx, mid.qy, mid.qz, mid.qw) - 1) < 1e-9, 'unit quaternion'); assert.ok(mid.qy > 0.7 && mid.qw > 0.7);
  assert.equal(ghostAt(tr.samples, 0.9).grounded, true); assert.equal(ghostAt(tr.samples, 0.6).grounded, false);
  for (let i = 0; i < GHOST.maxSamples + 5; i++) tr.record(2 + i * 0.5, state);
  assert.ok(tr.samples.length <= GHOST.maxSamples && tr.interval === 1, `${tr.samples.length} samples at ${tr.interval} s`);
  assert.equal(ghostAt([], 1), null);
});

test('a mission run records its trace; a completed run makes a ghost with its splits, kept only when it beats the mission\'s ghost', () => {
  const { m, s, fly } = run('race-azure-sprint');
  for (let i = 0; i < 10; i++) fly({ x: s.position.x, y: s.position.y, z: s.position.z - 100 }, 0.5);
  assert.ok(m.trace.samples.length >= 9 && m.snapshot().trace === m.trace.samples.length);
  assert.equal(makeGhost(m, 'racer'), null, 'not until it is complete');
  m.splits = [10, 20]; m.elapsed = 140; m.complete();
  const g = makeGhost(m, 'racer', new Date('2026-12-10T12:00:00Z'));
  assert.equal(g.mission, 'race-azure-sprint'); assert.equal(g.aircraft, 'racer'); assert.equal(g.score, m.result.score); assert.deepEqual(g.splits, [10, 20]); assert.ok(g.samples.length >= 9);
  let r = recordGhost({}, g); assert.ok(r.replaced && r.ghosts['race-azure-sprint'] === g);
  const worse = { ...g, score: g.score - 100, date: '2026-12-11T00:00:00Z' };
  r = recordGhost(r.ghosts, worse); assert.ok(!r.replaced && r.ghosts['race-azure-sprint'] === g, 'a lower score keeps the ghost');
  const faster = { ...g, time: g.time - 5 }; r = recordGhost(r.ghosts, faster); assert.ok(r.replaced && r.ghosts['race-azure-sprint'].time === faster.time, 'the same score, faster, replaces it');
  let ghosts = {}; for (let i = 0; i < GHOST.keep + 3; i++) { const id = ['race-azure-sprint', 'race-serein-circuit', 'tour-lake-azure-loop'][i % 3]; ghosts = recordGhost(ghosts, { ...g, mission: id, score: 100 + i, date: new Date(2026, 0, i + 1).toISOString() }).ghosts; }
  assert.ok(Object.keys(ghosts).length <= GHOST.keep);
  m.cancel(); assert.equal(m.trace.samples.length, 0);
});

test('ghosts survive a round trip through storage, and malformed ones are dropped', () => {
  const { m } = run('race-azure-sprint'); m.trace.record(0, { position: { x: 1, y: 2, z: 3 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }); m.trace.record(1, { position: { x: 4, y: 5, z: 6 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } });
  m.splits = [1]; m.elapsed = 100; m.complete();
  const g = makeGhost(m, 'racer'), store = memory();
  assert.ok(saveGhosts({ [g.mission]: g }, store)); assert.ok(store.map.has(GHOSTS_KEY));
  assert.deepEqual(loadGhosts(store)[g.mission].samples, g.samples);
  assert.deepEqual(normalizeGhosts({ nope: g, [g.mission]: { ...g, samples: [[1, 2]] } }), {});
  assert.deepEqual(normalizeGhosts({ [g.mission]: { ...g, samples: [g.samples[1], g.samples[0]] } }), {}, 'unsorted samples are dropped');
  assert.deepEqual(normalizeGhosts([g]), {}); assert.deepEqual(loadGhosts(null), {}); assert.equal(saveGhosts({}, null), false);
});

test('the status against the ghost: ahead or behind by objective, by distance to the same objective, the split at the last one, and the words', () => {
  const { m, s, fly, mission } = run('race-azure-sprint');
  const gate = mission.objectives[0], start = { x: s.position.x, y: s.position.y, z: s.position.z };
  // A ghost that flies straight to gate 1 in 10 s and reaches it (split at 10 s), then on to gate 2 by 20 s.
  const samples = []; for (let t = 0; t <= 20; t += 0.5) { const k = Math.min(1, t / 10), k2 = Math.max(0, (t - 10) / 10), g2 = mission.objectives[1]; samples.push([t, k < 1 ? start.x + (gate.x - start.x) * k : gate.x + (g2.x - gate.x) * k2, gate.y, k < 1 ? start.z + (gate.z - start.z) * k : gate.z + (g2.z - gate.z) * k2, 0, 0, 0, 1, 0]); }
  const ghost = { v: 1, mission: mission.id, aircraft: 'racer', score: 1300, time: 120, stars: 2, date: '2026-12-10T00:00:00Z', splits: [10, 20], samples };
  m.ghost = ghost;
  assert.equal(ghostStatus(ghost, new MissionRun(), null), null, 'nothing without a run');
  fly(null, 0.5);
  let st = ghostStatus(ghost, m, { x: gate.x, z: gate.z });
  assert.ok(st.ghostNext === 0 && st.gap !== null && st.split === null && st.time === 120);
  assert.match(ghostLine(st), /^Best 2:00\.0 · /);
  // Stand still for 5 s: the ghost pulls ahead on distance to the gate.
  fly(null, 5); st = ghostStatus(ghost, m, { x: gate.x, z: gate.z }); assert.equal(st.ahead, true); assert.ok(st.gap > 100); assert.match(ghostLine(st), /your best run is \d[\d,]* m ahead$/);
  assert.match(ghostReading(st), /^\d+ m ahead$/); assert.equal(ghostReading(null), '');
  // 11 s in: the ghost is on gate 2, we are still on gate 1.
  fly(null, 6); st = ghostStatus(ghost, m, null); assert.equal(st.ghostNext, 1); assert.equal(st.ahead, true); assert.equal(st.gap, null); assert.match(ghostLine(st), /your best run is ahead$/);
  // Pass gate 1 at 12 s: the split is +2.0 s.
  m.splits = [12]; m.next = 1; st = ghostStatus(ghost, m, null); assert.ok(Math.abs(st.split - 2) < 1e-9); assert.equal(st.ghostNext, 1);
  assert.equal(st.ahead, null); assert.match(ghostLine(st), /\+2\.0 s at the last objective$/);
  // After the ghost's run ends it reads so.
  m.elapsed = 30; st = ghostStatus(ghost, m, null); assert.ok(st.at.ended && st.ahead === true); assert.match(ghostLine(st), /has finished$/);
  assert.equal(ghostReading(st), 'finished'); m.elapsed = 12.5; assert.equal(ghostReading(ghostStatus(ghost, m, null)), '+2.0 s');
  assert.equal(splitText(-1.26), '−1.3 s'); assert.equal(splitText(0), '−0.0 s'); assert.equal(splitText(-185.7), '−3:05.7'); assert.equal(ghostLine(null), '');
  assert.match(ghostBriefLine(ghost), /^Your best run flies with you: 1,300 points in 2:00\.0, as a ghost/); assert.match(ghostBriefLine(null), /^No ghost yet/);
});
