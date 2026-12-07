import assert from 'node:assert/strict';
import { LandingMission } from '../../../src/landing-mission.js';
import { runwayPoint } from '../../../src/airfield.js';
import { samples, comparisons, profile, field, aircraft } from './samples.js';

const checks = [];
for (const [id, sample] of Object.entries(samples)) {
  const mission = new LandingMission(field);
  Object.assign(mission, { profile, aircraft: aircraft.id, status: 'flying' });
  const t = sample.touchdown;
  const position = runwayPoint(t ? 250 : field.runwayLength + 1, id === 'rollout' ? 40 : 0, field);
  const state = { aircraft: aircraft.id, flightTime: 1, position, grounded: !!t, crashed: false, gearDown: true, speed: 1, heading: field.heading, throttle: 0,
    touchdown: t ? { ...t, position: runwayPoint(t.along, t.cross, field), heading: field.heading + t.alignment * Math.PI / 180 } : null };
  mission.update(1, state);
  if (id === 'complete') { state.flightTime = 2; mission.update(1, state); }
  assert.equal(mission.status, sample.outcome, id);
  if (sample.outcome === 'failed') assert.equal(mission.reason, sample.reason, id);
  checks.push({ name: `${id}: fixture agrees with real landing controller`, passed: true });
}
assert.equal(comparisons(samples.boundary.touchdown)[0].status, 'outside');
checks.push({ name: 'Exact sink equality remains outside before display rounding', passed: true });
assert(comparisons(null).every(row => row.status === 'unknown'));
assert(comparisons({ sink: NaN, speed: Infinity, alignment: null, cross: undefined }).every(row => row.status === 'unknown'));
checks.push({ name: 'Missing or nonfinite readings never become zero/pass', passed: true });
const edge = comparisons({ sink: profile.maxSink - .001, speed: profile.maxSpeed, alignment: 12, cross: -(field.runwayWidth / 2 - 3) });
assert.deepEqual(edge.map(row => row.status), ['within', 'outside', 'within', 'within']);
checks.push({ name: 'Strict and inclusive comparisons preserve their different boundaries', passed: true });
console.log(JSON.stringify({ date: new Date().toISOString(), checks, passed: true }, null, 2));
