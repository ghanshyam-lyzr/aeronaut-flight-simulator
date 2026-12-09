import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { MISSIONS, MISSION_POOL, missionById } from '../src/mission-catalog.js';
import { MissionRun } from '../src/mission.js';
import { recordMission } from '../src/mission-progress.js';
import { ratingsFor } from '../src/career.js';
import { missionCardView, missionBriefMarkup, missionResultView } from '../src/mission-screens.js';
import { LESSONS, lessonStatus, isLocked, nextLesson, schoolSummary, graduated, schoolCardMarkup, schoolScreenMarkup } from '../src/flight-school.js';

const done = ids => Object.fromEntries(ids.map(id => [id, { score: 1200, stars: 2, completions: 1, time: 100, date: '2026-12-09T10:00:00Z' }]));
function run(missionId) {
  const mission = missionById(missionId), flight = new FlightController(groundHeight, 'trainer'), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (p, seconds = 0.1, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, flight, m, s, fly };
}

test('twelve lessons in order, in the trainer (the last in the helicopter), each a mission with objectives, never in the daily pool', () => {
  assert.equal(LESSONS.length, 12);
  LESSONS.forEach((m, i) => { assert.equal(m.lesson, i + 1); assert.equal(m.kind, 'lesson'); assert.equal(m.aircraft.recommended, m.lesson === 12 ? 'helicopter' : 'trainer'); assert.ok(m.objectives.length >= 1 && m.briefing.length === 2); });
  assert.ok(MISSION_POOL.every(m => m.kind !== 'lesson') && MISSION_POOL.length === MISSIONS.length - 12);
  assert.equal(missionById('lesson-9-crosswind-landing').wind, 'gusts');
  assert.deepEqual([...missionById('lesson-10-engine-failure').failures], ['engine']);
  assert.equal(missionById('lesson-11-imc-approach').start.kind, 'imc');
  assert.equal(missionById('lesson-12-hover-school').start.kind, 'hover');
  assert.equal(LESSONS[0].start.kind, 'stand');
  const kinds = new Set(LESSONS.flatMap(m => m.objectives.map(o => o.kind)));
  for (const k of ['clearance', 'takeoff', 'altitude', 'steady', 'turn', 'descend', 'waypoint', 'land', 'slow']) assert.ok(kinds.has(k), k);
});

test('lessons unlock one at a time, the next is named, and passing them all graduates the pilot with a rating', () => {
  let status = lessonStatus({});
  assert.ok(status[0].next && !status[0].locked && status[1].locked && status[7].locked);
  assert.equal(nextLesson({}).lesson, 1); assert.ok(isLocked(LESSONS[2], {}));
  status = lessonStatus(done([LESSONS[0].id, LESSONS[1].id]));
  assert.ok(status[0].passed && status[1].passed && status[2].next && !status[2].locked && status[3].locked);
  assert.equal(nextLesson(done([LESSONS[0].id, LESSONS[1].id])).lesson, 3);
  const all = done(LESSONS.map(m => m.id)), sum = schoolSummary(all);
  assert.ok(sum.graduated && graduated(all) && sum.passed === 12 && sum.next === null && sum.stars === 24);
  assert.equal(ratingsFor(all).find(r => r.id === 'graduate').earned, true);
  assert.equal(ratingsFor(done([LESSONS[0].id])).find(r => r.id === 'graduate').earned, false);
  assert.equal(schoolSummary({}).passed, 0);
});

test('the school screen and card name every lesson, lock the ones ahead and show the grades', () => {
  const html = schoolScreenMarkup(done([LESSONS[0].id]), { typeId: 'bush' });
  for (const m of LESSONS) assert.ok(html.includes(`data-mission="${m.id}"`), m.id);
  assert.ok(html.includes('class="lesson passed"') && html.includes('class="lesson next"') && html.includes('class="lesson locked"') && html.includes('Pass lesson 2 first'));
  assert.ok(html.includes('1 <small>of 12') && html.includes('Student'));
  assert.ok(schoolScreenMarkup(done(LESSONS.map(m => m.id))).includes('Graduated'));
  assert.match(schoolCardMarkup({}), /0 of 12 lessons passed/); assert.match(schoolCardMarkup({}), /Next: lesson 1, Taxi and take-off/);
  assert.match(schoolCardMarkup(done(LESSONS.map(m => m.id))), /Graduated/);
  const brief = missionBriefMarkup({ mission: LESSONS[0], type: FLEET.trainer, progress: {}, availability: { available: true, reason: '' } });
  assert.ok(brief.includes('Call Ground for taxi: press x when the transmit row appears.') && brief.includes('id="start-mission"'));
});

