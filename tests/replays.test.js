import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightRecorder, RECORDER } from '../src/flight-recorder.js';
import { REPLAY_CAMERAS, REPLAY_SPEEDS, chasePose, flybyAnchor, flybyPassed, towerSpot, towerFov, clockText } from '../src/replay-cameras.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
const state = (t, x, extra = {}) => ({ flightTime: t, aircraft: 'jet', position: { x, y: 600, z: -x }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, heading: 0, airspeed: 100, ...extra });

test('the recorder samples at its rate and keeps only the last five minutes', () => {
  const r = new FlightRecorder({ rate: 10, seconds: 2 });
  for (let i = 0; i <= 100; i++) r.record(state(i * .025, i));   // 40 Hz in, 10 Hz kept
  assert.equal(r.count, 21, '2.5 s at 10 Hz (26 samples) capped to the last 2 s (21)');
  near(r.end, 2.5, 1e-9, 'newest kept'); near(r.duration, 2, 1e-9, 'oldest dropped');
  assert.equal(RECORDER.rate * RECORDER.seconds, 4500);
});

test('the recorder interpolates position, attitude, heading and keeps discrete states', () => {
  const r = new FlightRecorder();
  const s = Math.SQRT1_2;
  r.record(state(0, 0, { heading: 6.2, gearDown: false }));
  r.record(state(1, 100, { heading: .1, gearDown: true, quaternion: { x: 0, y: s, z: 0, w: s } }));
  const m = r.sample(.5);
  near(m.position.x, 50, 1e-9, 'halfway'); near(m.position.z, -50, 1e-9, 'halfway z');
  near(m.quaternion.y, Math.sin(Math.PI / 8), 1e-9, 'slerped halfway to 90°'); near(Math.hypot(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w), 1, 1e-9, 'unit');
  near(m.heading, ((6.2 + .1 + 2 * Math.PI) / 2) % (2 * Math.PI), 1e-9, 'heading turns the short way through north');
  assert.equal(r.sample(.4).gearDown, false); assert.equal(r.sample(.6).gearDown, true, 'nearest sample for the gear');
  near(r.sample(-5).position.x, 0, 1e-9, 'clamped to the start'); near(r.sample(99).position.x, 100, 1e-9, 'clamped to the end');
  assert.equal(new FlightRecorder().sample(0), null, 'nothing recorded');
});

test('a restart or a new aircraft starts a new recording', () => {
  const r = new FlightRecorder();
  for (let i = 0; i < 30; i++) r.record(state(i / 10, i));
  r.record(state(.05, 0)); assert.equal(r.count, 1, 'clock ran backwards');
  for (let i = 1; i < 10; i++) r.record(state(i / 10, i));
  r.record({ ...state(1.2, 0), aircraft: 'helicopter' }); assert.equal(r.count, 1, 'new aircraft');
  const route = new FlightRecorder(); for (let i = 0; i <= 45; i++) route.record(state(i / 15, i));
  assert.deepEqual(route.route(1).map(p => p.t), [0, 1, 2, 3], 'one point a second');
});

test('replay cameras: chase behind, flyby beside the track ahead, tower at the nearest field', () => {
  const c = chasePose({ x: 0, y: 500, z: 0 }, 0, 10);
  assert.ok(c.position.z > 0 && c.position.y > 500, 'behind a north-heading aircraft (south) and above');
  const a = flybyAnchor({ position: { x: 0, y: 500, z: -1000 }, heading: 0 }, 10, 1);
  assert.ok(a.x > 0 && a.z === -1000, 'to the right of the track ahead');
  assert.equal(flybyPassed(a, { x: 0, y: 500, z: -900 }, 0, 10), false, 'still approaching');
  assert.equal(flybyPassed(a, { x: 0, y: 500, z: -1100 }, 0, 10), true, 'gone past');
  const spot = towerSpot([{ x: 0, z: 0, elevation: 100, heading: 0 }, { x: 50000, z: 0, elevation: 10, heading: 0 }], { x: 40000, y: 600, z: 0 });
  assert.equal(spot.airport.x, 50000); near(spot.y, 38, 1e-9, '28 m above the field'); near(spot.x, 50260, 1e-9, 'beside the runway');
  assert.ok(towerFov(5000, 10) < towerFov(500, 10), 'zooms in with distance'); assert.equal(towerFov(1e7, 10), 2); assert.equal(towerFov(1, 10), 55);
  assert.equal(towerSpot([], { x: 0, z: 0 }), null);
});

test('timeline text and controls', () => {
  assert.equal(clockText(0), '0:00'); assert.equal(clockText(125.9), '2:05'); assert.equal(clockText(-3), '0:00');
  assert.deepEqual(REPLAY_CAMERAS.map(c => c.key), ['1', '2', '3', '4']);
  assert.ok(REPLAY_SPEEDS.includes(1));
});
