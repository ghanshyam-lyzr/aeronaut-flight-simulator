import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { missionById } from '../src/mission-catalog.js';
import { MissionRun, TRACK_STEP, TRACK_POINTS } from '../src/mission.js';
import { normalizeCareer } from '../src/career.js';
import { resultCardInfo, drawResultCard, resultCardFileName, resultShareText, RESULT_CARD } from '../src/result-card.js';

/** A 2D context that records what is written and drawn, for a card drawn without a browser. */
function fakeContext() {
  const log = { texts: [], images: 0, arcs: 0, paths: 0 }, ctx = {
    fillText: t => log.texts.push(String(t)), measureText: t => ({ width: String(t).length * 9 }), drawImage: () => log.images++, arc: () => log.arcs++, stroke: () => log.paths++,
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  for (const k of ['save', 'restore', 'fillRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'fill', 'translate', 'scale']) ctx[k] = () => {};
  return { ctx, log };
}
function run(id, type = 'trainer') {
  const mission = missionById(id), flight = new FlightController(groundHeight, type), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (p, seconds = 1, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, m, s, fly };
}

test('the run keeps the flown track, a point every TRACK_STEP metres, thinned past TRACK_POINTS, and reports its length', () => {
  const { m, s, fly } = run('tour-lake-azure-loop');
  fly(null, 1); assert.equal(m.track.length, 1, 'the start is the first point');
  fly({ x: s.position.x + TRACK_STEP / 2, y: s.position.y, z: s.position.z }, 1); assert.equal(m.track.length, 1, 'a short move adds nothing');
  fly({ x: s.position.x + TRACK_STEP, y: s.position.y, z: s.position.z }, 1); assert.equal(m.track.length, 2);
  for (let i = 0; i < TRACK_POINTS + 10; i++) fly({ x: s.position.x, y: s.position.y, z: s.position.z - TRACK_STEP }, 0.2);
  assert.ok(m.track.length > TRACK_POINTS / 2 && m.track.length <= TRACK_POINTS + 1, `${m.track.length} points`);
  assert.equal(m.snapshot().track, m.track.length);
  m.cancel(); assert.equal(m.track.length, 0);
});

test('a completed mission card says the verdict, the score with its stars, the readings, the pay and the pilot, and marks the objectives flown', () => {
  const { m, mission } = run('tour-lake-azure-loop');
  m.track = [{ x: 0, z: 6500 }, { x: -2100, z: -4300 }, { x: -200, z: -7200 }]; m.next = 3; m.elapsed = 500; m.touchdown = { sink: 0.5, cross: 1, alignment: 0, halfWidth: 22 }; m.complete();
  const career = normalizeCareer({ name: 'Ada', balance: 20000 });
  const info = resultCardInfo(m, FLEET.trainer, { settlement: { pay: 5500, familiarisation: false, homeBonus: true }, career, progress: {}, date: new Date('2026-12-10T12:00:00Z') });
  assert.ok(info.done && /^Mission complete/.test(info.verdict) && info.name === mission.name && info.score === m.result.score && info.stars === m.result.stars);
  assert.equal(info.subtitle, 'Sightseeing tour  ·  Easy  ·  Alpine Valley'); assert.equal(info.destination, 'Alpine Field'); assert.equal(info.aircraft, FLEET.trainer.name);
  assert.deepEqual(info.metrics.map(x => x.label), ['Time', 'Precision', 'Penalties', 'Pay']);
  assert.equal(info.metrics[3].value, '+ ₣ 5,500'); assert.equal(info.metrics[3].unit, 'home +10%');
  assert.equal(info.pilot, 'Ada'); assert.match(info.rank, /\w/); assert.match(info.kicker, /AERONAUT   ·   10 DECEMBER 2026/);
  assert.equal(info.marks.length, 4); assert.ok(info.marks.slice(0, 3).every(k => k.done) && info.marks[3].done && info.marks[3].last, 'the landing is the last mark');
  assert.equal(info.route.length, 3);
  assert.equal(resultCardFileName(info), `aeronaut-tour-lake-azure-loop-${m.result.score}-2026-12-10.png`);
  assert.match(resultShareText(info), new RegExp(`^Lake Azure loop in Aeronaut: ${m.result.score.toLocaleString('en')} points ★+☆* in the ${FLEET.trainer.name}\\.`));
  const { ctx, log } = fakeContext();
  drawResultCard(ctx, RESULT_CARD.width, RESULT_CARD.height, info, { width: 1280, height: 720 });
  assert.equal(log.images, 1, 'the frame is drawn under the card');
  for (const t of [mission.name, m.result.score.toLocaleString('en'), info.verdict.toUpperCase(), 'POINTS', 'TIME', 'PAY', '+ ₣ 5,500', `Ada  ·  ${info.rank}  ·  ${FLEET.trainer.name}`, '4 of 4 objectives  ·  the track flown']) assert.ok(log.texts.includes(t), t);
  assert.ok(log.arcs >= 6, 'the route ends and the objective rings');
});

test('a mission that ended says why, counts the objectives, and draws without a frame; lessons and the daily challenge are named', () => {
  const { m } = run('tour-lake-azure-loop');
  m.next = 1; m.elapsed = 130; m.fail('Flew into terrain');
  const info = resultCardInfo(m, FLEET.trainer, { date: new Date('2026-12-10T12:00:00Z') });
  assert.ok(!info.done && info.verdict === 'Mission ended' && info.score === null && info.stars === 0 && info.headline === 'Flew into terrain');
  assert.deepEqual(info.metrics[0], { label: 'Objectives', value: '1', unit: 'of 4' });
  assert.equal(info.pilot, normalizeCareer({}).name);
  assert.equal(resultCardFileName(info), 'aeronaut-tour-lake-azure-loop-2026-12-10.png');
  assert.match(resultShareText(info), /flew into terrain in the .*, 1 of 4 flown\.$/);
  const { ctx, log } = fakeContext();
  drawResultCard(ctx, 600, 338, info, null);
  assert.equal(log.images, 0); assert.ok(log.texts.includes('MISSION ENDED') && log.texts.includes('Flew into terrain') && log.texts.includes('1 of 4 objectives'));
  const lesson = run('lesson-2-straight-and-level'); lesson.m.elapsed = 100; lesson.m.complete();
  assert.match(resultCardInfo(lesson.m, FLEET.trainer).verdict, /^Lesson passed · (pass|merit|distinction)$/);
  const daily = run('race-azure-sprint'); daily.m.elapsed = 100; daily.m.complete();
  const d = resultCardInfo(daily.m, FLEET.trainer, { daily: true }); assert.equal(d.verdict, 'Daily challenge flown'); assert.match(d.kicker, /DAILY CHALLENGE$/);
  const unpaid = resultCardInfo(daily.m, FLEET.trainer, { settlement: { pay: 0, familiarisation: true } });
  assert.equal(unpaid.metrics.find(x => x.label === 'Pay').value, 'unpaid');
});
