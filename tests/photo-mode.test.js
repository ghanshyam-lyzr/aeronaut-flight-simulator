import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_SLIDERS, LOOK_PRESETS, NEUTRAL_LOOK, normalizeLook, lookFilter, lookExposure, warmthOverlay, vignetteStrength, blurRadius,
  LENS, lensFov, orbitOffset, FRAMES, frameRect } from '../src/photo-look.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('the neutral look changes nothing', () => {
  assert.equal(lookFilter(NEUTRAL_LOOK), 'contrast(1.000) saturate(1.000)');
  assert.equal(lookExposure(1.05, NEUTRAL_LOOK), 1.05);
  assert.equal(warmthOverlay(NEUTRAL_LOOK), null);
  assert.equal(vignetteStrength(NEUTRAL_LOOK), 0); assert.equal(blurRadius(NEUTRAL_LOOK, 720), 0);
});

test('looks are clamped to their sliders and presets stay inside them', () => {
  const wild = normalizeLook({ exposure: 9, contrast: -400, saturation: 'x', warmth: 12, vignette: -3, blur: 500, junk: 1 });
  assert.deepEqual(Object.keys(wild), LOOK_SLIDERS.map(s => s.key), 'only known keys');
  assert.deepEqual([wild.exposure, wild.contrast, wild.saturation, wild.warmth, wild.vignette, wild.blur], [1.5, -50, 0, 12, 0, 100]);
  for (const p of LOOK_PRESETS) assert.deepEqual(normalizeLook(p.look), { ...NEUTRAL_LOOK, ...p.look }, `${p.id} within range`);
  assert.deepEqual(LOOK_PRESETS.find(p => p.id === 'natural').look, NEUTRAL_LOOK);
  assert.equal(new Set(LOOK_PRESETS.map(p => p.id)).size, LOOK_PRESETS.length);
});

test('each look control does what it says', () => {
  near(lookExposure(1, { exposure: 1 }), 2, 1e-12, '+1 EV doubles'); near(lookExposure(1, { exposure: -1 }), .5, 1e-12, '−1 EV halves');
  assert.equal(lookFilter({ contrast: 20, saturation: -100 }), 'contrast(1.200) saturate(0.000)', 'noir is grey');
  assert.match(warmthOverlay({ warmth: 50 }).color, /255, 150/); assert.match(warmthOverlay({ warmth: -50 }).color, /60, 140, 255/);
  near(warmthOverlay({ warmth: 25 }).alpha, warmthOverlay({ warmth: -25 }).alpha, 1e-12, 'symmetric strength');
  assert.ok(vignetteStrength({ vignette: 100 }) <= .85);
  near(blurRadius({ blur: 100 }, 900), 10, 1e-12, 'blur scales with the view');
});

test('the lens maps focal length to field of view like a full-frame camera', () => {
  near(lensFov(24 / (2 * Math.tan(Math.PI / 6))), 60, 1e-9, '~20.8 mm gives 60°');
  assert.ok(lensFov(14) > lensFov(35) && lensFov(35) > lensFov(200), 'longer lens, narrower view');
  assert.equal(lensFov(5), lensFov(LENS.min)); assert.equal(lensFov(900), lensFov(LENS.max));
});

test('the orbit puts the camera behind and above at yaw 0, at the asked distance', () => {
  const o = orbitOffset(0, 0, .3, 50);
  near(Math.hypot(o.x, o.y, o.z), 50, 1e-9, 'distance'); near(o.x, 0, 1e-9, 'centred'); assert.ok(o.z > 0, 'behind a north-facing aircraft is south (+z)'); assert.ok(o.y > 0, 'above');
  const side = orbitOffset(Math.PI / 2, 0, 0, 10); near(side.x, -10, 1e-9, 'behind an east-facing aircraft is west');
  near(orbitOffset(0, 0, 3, 10).y, Math.sin(1.45) * 10, 1e-9, 'pitch clamped short of straight down');
});

test('frames crop to the largest centred rectangle of their aspect', () => {
  assert.deepEqual(frameRect(null, 1280, 720), { x: 0, y: 0, w: 1280, h: 720 });
  const cinema = frameRect(2.39, 1280, 720); near(cinema.w, 1280, 1e-9, 'full width'); near(cinema.h, 1280 / 2.39, 1e-9, 'letterboxed'); near(cinema.y, (720 - 1280 / 2.39) / 2, 1e-9, 'centred');
  const portrait = frameRect(.8, 1280, 720); near(portrait.h, 720, 1e-9, 'full height'); near(portrait.w, 576, 1e-9, '4:5'); near(portrait.x, 352, 1e-9, 'centred');
  for (const f of FRAMES) { const r = frameRect(f.aspect, 390, 844); assert.ok(r.w <= 390 + 1e-9 && r.h <= 844 + 1e-9 && r.x >= -1e-9 && r.y >= -1e-9, `${f.id} fits a phone`); }
});
