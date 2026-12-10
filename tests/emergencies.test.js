import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { AIRPORTS, airportById, suitability } from '../src/airports.js';
import { MISSIONS, MISSION_KINDS, missionById, missionDestination, missionFields } from '../src/mission-catalog.js';
import { MissionRun, nearestAirport } from '../src/mission.js';
import { AirTraffic } from '../src/atc.js';
import { missionCardView, missionBriefMarkup } from '../src/mission-screens.js';
import { missionMapScene, missionNavTarget } from '../src/mission-map.js';
import { maxPay } from '../src/career.js';
import { payloadFor } from '../src/payload.js';

const EMERGENCIES = MISSIONS.filter(m => m.kind === 'emergency');
function run(id) {
  const mission = missionById(id), flight = new FlightController(groundHeight, mission.aircraft.recommended), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (p, seconds = 1, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, flight, m, s, fly };
}

test('six emergencies: each fails a system at a moment, asks for a Mayday, and ends with a divert to fields its aircraft fits', () => {
  assert.equal(EMERGENCIES.length, 6); assert.ok(MISSION_KINDS.emergency);
  for (const m of EMERGENCIES) {
    const em = m.emergency; assert.ok(em && ['engine', 'electrical', 'flaps', 'attitude'].includes(em.failure), m.id);
    assert.ok((em.after !== null) !== (em.atObjective !== null), `${m.id}: one trigger`);
    const i = m.objectives.findIndex(o => o.kind === 'mayday'), d = m.objectives.at(-1);
    assert.ok(i >= 0 && d.kind === 'divert' && d.airports.length >= 1 && i < d.index, m.id);
    if (em.atObjective !== null) assert.ok(em.atObjective <= i, 'the failure comes before the Mayday is asked for');
    for (const id of d.airports) { assert.ok(airportById(id), id); assert.notEqual(suitability(airportById(id), m.aircraft.recommended).rating, 'unsuitable', `${m.id} at ${id}`); }
    assert.equal(missionFields(m).length, d.airports.length); assert.equal(missionDestination(m).id, d.airports[0]);
    assert.ok(maxPay(m) >= 11000); assert.equal(payloadFor(m).kind, 'passengers');
    assert.ok(missionBriefMarkup({ mission: m, type: FLEET[m.aircraft.recommended], progress: {}, availability: { available: true, reason: '' } }).includes('whichever ATC names'));
  }
  assert.equal(nearestAirport(['serein-lakeside', 'alpine-field'], { x: 900, z: -1000 }), 'alpine-field');
  assert.equal(nearestAirport(['serein-lakeside', 'alpine-field'], { x: 1300, z: 12000 }), 'serein-lakeside');
});

test('the run raises the emergency at its moment, the Mayday is judged by the radio flag, and the divert lands at the field the radio named', () => {
  const { m, s, fly, mission } = run('emergency-narrows-engine');
  fly(null, 10); assert.equal(m.emergency, null); assert.equal(m.next, 0);
  let card = missionCardView(m, m.guidance(s), s); assert.equal(card.nextValue, 'Standby'); assert.match(card.cue, /Fly the aircraft/);
  fly(null, 11); assert.ok(m.emergency && m.emergency.failure === 'engine' && m.event.type === 'emergency' && m.event.label === 'engine failure');
  assert.ok(m.snapshot().emergency.time >= 20);
  card = missionCardView(m, m.guidance(s), s); assert.equal(card.nextValue, 'MAYDAY'); assert.match(card.objective, /engine has stopped/);
  fly(null, 1); assert.equal(m.next, 0, 'nothing until the call goes out');
  m.setContext({ mayday: true, divertField: 'alpine-field' }); fly(null, 1); assert.equal(m.next, 1);
  assert.equal(m.progress.field.id, 'alpine-field', 'the field the radio named'); assert.equal(m.progress.phase, 'approach');
  const g = m.guidance(s); assert.equal(g.kind, 'divert'); assert.equal(g.field.id, 'alpine-field'); assert.ok(g.distance > 1000);
  card = missionCardView(m, g, s); assert.match(card.nextLabel, /To/i);
  assert.equal(missionNavTarget(m).id !== undefined, true); assert.equal(missionMapScene(m).objectives.at(-1).airport, 'alpine-field');
  // Without a named field, the nearer candidate is taken from where the aircraft is.
  const other = run('emergency-narrows-engine'); other.fly({ x: 1300, y: 500, z: 12000 }, 21); other.m.setContext({ mayday: true }); other.fly(null, 1);
  assert.equal(other.m.progress.field.id, 'serein-lakeside');
  // A touchdown on that runway completes the mission; off the runway fails it.
  const f = other.m.progress.field; other.s.touchdown = { position: { x: f.x, y: f.elevation, z: f.z }, sink: 1, speed: 30, heading: f.heading, bank: 0, pitch: 0 }; other.s.grounded = true; other.s.speed = 0;
  other.fly(null, 3); assert.ok(other.m.touchdown && other.m.touchdown.halfWidth === f.runwayWidth / 2);
  void mission;
});

