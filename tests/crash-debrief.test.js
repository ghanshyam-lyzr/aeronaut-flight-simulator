import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { crashDebrief } from '../src/crash-debrief.js';

const jet = FLEET.jet, heli = FLEET.helicopter, f = jet.flight;
const impact = (o = {}) => ({ speed: f.maxTouchdownSpeed * 0.8, sink: f.maxTouchdownSink * 0.6, bank: 0, pitch: 0.05, gearDown: true, ...o });
const fly = (flight, seconds) => { for (let t = 0; t < seconds; t += 1 / 120) flight.update(1 / 120, {}); return flight.state; };

test('a firm arrival names the hard landing and flags only the sink rate', () => {
  const d = crashDebrief(impact({ sink: f.maxTouchdownSink * 1.4 }), jet);
  assert.equal(d.kind, 'landing');
  assert.equal(d.title, 'Hard landing');
  assert.match(d.advice, /flare/);
  assert.deepEqual(d.metrics.map(m => [m.id, m.over]), [['sink', true], ['speed', false], ['bank', false]]);
  const sink = d.metrics[0];
  assert.equal(sink.limit, Math.round(f.maxTouchdownSink * 196.85));
  assert.ok(sink.value > sink.limit);
});

test('gear-up landings lead with the gear, then the next broken limit', () => {
  const d = crashDebrief(impact({ gearDown: false, speed: f.maxTouchdownSpeed * 1.1 }), jet);
  assert.equal(d.title, 'Landed with the gear up');
  assert.match(d.advice, /gear \(G\)/);
  assert.match(d.advice, /approach speed/);
});

test('a dipped wing and fixed gear never blame the gear', () => {
  const type = Object.values(FLEET).find(t => t.fixedGear), l = type.flight;
  const d = crashDebrief({ speed: l.maxTouchdownSpeed * 0.8, sink: l.maxTouchdownSink * 0.6, bank: -0.4, pitch: 0.05, gearDown: false }, type);
  assert.equal(d.title, 'Wingtip caught the ground');
  assert.equal(d.metrics.find(m => m.id === 'bank').over, true);
  assert.doesNotMatch(d.advice, /gear/);
});

test('far beyond the landing limits, or in a dive, is a terrain collision', () => {
  assert.equal(crashDebrief(impact({ sink: f.maxTouchdownSink * 4 }), jet).kind, 'terrain');
  assert.equal(crashDebrief(impact({ pitch: -0.5, gearDown: false }), jet).title, 'Flew into terrain');
});

test('water is named before any limit', () => {
  const d = crashDebrief(impact({ sink: f.maxTouchdownSink * 1.5 }), jet, { water: true });
  assert.equal(d.title, 'Into the water');
  assert.match(crashDebrief({ speed: 1, sink: 1, bank: 0, pitch: 0, gearDown: true }, heli, { water: true }).advice, /dry, level ground/);
  const dive = crashDebrief(impact({ sink: f.maxTouchdownSink * 20 }), jet, { water: true });
  assert.equal(dive.title, 'Flew into the water');
  assert.match(dive.advice, /AGL/);
});

test('helicopters within every limit were tipped by a slope', () => {
  const h = heli.flight;
  const d = crashDebrief({ speed: h.maxTouchdownSpeed * 0.5, sink: h.maxTouchdownSink * 0.5, bank: 0.05, pitch: 0.02, gearDown: true }, heli);
  assert.equal(d.kind, 'slope');
  assert.equal(d.metrics[1].label, 'Ground speed');
  assert.equal(crashDebrief({ speed: 1, sink: 1, bank: 0, pitch: 0.3, gearDown: true }, heli).title, 'Not level at touchdown');
});

test('no recorded impact still gives a usable card', () => {
  const d = crashDebrief(undefined, jet);
  assert.equal(d.title, 'Flight ended');
  assert.deepEqual(d.metrics, []);
});

test('a real gear-up touchdown in the flight model debriefs as gear up', () => {
  const flight = new FlightController(() => 78);
  flight.state.position.y = 80.81;
  Object.assign(flight.state, { speed: f.maxTouchdownSpeed * 0.8, gearDown: false, verticalSpeed: -1, pitch: 0.03 });
  const s = fly(flight, 0.2);
  assert.equal(s.crashed, true);
  assert.equal(crashDebrief(s.touchdown, flight.type).title, 'Landed with the gear up');
});

test('a real steep impact in the flight model debriefs as terrain', () => {
  const flight = new FlightController(() => 78);
  flight.state.position.y = 80.81;
  flight.state.verticalSpeed = -12;
  const s = fly(flight, 0.2);
  assert.equal(s.crashed, true);
  const d = crashDebrief(s.touchdown, flight.type);
  assert.equal(d.kind, 'terrain');
  assert.ok(d.metrics[0].value > 2000);
});

test('on touch screens the tips name the on-screen buttons instead of keys', () => {
  const keys = crashDebrief(impact({ gearDown: false, speed: f.maxTouchdownSpeed * 1.1 }), jet);
  const touch = crashDebrief(impact({ gearDown: false, speed: f.maxTouchdownSpeed * 1.1 }), jet, { touch: true });
  assert.match(keys.advice, /\(G\)/);
  assert.match(keys.advice, /\(F\)/);
  assert.match(touch.advice, /the Gear button/);
  assert.match(touch.advice, /the Flaps button/);
  assert.doesNotMatch(touch.advice, /\(G\)|\(F\)|with [ASDW]\b/);
  const level = crashDebrief(impact({ bank: 0.4, sink: f.maxTouchdownSink * 1.2 }), jet, { touch: true });
  assert.doesNotMatch(level.advice, /with [ASDW]\b|A \/ D/);
});

test('metric debriefs show sink in m/s and speed in km/h against the same limits', () => {
  const d = crashDebrief(impact({ sink: f.maxTouchdownSink * 1.4 }), jet, { units: 'metric' });
  const [sink, speed] = d.metrics;
  assert.equal(sink.unit, 'm/s');
  assert.equal(sink.limit, Math.round(f.maxTouchdownSink * 10) / 10);
  assert.equal(sink.value, Math.round(f.maxTouchdownSink * 1.4 * 10) / 10);
  assert.equal(sink.over, true);
  assert.equal(speed.unit, 'km/h');
  assert.equal(speed.limit, Math.round(f.maxTouchdownSpeed * 3.6));
  assert.equal(crashDebrief(impact(), jet).metrics[0].unit, 'fpm', 'aviation stays the default');
});
