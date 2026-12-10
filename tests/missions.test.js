import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { inWorld } from '../src/regions.js';
import { AIRPORTS, airportById, suitability } from '../src/airports.js';
import { runwayPoint, runwayCoordinates } from '../src/airfield.js';
import { MISSIONS, MISSION_KINDS, missionById, missionAvailability, missionDestination, missionLength } from '../src/mission-catalog.js';
import { MissionRun, scoreRun, FIGURES, SCORING } from '../src/mission.js';
import { Activities } from '../src/activities.js';
import { LandingMission } from '../src/landing-mission.js';
import { CheckpointCourse } from '../src/checkpoint-course.js';
import { normalizeProgress, recordMission, missionTotals, loadProgress, saveProgress, MISSIONS_KEY } from '../src/mission-progress.js';
import { missionsScreenMarkup, missionBriefMarkup, missionCardView, missionResultView } from '../src/mission-screens.js';

const surface = (x, z) => Math.max(10, groundHeight(x, z));
const positioned = o => Number.isFinite(o.x) && Number.isFinite(o.z);

/** A run in `id` whose aircraft is moved by hand: `fly(point, seconds)` is one physics slice ending at `point`. */
function run(missionId, aircraft) {
  const mission = missionById(missionId), flight = new FlightController(groundHeight, aircraft ?? mission.aircraft.recommended), m = new MissionRun(), s = flight.state;
  const started = m.start(flight, mission);
  const fly = (p, seconds = 0.1, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, flight, m, s, fly, started };
}

test('the catalog holds more than twenty missions of six kinds, each complete and inside the world', () => {
  assert.ok(MISSIONS.length >= 20, `${MISSIONS.length} missions`);
  assert.equal(new Set(MISSIONS.map(m => m.id)).size, MISSIONS.length, 'unique ids');
  for (const kind of Object.keys(MISSION_KINDS)) if (kind !== 'charter') assert.ok(MISSIONS.some(m => m.kind === kind), `${kind} has missions`);
  for (const m of MISSIONS) {
    assert.ok(m.name && m.tagline && m.briefing.length >= 1 && m.par > 0 && [1, 2, 3].includes(m.difficulty), m.id);
    assert.ok(Object.hasOwn(FLEET, m.aircraft.recommended), `${m.id} recommends a fleet aircraft`);
    assert.ok(missionAvailability(m, FLEET[m.aircraft.recommended]).available, `${m.id} is flyable in its recommended aircraft`);
    assert.ok(m.objectives.length >= 1 && m.objectives.every((o, i) => o.index === i), `${m.id} objectives are indexed`);
    for (const o of m.objectives) {
      if (positioned(o)) assert.ok(inWorld(o.x, o.z, 500), `${m.id} ${o.name} is in the world`);
      if (o.kind === 'land') assert.ok(airportById(o.airport), `${m.id} lands at a known field`);
      if (o.kind === 'waypoint' || o.kind === 'gate') assert.ok(o.y - surface(o.x, o.z) >= 80, `${m.id} ${o.name} clears the ground`);
    }
    if (m.start.airport) assert.ok(airportById(m.start.airport), `${m.id} starts at a known field`);
    if (m.start.kind === 'air') assert.ok(m.start.y - surface(m.start.x, m.start.z) >= 100, `${m.id} starts clear of the ground`);
    const dest = missionDestination(m);
    if (dest && !FLEET[m.aircraft.recommended].flight.rotorcraft) assert.notEqual(suitability(dest, m.aircraft.recommended).rating, 'unsuitable', `${m.id}: ${m.aircraft.recommended} suits ${dest.id}`);
    if (m.kind === 'tour' || m.kind === 'cargo') assert.ok(missionLength(m) > 3000, `${m.id} goes somewhere`);
  }
});

