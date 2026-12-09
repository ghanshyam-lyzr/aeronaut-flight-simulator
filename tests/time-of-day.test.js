import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solarAngles, timeOfDay, clockText, PRESET_HOURS, HOURS } from '../src/time-of-day.js';
import { starField, createNightSky, STARS } from '../src/night-sky.js';
import { normalizeSettings, defaultSettings, TIME } from '../src/settings.js';

test('the sun rises in the east, stands south at noon and sets in the west', () => {
  const morning = solarAngles(8), noon = solarAngles(12.5), evening = solarAngles(17);
  assert.ok(morning.azimuth > 90 && morning.azimuth < 150, `morning ${morning.azimuth}`);
  assert.ok(Math.abs(noon.azimuth - 180) < 1, `noon ${noon.azimuth}`);
  assert.ok(evening.azimuth > 210 && evening.azimuth < 270, `evening ${evening.azimuth}`);
  assert.ok(noon.elevation > morning.elevation && noon.elevation > evening.elevation);
  assert.ok(solarAngles(0).elevation < -40, 'midnight is deep night');
});

test('sunrise near 06:50 and sunset near 18:10', () => {
  assert.ok(solarAngles(6.6).elevation < 0 && solarAngles(7.1).elevation > 0);
  assert.ok(solarAngles(18).elevation > 0 && solarAngles(18.4).elevation < 0);
});

test('14:32 keeps the clear preset\'s old sun, and golden hour is low and warm', () => {
  const clear = timeOfDay(PRESET_HOURS.clear).sun, old = new THREE.Vector3(-.62, .57, -.78).normalize();
  assert.ok(clear.angleTo(old) < THREE.MathUtils.degToRad(4), `${THREE.MathUtils.radToDeg(clear.angleTo(old))}°`);
  const golden = timeOfDay(PRESET_HOURS.golden);
  assert.ok(golden.sunElevation > 5 && golden.sunElevation < 15);
  assert.ok(golden.low > .3 && golden.glow > .5 && golden.sunUp === 1);
});

test('the phases follow the sun: day, twilight, moonlit night', () => {
  const noon = timeOfDay(12.5), dusk = timeOfDay(18.5), night = timeOfDay(22);
  assert.deepEqual([noon.sunUp, noon.day, noon.night], [1, 1, 0]);
  assert.ok(dusk.sunUp === 0 && dusk.day > .1 && dusk.day < 1 && dusk.night < .5, 'twilight after sunset');
  assert.ok(night.night === 1 && night.day === 0);
  assert.ok(night.moonElevation > 20, 'the full moon is up at night');
  assert.ok(night.moon.y > .3 && Math.abs(night.moon.length() - 1) < 1e-9);
  assert.ok(timeOfDay(26).hours === 2 && timeOfDay(-1).hours === 23, 'hours wrap');
});

test('the clock reads hours and minutes', () => {
  assert.equal(clockText(PRESET_HOURS.clear), '14:32');
  assert.equal(clockText(7.25), '07:15');
  assert.equal(clockText(24), '00:00');
  assert.equal(HOURS.max, 24);
});

test('the time of day is saved: null keeps the preset\'s hour, and it is bounded', () => {
  assert.equal(defaultSettings().time, null);
  assert.equal(normalizeSettings({}).time, null);
  assert.equal(normalizeSettings({ time: 22 }).time, 22);
  assert.equal(normalizeSettings({ time: 21.6 }).time, 21.5, 'quarter hours');
  assert.equal(normalizeSettings({ time: 99 }).time, TIME.max);
  assert.equal(normalizeSettings({ time: 'noon' }).time, null);
});

test('the stars are deterministic, crowd into the Milky Way, and are mostly faint', () => {
  const a = starField(2000), b = starField(2000);
  assert.deepEqual(a.dirs, b.dirs);
  let faint = 0;
  for (let i = 0; i < 2000; i++) {
    const len = Math.hypot(a.dirs[i * 3], a.dirs[i * 3 + 1], a.dirs[i * 3 + 2]);
    assert.ok(Math.abs(len - 1) < 1e-5);
    if (a.light[i * 2] < .5) faint++;
  }
  assert.ok(faint > 1200, `${faint} faint stars`);
  assert.ok(STARS.count >= 3000);
});

test('the night sky shows at night, and only the moon by day when it is up', () => {
  const scene = new THREE.Scene(), sky = createNightSky(scene);
  sky.update(timeOfDay(12.5));
  assert.equal(sky.visible, false, 'noon: no stars, the moon is down');
  sky.update(timeOfDay(22), 3);
  assert.equal(sky.visible, true);
  const [dome, stars, moon] = sky.group.children;
  assert.ok(dome.visible && stars.visible && moon.visible);
  assert.ok(dome.renderOrder < stars.renderOrder && stars.renderOrder < moon.renderOrder && moon.renderOrder < -2, 'behind the clouds');
});