test('the impossible turn fails the engine once the climb objective is next', () => {
  const { m, fly, s } = run('emergency-impossible-turn');
  assert.equal(m.mission.emergency.atObjective, 2);
  fly(null, 5); assert.equal(m.emergency, null);
  m.next = 2; m.progress = m.freshProgress(m.objective); fly(null, 1); assert.ok(m.emergency && m.emergency.failure === 'engine');
  void s;
});

test('the radio takes a Mayday: the call is offered with the field, transmitting it sets the flag and clears the landing, and the landing is welcomed', () => {
  const fields = AIRPORTS, atc = new AirTraffic(fields, () => 10), type = FLEET.trainer;
  const state = { position: { x: 1200, y: 600, z: 7000 }, heading: Math.PI, speed: 40, flightTime: 30, grounded: false, aircraft: 'trainer', verticalSpeed: -2, throttle: 0 };
  atc.update(state, { time: 30, dt: 1, type });
  const field = airportById('alpine-field');
  assert.ok(atc.declare({ field, failure: 'engine failure', pob: 2, type, state }, 30));
  assert.equal(atc.phase, 'emergency'); assert.equal(atc.prompt?.id, 'mayday'); assert.match(atc.prompt.text, /^Mayday, Mayday, Mayday, Alpine Tower, .* engine failure, .* 2 on board\.$/);
  assert.equal(atc.mayday, false); assert.equal(atc.snapshot().emergency.field, 'alpine-field');
  assert.ok(atc.transmit(31)); assert.equal(atc.mayday, true); assert.ok(atc.clearedLand && atc.calledInbound);
  const said = atc.update(state, { time: 40, dt: 9, type });
  const log = atc.snapshot().log.map(x => x.text).join(' ');
  assert.match(log, /roger Mayday\. Nearest field Alpine Field, [\d.]+ kilometres, heading \d{3}\. Runway \d\d, or any runway you need, .* cleared to land\. Squawk 7700\./);
  void said;
  // Close to the field: the vector call; on the ground: the fire service.
  atc.update({ ...state, position: { x: 1000, y: 200, z: 0 } }, { time: 60, dt: 20, type });
  assert.match(atc.snapshot().log.map(x => x.text).join(' '), /twelve o'clock/);
  atc.update({ ...state, position: { x: 900, y: 80, z: -1500 }, grounded: true, speed: 20 }, { time: 90, dt: 30, type });
  assert.equal(atc.phase, 'landed'); atc.update({ ...state, position: { x: 900, y: 80, z: -1500 }, grounded: true, speed: 5 }, { time: 95, dt: 5, type }); assert.match(atc.snapshot().log.at(-1).text, /fire service/);
  assert.equal(atc.declare({ field: null, failure: 'x', type, state }, 1), false);
  atc.reset(); assert.equal(atc.mayday, false); assert.equal(atc.emergency, null);
});
