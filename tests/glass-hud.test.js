import test from 'node:test';
import assert from 'node:assert/strict';
import { TAPES, tapeTicks, vsPointer, machNumber } from '../src/hud-tapes.js';
import { defaultSettings, normalizeSettings, CUSTOMIZATION_KEYS, DISPLAY } from '../src/settings.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('tapes tick every minor step across their span, labelled at the major ones', () => {
  const steps = TAPES.speed.aviation, ticks = tapeTicks(195, steps);
  assert.equal(ticks[0].value, 140); assert.equal(ticks.at(-1).value, 250);
  assert.ok(ticks.every((t, i) => i === 0 || t.value - ticks[i - 1].value === steps.minor), 'every 10 kt');
  assert.deepEqual(ticks.filter(t => t.major).map(t => t.value), [140, 160, 180, 200, 220, 240]);
  assert.ok(ticks.every(t => t.offset >= -.5 && t.offset <= .5), 'all on the tape');
  near(ticks.find(t => t.value === 200).offset, 5 / 120, 1e-9, '200 kt sits 5 kt above the middle');
  const alt = tapeTicks(2034, TAPES.altitude.aviation);
  assert.ok(alt.filter(t => t.major).every(t => t.value % 500 === 0));
  const metric = tapeTicks(620, TAPES.altitude.metric);
  assert.ok(metric.filter(t => t.major).every(t => t.value % 100 === 0));
});

test('the heading tape wraps through north', () => {
  const ticks = tapeTicks(355, TAPES.heading, 360), values = ticks.map(t => t.value);
  assert.ok(values.includes(0) && values.includes(350) && values.includes(25), 'both sides of north');
  assert.ok(values.every(v => v >= 0 && v < 360));
  assert.ok(ticks.find(t => t.value === 0).major);
});

test('vertical speed reads linearly to 1,000 ft/min and compresses beyond', () => {
  const fpm = v => v / 196.85;
  assert.equal(vsPointer(0), 0);
  near(vsPointer(fpm(500)), .25, 1e-9, '500 up'); near(vsPointer(fpm(-1000)), -.5, 1e-9, '1,000 down');
  assert.ok(vsPointer(fpm(3000)) > .5 && vsPointer(fpm(3000)) < 1);
  near(vsPointer(fpm(6000)), 1, 1e-9, '6,000 fills the scale'); near(vsPointer(fpm(-20000)), -1, 1e-9, 'clamped');
});

test('Mach from the standard atmosphere', () => {
  near(machNumber(340.29, 0), 1, .001, 'speed of sound at sea level');
  near(machNumber(295.07, 11000), 1, .001, 'speed of sound at the tropopause');
  near(machNumber(100, 3000), 100 / 328.58, .002, 'cooler air, slower sound');
});

test('the glass HUD is on by default, kept as a customization, and not a panel H restores', () => {
  assert.equal(defaultSettings().glassHud, true);
  assert.equal(normalizeSettings({ glassHud: false }).glassHud, false);
  assert.equal(normalizeSettings({ glassHud: 'yes' }).glassHud, true, 'bad values fall back on');
  assert.equal(normalizeSettings({ version: 1, quality: 'low' }).glassHud, true, 'older settings migrate with it on');
  assert.ok(CUSTOMIZATION_KEYS.includes('glassHud')); assert.ok(!DISPLAY.includes('glassHud'));
});