test('gates and waypoints keep the corridor between them clear of terrain', () => {
  for (const m of MISSIONS) {
    const pts = m.objectives.filter(o => o.kind === 'gate');
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (let t = 0; t <= 1; t += 0.05) {
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t;
        assert.ok(y - a.height / 2 - surface(x, z) >= 40, `${m.id}: the leg to ${b.name} clears the ground at ${t.toFixed(2)}`);
      }
    }
    for (const g of pts) for (const cross of [-g.width / 2, 0, g.width / 2]) {
      const p = { x: g.x + Math.cos(g.heading) * cross, z: g.z + Math.sin(g.heading) * cross };
      assert.ok(g.y - g.height / 2 - surface(p.x, p.z) >= 40, `${m.id} ${g.name} bottom clears the ground`);
    }
  }
});

test('availability names the aircraft class a mission needs', () => {
  assert.equal(missionAvailability(missionById('rescue-mont-argent'), FLEET.trainer).available, false);
  assert.equal(missionAvailability(missionById('cargo-plateau-freight'), FLEET.helicopter).available, false);
  assert.equal(missionAvailability(missionById('aerobatic-silex-routine'), FLEET.trainer).available, false);
  assert.equal(missionAvailability(missionById('aerobatic-silex-routine'), FLEET.fighter).available, true);
  assert.equal(missionAvailability(missionById('tour-lake-azure-loop'), FLEET.jet).available, true);
});

test('a runway start parks the aircraft on the threshold, an air start flies, a hover start hovers', () => {
  const cargo = run('cargo-plateau-freight');
  assert.ok(cargo.started && cargo.s.grounded && cargo.s.speed === 0 && cargo.m.active);
  const field = airportById('alpine-field'), at = runwayCoordinates(cargo.s.position, field);
  assert.ok(Math.abs(at.along - 100) < 1 && Math.abs(at.cross) < 1);
  const tour = run('tour-lake-azure-loop');
  assert.ok(!tour.s.grounded && tour.s.speed === FLEET.trainer.flight.cruiseSpeed && tour.m.assist, 'tours start in the air with assist offered');
  const rescue = run('rescue-mont-argent');
  assert.ok(!rescue.s.grounded && rescue.s.rotorSpeed === 1 && rescue.s.throttle === FLEET.helicopter.flight.hoverCollective);
  const landing = run('landing-pic-blanc');
  assert.ok(!landing.s.grounded && landing.s.gearDown && landing.s.flaps === 2, 'landing challenges start on final');
  assert.equal(new MissionRun().start(new FlightController(groundHeight, 'helicopter'), missionById('race-azure-sprint')), null, 'a helicopter cannot start a race');
});

test('a cargo run: take off, beacon, overhead, then a gentle landing completes and scores', () => {
  const { m, s, fly, mission } = run('cargo-plateau-freight');
  const [, gorge, over, landing] = mission.objectives;
  fly({ x: s.position.x, y: s.position.y + 60, z: s.position.z - 400 }, 1, { grounded: false });
  assert.equal(m.next, 1, 'take-off counted once airborne');
  fly({ x: gorge.x, y: gorge.y, z: gorge.z }, 60);
  assert.equal(m.next, 2, 'the beacon counts inside its radius');
  assert.equal(m.event.type, 'objective');
  fly({ x: over.x + 200, y: over.y, z: over.z }, 60);
  assert.equal(m.next, 3);
  const field = airportById('orvane-regional'), p = runwayPoint(300, 2, field), ground = surface(p.x, p.z);
  const touchdown = { position: { x: p.x, y: ground, z: p.z }, heading: field.heading, sink: 1.0, speed: 45, gearDown: true, bank: 0, pitch: 0.05, stalled: false, flaps: 2 };
  fly({ x: p.x, y: ground + 2, z: p.z }, 1, { grounded: true, touchdown, speed: 40 });
  assert.equal(m.progress.phase, 'rollout');
  const q = runwayPoint(900, 1, field);
  fly({ x: q.x, y: ground + 2, z: q.z }, 1, { speed: 2 });
  fly(null, 1.2, { speed: 1 });
  assert.equal(m.status, 'complete');
  const r = m.result;
  assert.ok(r.score >= 1350 && r.stars === 3, `a quick clean run scores three stars: ${JSON.stringify(r)}`);
  assert.ok(r.timeBonus === 500 && r.precision > 350);
});

