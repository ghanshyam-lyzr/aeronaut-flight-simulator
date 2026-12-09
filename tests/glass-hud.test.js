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

import { attitudeLadder, LADDER_PITCHES, HUD_MODES, HUD_MODE_LABELS, nextHudMode } from '../src/hud-ladder.js';

test('the pitch ladder sits about the nose: horizon below it when climbing, rolled against the bank', () => {
  const deg = Math.PI / 180, ppd = 720 / 60;
  const level = attitudeLadder(0, 0, ppd);
  assert.deepEqual(level.lines.map(l => l.pitch), [-10, -5, 0, 5, 10], 'within 12° of a level nose');
  assert.equal(level.lines.find(l => l.pitch === 0).offset, 0, 'level: the horizon through the centre');
  near(level.lines.find(l => l.pitch === 5).offset, 5 * ppd, 1e-9, '5° up sits 5° worth of pixels above');
  const climb = attitudeLadder(10 * deg, 0, ppd);
  near(climb.lines.find(l => l.pitch === 0).offset, -10 * ppd, 1e-9, 'nose 10° up: the horizon 10° below the centre');
  assert.ok(climb.lines.some(l => l.pitch === 20) && !climb.lines.some(l => l.pitch === -5));
  near(attitudeLadder(0, 30 * deg, ppd).angle, -30 * deg, 1e-12, 'right bank tips the ladder anticlockwise');
  assert.equal(attitudeLadder(80 * deg, 0, ppd).lines.length, 0, 'nothing past the end of the ladder');
  assert.deepEqual([LADDER_PITCHES[0], LADDER_PITCHES.at(-1), LADDER_PITCHES.length], [-30, 30, 13]);
});

test('H cycles the glass HUD through full, minimal and clean, remembered in settings', () => {
  assert.deepEqual(HUD_MODES, ['full', 'minimal', 'clean']);
  assert.equal(nextHudMode('full'), 'minimal'); assert.equal(nextHudMode('minimal'), 'clean'); assert.equal(nextHudMode('clean'), 'full');
  assert.equal(nextHudMode('bogus'), 'full');
  assert.ok(HUD_MODES.every(m => HUD_MODE_LABELS[m]));
  assert.equal(defaultSettings().hudMode, 'full');
  assert.equal(normalizeSettings({ hudMode: 'clean' }).hudMode, 'clean');
  assert.equal(normalizeSettings({ hudMode: 'cinema' }).hudMode, 'full');
  assert.ok(CUSTOMIZATION_KEYS.includes('hudMode'));
});
