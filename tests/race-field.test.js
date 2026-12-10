import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { groundHeight } from '../src/world.js';
import { MISSIONS, missionById } from '../src/mission-catalog.js';
import { MissionRun } from '../src/mission.js';
import { ghostAt } from '../src/ghost.js';
import { payFor } from '../src/career.js';
import { RACE_FIELD, raceLine, sampleLine, flyLine, raceField, raceFieldFor, standings, standingsView, ordinal, racePayFactor, racePayLine, raceFieldBriefMarkup } from '../src/race-field.js';

const RACES = MISSIONS.filter(m => m.kind === 'race');
function run(id) {
  const mission = missionById(id), flight = new FlightController(groundHeight, mission.aircraft.recommended), m = new MissionRun(), s = flight.state;
  m.start(flight, mission);
  const fly = (seconds = 1) => { s.flightTime += seconds; m.update(seconds, s); };
  return { mission, m, s, fly };
}

test('every race gets three rivals who fly through every gate in order, the leader inside par and the last outside it, the same every time', () => {
  for (const m of RACES) {
    const field = raceField(m); assert.equal(field.length, RACE_FIELD.rivals, m.id);
    assert.deepEqual(raceField(m).map(r => r.name), field.map(r => r.name), 'deterministic');
    assert.equal(new Set(field.map(r => r.name)).size, field.length, 'distinct rivals');
    assert.ok(field[0].time < m.par && field.at(-1).time > m.par && field[0].time < field[1].time && field[1].time < field[2].time, `${m.id}: paced around par ${m.par}`);
    const gates = m.objectives.filter(o => o.kind === 'gate');
    for (const r of field) {
      assert.equal(r.gates.length, gates.length); assert.equal(r.aircraft, m.aircraft.recommended); assert.ok(r.livery.body && r.callsign);
      for (let i = 1; i < r.gates.length; i++) assert.ok(r.gates[i].t > r.gates[i - 1].t, 'gates in order');
      assert.ok(Math.abs(r.gates.at(-1).t - r.time) < 1.5, `${m.id} ${r.name}: the last gate is the finish (${r.gates.at(-1).t} vs ${r.time})`);
      for (const g of r.gates) { const at = ghostAt(r.samples, g.t), gate = gates[g.index]; assert.ok(Math.hypot(at.x - gate.x, at.z - gate.z) < 60 && Math.abs(at.y - gate.y) < 30, `${m.id} ${r.name} through ${gate.name}: ${Math.hypot(at.x - gate.x, at.z - gate.z).toFixed(0)} m off`); }
      for (const s of r.samples) assert.ok(Math.abs(Math.hypot(s[4], s[5], s[6], s[7]) - 1) < 1e-3, 'unit attitude');
      assert.ok(r.samples.length >= Math.floor(r.time / RACE_FIELD.interval) + 1 && r.samples.at(-1)[0] <= r.time + 6, 'samples run a little past the finish');
    }
  }
  assert.equal(raceField(missionById('tour-lake-azure-loop')), null); assert.equal(raceField(null), null);
});

test('the line is smooth and aligned through the gates, and a flown line banks into its turns', () => {
  const m = missionById('race-azure-sprint'), pts = raceLine(m), line = sampleLine(pts);
  assert.equal(pts.length, 1 + 3 * m.objectives.length); assert.ok(line.length > 100 && line.at(-1).s > 10000);
  for (let i = 1; i < line.length; i++) assert.ok(line[i].s >= line[i - 1].s, 'monotonic distance');
  const g1 = m.objectives[0], at = line.find(p => p.gate === 0);
  assert.ok(Math.abs(Math.atan2(Math.sin(at.heading - g1.heading), Math.cos(at.heading - g1.heading))) < 0.1, 'through the gate along its heading');
  const flown = flyLine(line, 150);
  const banks = flown.samples.map(s => Math.abs(s[6])); assert.ok(Math.max(...banks) > 0.05 && Math.min(...banks) < 0.01, 'banked in the turns, level on the straights');
});

test('standings order the field by gates passed, then by the time the last gate was passed or the distance to the next, and name the gaps', () => {
  const { m, fly } = run('race-azure-sprint'), field = raceFieldFor('race-azure-sprint');
  fly(5); let st = standings(field, m, 1500);
  assert.equal(st.of, 4); assert.ok(st.rows.every(r => r.gates === 0)); assert.equal(st.rows.at(-1).you, true, 'everyone else is nearer the first gate');
  assert.equal(st.position, 4); assert.match(standingsView(st).line, /^P4 · .* ahead$/);
  // 25 s in: the two faster rivals have gate 1; the pilot gets it at 24 s and ranks by that time.
  fly(19); m.splits = [24]; m.next = 1; st = standings(field, m, 900);
  assert.equal(st.rows.filter(r => r.gates === 1).length, 4 - st.rows.filter(r => r.gates === 0).length);
  const you = st.rows.find(r => r.you); assert.ok(you.position >= 1 && you.position <= 4);
  // Leading: the pilot passes three gates by 40 s.
  m.splits = [12, 24, 36]; m.next = 3; m.elapsed = 40; st = standings(field, m, 500); assert.equal(st.position, 1); assert.match(standingsView(st).line, /^P1 · leading /);
  // Finished: a completed run ranks by finishing time against the rivals' times.
  m.splits = [12, 24, 36, 48, 60, 72, 84, 96]; m.next = 8; m.elapsed = 96; m.complete(); st = standings(field, m);
  assert.ok(st.finished && st.position === 1 && st.rows[0].you); assert.equal(standingsView(st).line, 'Finished 1st of 4');
  const slow = run('race-azure-sprint'); slow.m.splits = Array.from({ length: 8 }, (_, i) => 25 * (i + 1)); slow.m.next = 8; slow.m.elapsed = 200; slow.m.complete();
  assert.equal(standings(field, slow.m).position, 4);
  assert.equal(standings(field, new MissionRun()), null); assert.equal(standings(null, m), null); assert.equal(standingsView(null), null);
  assert.deepEqual([1, 2, 3, 4, 11, 22].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '22nd']);
});

test('the finishing position pays, and the brief names the field', () => {
  assert.equal(racePayFactor({ race: { position: 1, of: 4 } }), 1.25); assert.equal(racePayFactor({ race: { position: 4, of: 4 } }), 0.9); assert.equal(racePayFactor({}), 1);
  assert.match(racePayLine({ race: { position: 1 } }), /Winner/); assert.equal(racePayLine({ race: { position: 3 } }), ''); assert.equal(racePayLine({}), '');
  const m = missionById('race-azure-sprint');
  assert.ok(payFor(m, { score: 1500, race: { position: 1, of: 4 } }) > payFor(m, { score: 1500 }));
  const html = raceFieldBriefMarkup(raceField(m)); assert.ok(html.includes('The field') && raceField(m).every(r => html.includes(r.name)));
  assert.equal(raceFieldBriefMarkup(null), '');
});
