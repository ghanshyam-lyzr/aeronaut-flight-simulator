import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { groundHeight } from '../src/world.js';
import { suitability } from '../src/airports.js';
import { vorByIdent, airwayLegs } from '../src/navaids.js';
import { MISSIONS, MISSION_KINDS, missionById, missionDestination } from '../src/mission-catalog.js';
import { MissionRun, scoreRun } from '../src/mission.js';
import { missionCardView, missionBriefMarkup, missionResultView } from '../src/mission-screens.js';
import { missionMapScene, missionNavTarget } from '../src/mission-map.js';
import { maxPay } from '../src/career.js';

const IFR = MISSIONS.filter(m => m.kind === 'ifr');
function run(id) {
  const mission = missionById(id), flight = new FlightController(groundHeight, mission.aircraft.recommended), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (p, seconds = 1, patch = {}) => { if (p) s.position.set(p.x, p.y, p.z); Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); };
  return { mission, m, s, fly };
}

test('seven instrument flights follow real airway legs, start over their first VOR at or above the minimum altitude, and land where their aircraft fits', () => {
  assert.equal(IFR.length, 7); assert.ok(MISSION_KINDS.ifr);
  for (const m of IFR) {
    const legs = m.objectives.filter(o => o.kind === 'airway');
    assert.ok(legs.length >= 1 && m.objectives.at(-1).kind === 'land', m.id);
    const first = legs[0], v = vorByIdent(first.from);
    assert.ok(Math.abs(m.start.x - v.x) < 1 && Math.abs(m.start.z - v.z) < 1, `${m.id} starts over ${first.from}`);
    assert.ok(m.start.y >= first.mea * 0.3048 - 50, `${m.id} starts at the MEA (${m.start.y} m vs ${first.mea} ft)`);
    for (const o of legs) {
      const leg = airwayLegs().find(l => (l.from.ident === o.from && l.to.ident === o.to) || (l.from.ident === o.to && l.to.ident === o.from));
      assert.ok(leg && o.airway === leg.airway && o.mea === leg.mea && o.x === vorByIdent(o.to).x, `${m.id}: ${o.name} is a real leg`);
      assert.ok(o.course >= 1 && o.course <= 360 && o.corridor > 0 && o.radius > 0);
    }
    for (let i = 1; i < legs.length; i++) assert.equal(legs[i].from, legs[i - 1].to, `${m.id}: legs chain`);
    assert.notEqual(suitability(missionDestination(m), m.aircraft.recommended).rating, 'unsuitable');
    assert.ok(maxPay(m) >= 10000, 'instrument flights pay the most');
  }
  assert.ok(IFR.filter(m => m.imc).length >= 3, 'some end in cloud');
});

test('an airway leg scores the time on the centreline at or above the MEA, and completes at the VOR', () => {
  const { m, s, fly, mission } = run('ifr-a1-orvane');
  const leg = mission.objectives[0], from = vorByIdent(leg.from), to = vorByIdent(leg.to);
  const along = t => ({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t });
  const high = leg.mea * 0.3048 + 100;
  fly({ ...along(0.1), y: high }, 10);
  assert.ok(m.progress.on > 9.9 && m.progress.total > 9.9 && Math.abs(m.progress.cross) < 1, 'on the centreline');
  // 2 km right of the course: off track, and the event says so once.
  const p = along(0.3), dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
  fly({ x: p.x + nx * 2000, y: high, z: p.z + nz * 2000 }, 10);
  assert.ok(m.progress.cross > 1900 && m.progress.on < 10.1 && m.progress.total > 19.9, `cross ${m.progress.cross}`);
  assert.equal(m.event.type, 'offtrack'); assert.equal(m.event.below, false);
  const g = m.guidance(s); assert.equal(g.kind, 'airway'); assert.ok(g.cross > 1900 && g.to === 'ORV' && g.course === leg.course);
  assert.match(missionCardView(m, g, s).cue, /Off the airway centreline/, 'the event speaks first');
  m.eventShown = m.event; const card = missionCardView(m, g, s); assert.equal(card.nextValue, '1.1 NM R'); assert.match(card.cue, /turn left to regain A1, course 090/);
  // Back on the line but below the MEA: counts as off track and the cue says climb.
  fly({ ...along(0.5), y: leg.mea * 0.3048 - 400 }, 10);
  assert.ok(m.progress.belowMea && m.progress.on < 10.1);
  assert.match(missionCardView(m, m.guidance(s), s).cue, /Below the minimum altitude/);
  fly({ ...along(0.9), y: high }, 20);
  assert.equal(m.next, 0, 'not yet at the VOR');
  fly({ x: to.x + 500, y: high, z: to.z }, 10);
  assert.equal(m.next, 1, 'within the VOR radius completes the leg');
  assert.ok(m.tracking.total > 59 && m.tracking.on > 39 && m.tracking.on < 41, `tracking ${JSON.stringify(m.tracking)}`);
  assert.ok(missionMapScene(m).objectives[0].kind === 'airway' && missionNavTarget(m).ident !== 'OBJ 1');
});

test('scoring blends the centreline with the landing; the result names the share on track', () => {
  const mission = missionById('ifr-a2-aurin');
  const base = { elapsed: mission.par, touchdown: null, missed: 0, rough: 0, stalls: 0, profile: FLEET.airliner && { maxSink: 3 }, tracking: { on: 50, total: 100 } };
  const r = scoreRun(mission, base);
  assert.equal(r.precision, 500 * (0.6 * 0.5 + 0.4 * 1)); assert.equal(r.onTrack, 0.5);
  const landed = scoreRun(mission, { ...base, tracking: { on: 100, total: 100 }, touchdown: { sink: 0, cross: 0, alignment: 0, halfWidth: 22 } });
  assert.equal(landed.precision, 500);
  assert.equal(scoreRun(missionById('race-azure-sprint'), { ...base, tracking: { on: 0, total: 0 } }).onTrack, null);
  const { m } = run('ifr-a2-aurin'); m.tracking = { on: 80, total: 100 }; m.elapsed = 500; m.complete();
  const view = missionResultView(m, FLEET.airliner, {});
  assert.ok(view.metrics.some(([l, , u]) => l === 'Precision' && u === '80% on track'));
  const brief = missionBriefMarkup({ mission, type: FLEET.airliner, progress: {}, availability: { available: true, reason: '' } });
  assert.ok(brief.includes('A2 to AUR: SER to AUR on A2, course 158') && brief.includes('the airway centreline and the landing'));
});