test('landing judgement: off the runway, hard, retracted gear or crooked all fail with a reason', () => {
  const field = airportById('pic-blanc');
  const attempt = patch => { const { m, fly, s } = run('landing-pic-blanc'); const p = runwayPoint(200, 0, field), g = surface(p.x, p.z);
    fly({ x: p.x, y: g + 2, z: p.z }, 1, { grounded: true, touchdown: { position: { x: p.x, y: g, z: p.z }, heading: field.heading, sink: 1, speed: 25, gearDown: true, bank: 0, pitch: 0, stalled: false, flaps: 2, ...patch } }); return m; };
  assert.equal(attempt({ sink: 10 }).status, 'failed');
  assert.match(attempt({ sink: 10 }).reason, /Hard landing/);
  assert.equal(attempt({ gearDown: false }).reason, 'Landing gear was retracted');
  assert.match(attempt({ heading: field.heading + 0.6 }).reason, /along runway/);
  assert.match(attempt({ position: { x: field.x + 3000, y: 10, z: field.z } }).reason, /outside the runway/);
  assert.equal(attempt({}).status, 'flying');
});

test('a race judges gates in order, front to back, and notes misses against precision', () => {
  const { m, fly, mission } = run('race-azure-sprint');
  const g = mission.objectives, at = (gate, along, cross = 0) => ({ x: gate.x + Math.sin(gate.heading) * along + Math.cos(gate.heading) * cross, y: gate.y, z: gate.z - Math.cos(gate.heading) * along + Math.sin(gate.heading) * cross });
  fly(at(g[0], -30, 300)); fly(at(g[0], 30, 300));
  assert.equal(m.next, 0); assert.equal(m.event.type, 'missed'); assert.equal(m.missed, 1);
  fly(at(g[0], -30)); fly(at(g[0], 30));
  assert.equal(m.next, 1);
  fly(at(g[2], -30)); fly(at(g[2], 30));
  assert.equal(m.next, 1, 'gate 3 does not count before gate 2');
  for (let i = 1; i < g.length; i++) { fly(at(g[i], -30)); fly(at(g[i], 30)); }
  assert.equal(m.status, 'complete');
  assert.equal(m.result.precision, SCORING.precision - SCORING.missed);
  assert.equal(m.result.stars, 3);
});

test('a rescue: beacon, a held hover, then a set-down on the apron', () => {
  const { m, s, fly, mission } = run('rescue-mont-argent');
  const [beacon, hover, apron] = mission.objectives;
  fly({ x: beacon.x, y: beacon.y, z: beacon.z }, 30);
  assert.equal(m.next, 1);
  const ground = surface(hover.x, hover.z);
  s.velocity.set(0, 0, 0);
  fly({ x: hover.x + 10, y: ground + 12, z: hover.z }, 4);
  assert.ok(m.progress.held > 3.9 && m.next === 1);
  fly({ x: hover.x + 10, y: ground + 60, z: hover.z }, 1);
  assert.ok(m.progress.held < 3, 'too high: the hold decays');
  fly({ x: hover.x, y: ground + 10, z: hover.z }, 9);
  assert.equal(m.next, 2, 'eight seconds in the box winches the climber');
  fly({ x: apron.x + 5, y: surface(apron.x, apron.z) + 1, z: apron.z }, 1, { grounded: true, speed: 0 });
  fly(null, 1);
  assert.equal(m.status, 'complete');
  assert.equal(m.result.stars, 3);
});