test('clearance objectives read the radio context; steady, turn, descend and slow flight are judged from the state', () => {
  // Lesson 1: the radio's flags, then take-off and the climb.
  const one = run('lesson-1-taxi-and-take-off');
  assert.ok(one.s.grounded && one.m.next === 0);
  one.fly(null, 1); assert.equal(one.m.next, 0, 'nothing without the flag');
  one.m.setContext({ taxiCleared: true }); one.fly(null, 1); assert.equal(one.m.next, 1);
  assert.equal(one.m.guidance(one.s).kind, 'clearance'); assert.equal(one.m.guidance(one.s).given, false);
  one.m.setContext({ taxiCleared: true, atHold: true, clearedTakeoff: true }); one.fly(null, 1); one.fly(null, 1);
  assert.equal(one.m.next, 3);
  const card = missionCardView(one.m, one.m.guidance(one.s), one.s);
  assert.match(card.cue, /Full power/);
  // Lesson 2: steady flight resets when height or heading drift, and completes after the seconds in the band.
  const two = run('lesson-2-straight-and-level');
  const y = two.s.position.y;
  two.fly(null, 10); assert.ok(two.m.progress.held > 9.9);
  two.fly({ x: two.s.position.x, y: y + 50, z: two.s.position.z }, 1);
  assert.equal(two.m.progress.resets, 1); assert.ok(two.m.progress.held < 1); assert.equal(two.m.event.type, 'reset');
  two.fly(null, 41); assert.equal(two.m.next, 1, 'forty steady seconds pass the first spell');
  const g = two.m.guidance(two.s); assert.equal(g.kind, 'steady'); assert.equal(g.seconds, 40);
  two.fly(null, 41); assert.equal(two.m.status, 'complete');
  // Lesson 3: a turn counts heading while banked the right way; the wrong bank for two seconds starts over.
  const three = run('lesson-3-turns');
  const step = (bank, dh, n, dt = 0.5) => { for (let i = 0; i < n; i++) { three.s.heading = (three.s.heading + dh + 2 * Math.PI) % (2 * Math.PI); three.fly(null, dt, { bank }); } };
  step(-0.5, -0.1, 10); assert.ok(three.m.progress.turned > 50 && three.m.progress.turned < 60, `${three.m.progress.turned}° turned`);
  step(0.5, 0.1, 6); assert.equal(three.m.progress.turned, 0, 'the wrong bank for 3 s starts the turn again');
  step(-0.5, -0.1, 70); assert.equal(three.m.next, 1, 'a full left turn');
  step(0.5, 0.1, 70); assert.equal(three.m.next, 2, 'then a full right turn');
  // Lesson 4: descend objective; lesson 7: slow flight needs the speed under the limit without a stall.
  const four = run('lesson-4-climb-and-descend');
  four.fly({ x: 0, y: 1250, z: 3000 }, 1); assert.equal(four.m.next, 1);
  four.fly(null, 21); assert.equal(four.m.next, 2);
  four.fly({ x: 0, y: 790, z: 3000 }, 1); assert.equal(four.m.next, 3);
  const seven = run('lesson-7-slow-flight');
  seven.fly(null, 5, { airspeed: 40, speed: 40 }); assert.equal(seven.m.progress.held, 0);
  seven.fly(null, 10, { airspeed: 25, speed: 25 }); assert.ok(seven.m.progress.held > 9.9);
  seven.fly(null, 1, { stalled: true }); assert.equal(seven.m.progress.held, 0, 'a stall starts the slow spell again');
  seven.fly(null, 31, { stalled: false }); assert.equal(seven.m.next, 1);
  // Lesson 5's circuit beacons sit west of runway 36, and lesson 8 lands at Serein Lakeside.
  const five = missionById('lesson-5-the-circuit'), downwind = five.objectives[2];
  assert.ok(downwind.x < 900 - 800, 'downwind is west of the field');
  assert.equal(missionById('lesson-8-navigation').objectives.at(-1).airport, 'serein-lakeside');
});

test('recording a lesson unlocks the next one', () => {
  const p = recordMission({}, LESSONS[0].id, { score: 1000, stars: 1, time: 200 }).progress;
  assert.ok(!isLocked(LESSONS[1], p) && isLocked(LESSONS[2], p));
});

test('the run keeps a report per objective for the debrief: time taken, restarts, and the one that failed', () => {
  const two = run('lesson-2-straight-and-level');
  two.fly(null, 5); two.fly({ x: two.s.position.x, y: two.s.position.y + 60, z: two.s.position.z }, 1); two.fly(null, 41);
  assert.equal(two.m.report.length, 1); assert.equal(two.m.report[0].resets, 1); assert.ok(two.m.report[0].time > 40 && !two.m.report[0].failed);
  two.fly(null, 1, { crashed: true, crashReason: 'Flew into terrain' });
  assert.equal(two.m.report.length, 2); assert.ok(two.m.report[1].failed && two.m.report[1].reason === 'Flew into terrain');
  const view = missionResultView(two.m, FLEET.trainer, {});
  assert.equal(view.debrief.length, 2); assert.equal(view.debrief[0].note, '1 restart'); assert.equal(view.debrief[1].note, 'Flew into terrain');
  assert.equal(view.status, 'Lesson not passed'); assert.equal(view.retryLabel, 'Fly the lesson again');
  assert.ok(two.m.snapshot().report.length === 2);
  const one = run('lesson-1-taxi-and-take-off'); one.m.setContext({ taxiCleared: true, atHold: true, clearedTakeoff: true }); one.fly(null, 1); one.fly(null, 1); one.fly(null, 1);
  one.m.elapsed = 100; one.m.complete();
  const passed = missionResultView(one.m, FLEET.trainer, {});
  assert.match(passed.status, /^Lesson passed · (pass|merit|distinction)$/); assert.equal(passed.next.label, 'Lesson 2 · Straight and level');
});
