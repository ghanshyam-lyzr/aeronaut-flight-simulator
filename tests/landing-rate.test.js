import test from 'node:test';
import assert from 'node:assert/strict';
import { landingGrade, landingReport } from '../src/landing-rate.js';
import { touchdownResponse } from '../src/touchdown.js';
import { FLEET } from '../src/fleet.js';

test('grades follow the share of the aircraft touchdown limit', () => {
  assert.equal(landingGrade(0).label, 'Butter');
  assert.equal(landingGrade(0.19).label, 'Butter');
  assert.equal(landingGrade(0.2).label, 'Smooth');
  assert.equal(landingGrade(0.5).label, 'Firm');
  assert.equal(landingGrade(0.7).label, 'Hard');
  assert.equal(landingGrade(NaN).label, 'Hard', 'no measurement is never praised');
  assert.equal(landingGrade(0.1).tone, 'signal');
  assert.equal(landingGrade(0.9).tone, 'caution');
});

test('reports read in the pilot units', () => {
  assert.equal(landingReport(0.914, 0.3).text, 'Touchdown 180 fpm · Smooth');
  assert.equal(landingReport(0.914, 0.3, 'metric').text, 'Touchdown 0.9 m/s · Smooth');
  assert.equal(landingReport(-2.5, 0.8).text, 'Touchdown 490 fpm · Hard');
});

test('the same sink grades by each type: gentle for an airliner limit, firmer for a small one', () => {
  const touchdown = { sink: 1.5, speed: 40 };
  const jet = touchdownResponse(touchdown, FLEET.airliner), heli = touchdownResponse(touchdown, FLEET.helicopter);
  assert.ok(jet.severity < heli.severity);
  assert.equal(landingGrade(jet.severity).label, 'Firm');
  assert.equal(landingGrade(heli.severity).label, 'Hard');
});

test('runway touchdowns name the runway in use, the distance in and the centreline offset', async () => {
  const { runwayTouchdown, runwayTouchdownText } = await import('../src/landing-rate.js');
  const { AIRPORTS, ALPINE_FIELD: a } = await import('../src/airports.js');
  const point = (along, cross) => { const d = along - a.runwayLength / 2; return { x: a.x + d * Math.sin(a.heading) + cross * Math.cos(a.heading), z: a.z - d * Math.cos(a.heading) + cross * Math.sin(a.heading) }; };
  const t = runwayTouchdown(AIRPORTS, point(318, 0.5), a.heading);
  assert.equal(t.airport.id, a.id); assert.equal(t.runway, a.runway);
  assert.ok(Math.abs(t.along - 318) < 1e-6);
  assert.equal(runwayTouchdownText(t), `Runway ${a.runway} · 320 m past the threshold · on the centreline`);
  const left = runwayTouchdown(AIRPORTS, point(500, -4), a.heading);
  assert.match(runwayTouchdownText(left), /4 m left of the centreline/);
  // Landing the other way: the reciprocal runway, distance from its own threshold, sides swapped.
  const back = runwayTouchdown(AIRPORTS, point(a.runwayLength - 200, 3), a.heading + Math.PI);
  assert.equal(back.runway, a.reciprocal); assert.ok(Math.abs(back.along - 200) < 1e-6);
  assert.match(runwayTouchdownText(back), /3 m left of the centreline/);
  assert.equal(runwayTouchdown(AIRPORTS, point(500, a.runwayWidth), a.heading), null, 'beside the runway is not on it');
  assert.equal(runwayTouchdown(AIRPORTS, { x: 1e5, z: 1e5 }, 0), null);
  assert.equal(runwayTouchdownText(null), '');
});