test('figures are judged from attitude: a roll passes through inverted, a loop over the top, each within its window', () => {
  const { m, s, fly, mission } = run('aerobatic-silex-routine');
  const level = { pitch: 0, bank: 0 };
  fly(null, 1, level);
  assert.equal(m.guidance(s).step, 0);
  fly(null, 1, { bank: 1.5 }); fly(null, 1, { bank: 3.0 }); fly(null, 1, { bank: 0.1, pitch: 0.1 });
  assert.equal(m.next, 1, 'roll complete');
  fly(null, 1, { pitch: 1.2, bank: 0 });
  assert.equal(m.guidance(s).step, 1);
  fly(null, 31, { pitch: 1.2 });
  assert.equal(m.guidance(s).step, 0, 'a loop not finished within its window starts again');
  assert.equal(m.event.type, 'figure-reset');
  fly(null, 1, { pitch: 1.2 }); fly(null, 1, { pitch: 0.2, bank: 3.1 }); fly(null, 1, { pitch: -1.2, bank: 3.0 }); fly(null, 1, { pitch: 0, bank: 0 });
  assert.equal(m.next, 2, 'loop complete');
  assert.deepEqual(FIGURES.loop.steps.length, 4);
  // The safety floor ends the attempt after three seconds below it.
  fly({ x: 0, y: surface(0, 0) + 100, z: 0 }, 2);
  assert.equal(m.status, 'flying');
  fly(null, 2);
  assert.equal(m.status, 'failed'); assert.match(m.reason, /safety floor/);
});

test('limits: the tour ceiling, running out of time, a crash and an aircraft change', () => {
  const tour = run('tour-lake-azure-loop');
  tour.fly({ x: 0, y: 1400, z: 5000 }, 5); assert.equal(tour.m.status, 'flying');
  tour.fly({ x: 0, y: 1400, z: 5000 }, 4); assert.equal(tour.m.status, 'failed'); assert.match(tour.m.reason, /ceiling/);
  const slow = run('tour-lake-azure-loop');
  slow.fly(null, slow.mission.par * 3 + 1); assert.equal(slow.m.reason, 'Out of time');
  const crash = run('tour-lake-azure-loop');
  crash.fly(null, 1, { crashed: true, crashReason: 'Flew into terrain' }); assert.equal(crash.m.reason, 'Flew into terrain');
  const swap = run('tour-lake-azure-loop');
  swap.fly(null, 1, { aircraft: 'jet' }); assert.equal(swap.m.status, 'idle', 'an aircraft change cancels, never scores');
  const down = run('tour-observatory');
  down.fly({ x: 0, y: 20, z: 0 }, 1, { grounded: true }); assert.equal(down.m.reason, 'Landed before the objective');
});

test('scoring: time decays to nothing at twice par, penalties are capped, stars follow the thresholds', () => {
  const mission = missionById('race-azure-sprint');
  const base = { elapsed: mission.par, touchdown: null, missed: 0, rough: 0, stalls: 0, profile: null };
  assert.equal(scoreRun(mission, base).score, 1500);
  assert.equal(scoreRun(mission, { ...base, elapsed: mission.par * 1.5 }).timeBonus, 250);
  assert.equal(scoreRun(mission, { ...base, elapsed: mission.par * 3 }).timeBonus, 0);
  assert.equal(scoreRun(mission, { ...base, rough: 50 }).penalties, SCORING.maxPenalty);
  assert.equal(scoreRun(mission, { ...base, rough: 50 }).stars, 2);
  assert.equal(scoreRun(mission, { ...base, rough: 50, elapsed: mission.par * 2 }).stars, 1);
});

test('activities: a mission ends the other activities and they end it', () => {
  const flight = new FlightController(groundHeight, 'trainer'), mission = new MissionRun();
  const activities = new Activities(new LandingMission(), new CheckpointCourse(), null, null, mission);
  activities.startCourse(flight);
  assert.equal(activities.kind, 'course');
  assert.ok(activities.startMission(flight, missionById('tour-lake-azure-loop')));
  assert.equal(activities.kind, 'mission');
  assert.equal(activities.course.status, 'idle');
  activities.startLanding(flight, AIRPORTS[0]);
  assert.equal(activities.kind, 'landing'); assert.equal(mission.status, 'idle');
  assert.equal(activities.startMission(flight, missionById('rescue-mont-argent')), null, 'a refused mission ends nothing');
  assert.equal(activities.kind, 'landing');
  activities.cancel(); assert.equal(activities.kind, 'free');
});

