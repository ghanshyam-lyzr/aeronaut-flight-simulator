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
