import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { gustLift, GUST_LIFT_TIME } from '../src/handling.js';

const FIXED_WING = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft);

// 60 s hands-off at cruise in a wind preset: the standard deviation of vertical speed and the altitude range.
function ride(id, wind) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  flight.setWind(wind, { immediate: true });
  const y0 = s.position.y; let lo = 0, hi = 0, sum = 0, sum2 = 0, n = 0;
  for (let i = 0; i < 120 * 60; i++) {
    flight.update(1 / 120, {});
    lo = Math.min(lo, s.position.y - y0); hi = Math.max(hi, s.position.y - y0);
    if (i > 120 * 5) { sum += s.verticalSpeed; sum2 += s.verticalSpeed ** 2; n++; }
  }
  return { spread: Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2)), range: hi - lo, state: s };
}

test('a gust along the path changes lift by 2 × change / airspeed: slow aircraft feel it most', () => {
  assert.ok(Math.abs(gustLift(2, 40) - 2 * 9.81 * 2 / 40 * GUST_LIFT_TIME) < 1e-12);
  assert.ok(gustLift(-2, 40) < 0, 'a lull drops the aircraft');
  assert.ok(gustLift(2, 30) > gustLift(2, 120) * 3.9, 'a slow aircraft takes four times the kick of one four times as fast');
  assert.equal(gustLift(2, 5), gustLift(2, 10), 'the airspeed is floored, so a near-stopped aircraft is not flung');
});

test('steady wind and calm air stay smooth; gusts bounce light aircraft more than heavy ones', () => {
  for (const id of FIXED_WING) {
    for (const wind of ['calm', 'breeze']) assert.ok(ride(id, wind).spread < 1e-6, `${id} in ${wind}`);
    const gusts = ride(id, 'gusts');
    assert.ok(gusts.spread > 0.05 && gusts.spread < 1.5 && !gusts.state.crashed, `${id}: ${gusts.spread.toFixed(2)} m/s`);
  }
  const ultralight = ride('ultralight', 'gusts'), trainer = ride('trainer', 'gusts'), widebody = ride('widebody', 'gusts');
  assert.ok(ultralight.spread > trainer.spread && trainer.spread > widebody.spread * 2,
    `${ultralight.spread.toFixed(2)} > ${trainer.spread.toFixed(2)} > 2 × ${widebody.spread.toFixed(2)} m/s`);
  assert.ok(ultralight.range > 2.5, `the ultralight rises and falls ${ultralight.range.toFixed(1)} m`);
});

test('the gust kick fades, and the wheels clear it', () => {
  const flight = new FlightController(() => 78, 'trainer'), s = flight.state;
  s.gustLift = 2;
  // Calm air adds no new kicks; an update covers at most 0.25 s, so step it at 120 Hz.
  for (let i = 0; i < GUST_LIFT_TIME * 120; i++) flight.update(1 / 120, {});
  assert.ok(Math.abs(s.gustLift - 2 * Math.exp(-1)) < 1e-9, `decays to e^-1 in ${GUST_LIFT_TIME} s: ${s.gustLift}`);
  assert.equal(flight.reset().gustLift, 0);
  s.gustLift = 2;
  flight.runwayStart(0, 78 + (FLEET.trainer.groundClearance ?? 2.8), 0);
  flight.update(1 / 120, {});
  assert.equal(s.gustLift, 0);
});