test('progress survives storage, keeps the best score and the most stars, and totals up', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const first = recordMission({}, 'race-azure-sprint', { score: 1100, stars: 2, time: 170 }, '2026-12-09T10:00:00Z');
  assert.ok(first.first && first.improved);
  const worse = recordMission(first.progress, 'race-azure-sprint', { score: 900, stars: 1, time: 200 });
  assert.equal(worse.improved, false); assert.equal(worse.progress['race-azure-sprint'].score, 1100); assert.equal(worse.progress['race-azure-sprint'].completions, 2);
  const better = recordMission(worse.progress, 'race-azure-sprint', { score: 1400, stars: 3, time: 150 });
  assert.ok(better.improved && better.progress['race-azure-sprint'].stars === 3 && better.progress['race-azure-sprint'].time === 150);
  assert.ok(saveProgress(better.progress, storage));
  assert.deepEqual(loadProgress(storage), better.progress);
  assert.deepEqual(normalizeProgress({ bogus: { score: 1, stars: 1, completions: 1 }, 'race-azure-sprint': { score: 9999, stars: 3, completions: 1 } }), {});
  const t = missionTotals(better.progress);
  assert.deepEqual(t, { completed: 1, total: MISSIONS.length, stars: 3, maxStars: MISSIONS.length * 3, score: 1400 });
  assert.equal(recordMission({}, 'nope', { score: 1, stars: 1 }).first, false);
  assert.equal(MISSIONS_KEY, 'aeronaut-missions');
});

test('the screens name every mission, the brief its objectives, and the card and result read the run', () => {
  const list = missionsScreenMarkup({ missions: MISSIONS, progress: { 'race-azure-sprint': { score: 1400, stars: 3, completions: 1, time: 150, date: null } }, typeId: 'trainer' });
  for (const m of MISSIONS) assert.equal(list.includes(`data-mission="${m.id}"`), m.kind !== 'lesson', `${m.id} (lessons live on the school screen)`);
  assert.ok(list.includes('Best 1,400') && list.includes('1 <small>of'));
  const brief = missionBriefMarkup({ mission: missionById('cargo-plateau-freight'), type: FLEET.trainer, progress: {}, availability: { available: true, reason: '' } });
  assert.ok(brief.includes('id="start-mission"') && brief.includes('data-mission-aircraft="cargo"') && brief.includes('Lanz Gorge'));
  const refused = missionBriefMarkup({ mission: missionById('rescue-mont-argent'), type: FLEET.trainer, progress: {}, availability: missionAvailability(missionById('rescue-mont-argent'), FLEET.trainer) });
  assert.ok(!refused.includes('id="start-mission"') && refused.includes('flown in a helicopter'));
  const { m, s, mission } = run('cargo-plateau-freight');
  const card = missionCardView(m, m.guidance(s), s);
  assert.equal(card.phase, '1 / 4 · Take off'); assert.deepEqual(card.pips, ['next', '', '', '']); assert.match(card.cue, /Full power/);
  m.next = 1; m.progress = m.freshProgress(m.objective);
  const g = m.guidance(s); assert.equal(g.kind, 'waypoint'); assert.ok(g.distance > 1000);
  const card2 = missionCardView(m, g, s); assert.equal(card2.nextLabel, 'To beacon'); assert.match(card2.cue, /Turn (left|right)/);
  m.elapsed = 400; m.complete();
  const result = missionResultView(m, FLEET.cargo);
  assert.ok(result.title.includes(mission.name) && result.metrics.length === 4 && result.stars >= 1);
  m.status = 'failed'; m.reason = 'Runway overrun';
  assert.match(missionResultView(m, FLEET.cargo).reason, /Runway overrun after/);
});

