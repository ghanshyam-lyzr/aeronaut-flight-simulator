import test from 'node:test';
import assert from 'node:assert/strict';
import { measure, formatMeasure, withUnit, unitLabel, unitSystem } from '../src/units.js';

test('aviation units match the instruments as they were', () => {
  assert.equal(measure('speed', 100, 'aviation'), Math.round(100 * 1.94384));
  assert.equal(measure('altitude', 620, 'aviation'), Math.round(620 * 3.28084));
  assert.equal(measure('climb', 2.54, 'aviation'), Math.round(2.54 * 196.85 / 10) * 10);
  assert.equal(withUnit('altitude', 620, 'aviation'), '2,034 ft');
  assert.equal(unitLabel('speed', 'aviation', true), 'KTS');
});

test('metric shows km/h, metres and metres per second to a tenth', () => {
  assert.equal(withUnit('speed', 100, 'metric'), '360 km/h');
  assert.equal(withUnit('altitude', 1234.4, 'metric'), '1,234 m');
  assert.equal(formatMeasure('climb', 2.54, 'metric', { sign: true }), '+2.5');
  assert.equal(formatMeasure('climb', -3.06, 'metric', { sign: true }), '−3.1');
  assert.equal(formatMeasure('climb', 0.02, 'metric', { sign: true }), '0.0');
  assert.equal(unitLabel('climb', 'metric', true), 'M/S');
});

test('signs and unknown systems', () => {
  assert.equal(formatMeasure('climb', 5, 'aviation', { sign: true }), '+980');
  assert.equal(formatMeasure('climb', -5, 'aviation'), '−980');
  assert.equal(unitSystem('imperial'), 'aviation');
  assert.equal(withUnit('speed', 10, undefined), '19 kt');
});