// ---- Milestone 2: the map, the next mission and the flight log.
import { missionMapScene, missionNavTarget, OBJECTIVE_IDENT } from '../src/mission-map.js';
import { nextMission } from '../src/mission-catalog.js';
import { missionLogMarkup } from '../src/mission-screens.js';

test('the map scene lists every positioned objective with its state and the readout points at the next one', () => {
  assert.equal(missionMapScene(new MissionRun()), null);
  const { m, s, fly, mission } = run('cargo-plateau-freight');
  let scene = missionMapScene(m);
  assert.equal(scene.objectives.length, 3, 'take-off has no position');
  assert.deepEqual(scene.objectives.map(o => o.state), ['ahead', 'ahead', 'ahead']);
  assert.equal(scene.route.length, 4); assert.deepEqual(scene.route[0], [airportById('alpine-field').x, airportById('alpine-field').z]);
  assert.equal(scene.objectives.at(-1).airport, 'orvane-regional');
  let t = missionNavTarget(m);
  assert.equal(t.ident, `${OBJECTIVE_IDENT.waypoint} 2`); assert.ok(t.objective && t.mission && t.x === mission.objectives[1].x);
  fly({ x: s.position.x, y: s.position.y + 60, z: s.position.z - 400 }, 1, { grounded: false });
  scene = missionMapScene(m);
  assert.deepEqual(scene.objectives.map(o => o.state), ['next', 'ahead', 'ahead']);
  for (const o of mission.objectives.slice(1, 3)) fly({ x: o.x, y: o.y, z: o.z }, 30);
  t = missionNavTarget(m);
  assert.equal(t.ident, 'QAOR'); assert.ok(t.threshold && !t.objective && t.mission, 'a landing objective is its field with a runway');
  assert.deepEqual(missionMapScene(m).objectives.map(o => o.state), ['done', 'done', 'next']);
  const race = run('race-azure-sprint'), g = missionMapScene(race.m).objectives[0];
  assert.ok(g.kind === 'gate' && Number.isFinite(g.heading) && g.width === 120);
  assert.equal(missionNavTarget(race.m).ident, 'GATE 1');
  const aero = run('aerobatic-silex-routine');
  assert.equal(missionNavTarget(aero.m).ident, 'QAAF', 'figures have no position: the readout points at the landing');
});

test('the next mission is the next unflown of the same kind, then any unflown, then the next in order', () => {
  const cargo = missionById('cargo-plateau-freight');
  assert.equal(nextMission(cargo, {}).id, 'cargo-down-the-rampe');
  const allCargo = Object.fromEntries(MISSIONS.filter(m => m.kind === 'cargo').map(m => [m.id, { score: 1, stars: 1, completions: 1 }]));
  assert.notEqual(nextMission(cargo, allCargo).kind, 'cargo');
  const all = Object.fromEntries(MISSIONS.map(m => [m.id, { score: 1, stars: 1, completions: 1 }]));
  assert.equal(nextMission(MISSIONS.at(-1), all).id, MISSIONS[0].id);
  const { m } = run('cargo-plateau-freight'); m.elapsed = 400; m.complete();
  assert.equal(missionResultView(m, FLEET.cargo, {}).next.id, 'cargo-down-the-rampe');
});

test('the flight log section lists completed missions newest first with stars, score and time', () => {
  assert.match(missionLogMarkup({}), /No missions flown yet/);
  const progress = { 'race-azure-sprint': { score: 1400, stars: 3, completions: 2, time: 150, date: '2026-12-08T10:00:00Z' }, 'cargo-plateau-freight': { score: 900, stars: 1, completions: 1, time: 700, date: '2026-12-09T10:00:00Z' } };
  const html = missionLogMarkup(progress, { formatDate: d => d.slice(0, 10) });
  assert.ok(html.indexOf('Plateau freight') < html.indexOf('Azure sprint'), 'newest first');
  assert.ok(html.includes('2 of ' + MISSIONS.length) && html.includes('1,400') && html.includes('2026-12-09') && html.includes('2 runs'));
});
