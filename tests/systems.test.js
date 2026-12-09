import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { Autopilot } from '../src/autopilot.js';
import { Systems, burnRate, enduranceHours, glideRange, glideRatio, ENDURANCE_HOURS, GLIDE_RATIO, RESTART_TIME } from '../src/systems.js';

const dt = 1 / 120;
const fly = (flight, systems, seconds, inputs = () => ({})) => {
  for (let i = 0; i < seconds * 120; i++) flight.update(dt, systems.step(flight.state, flight.type, dt, inputs(flight)));
};

test('every type has fuel endurance and a glide ratio; burn grows with power', () => {
  for (const id of Object.keys(FLEET)) {
    assert.equal(enduranceHours(FLEET[id]), ENDURANCE_HOURS[id], `${id} endurance`);
    assert.equal(glideRatio(FLEET[id]), GLIDE_RATIO[id], `${id} glide`);
    assert.ok(Math.abs(burnRate(FLEET[id], 0.72) * enduranceHours(FLEET[id]) * 3600 - 1) < 1e-9, `${id}: full tanks last its endurance at cruise`);
    assert.ok(burnRate(FLEET[id], 1) > burnRate(FLEET[id], 0.72) && burnRate(FLEET[id], 0) > 0);
  }
  assert.equal(glideRange(FLEET.trainer, 1000), 9000);
  assert.ok(glideRange(FLEET.motorglider, 1000) > glideRange(FLEET.trainer, 1000) * 2, 'the glider glides furthest');
});

test('an engine failure holds the throttle at idle, even against the autothrottle, and the aircraft glides down', () => {
  for (const id of ['trainer', 'airliner', 'jet', 'bush']) {
    const flight = new FlightController(() => 78, id), s = flight.state, systems = new Systems(), ap = new Autopilot();
    ap.engage(flight); ap.toggleAutothrottle(flight);
    const y0 = s.position.y;
    systems.fail('engine', 'failure');
    for (let i = 0; i < 120 * 40; i++) flight.update(dt, systems.step(s, flight.type, dt, ap.command(flight, dt, {})));
    assert.ok(s.throttle < 0.01 && s.spool < 0.1, `${id} engine spooled down: ${s.spool.toFixed(2)}`);
    assert.ok(s.position.y < y0 - 20 || ap.lastEvent === 'stall', `${id} descends without power`);
  }
});

test('fuel runs out into an engine failure; a restart needs fuel and takes its time', () => {
  const flight = new FlightController(() => 78, 'trainer'), systems = new Systems();
  systems.fuel = 0.00002;
  fly(flight, systems, 2);
  assert.ok(systems.engineFailed && systems.cause === 'fuel' && systems.fuel === 0);
  assert.ok(systems.beginRestart());
  fly(flight, systems, RESTART_TIME + 1);
  assert.ok(systems.engineFailed, 'no fuel, no restart');
  assert.equal(systems.events.at(-1).cause, 'restart-failed');
  const again = new Systems(); again.fail('engine'); again.beginRestart();
  const other = new FlightController(() => 78, 'trainer');
  fly(other, again, RESTART_TIME / 2);
  assert.ok(again.engineFailed, 'still restarting halfway');
  fly(other, again, RESTART_TIME);
  assert.ok(!again.engineFailed && again.events.at(-1).cause === 'restarted');
});

test('a random failure arrives once, at its time; flaps can jam; repair clears it', () => {
  const flight = new FlightController(() => 78, 'trainer'), systems = new Systems();
  systems.armRandom(60, 0.5);
  fly(flight, systems, 34);
  assert.ok(!systems.anyFailure, 'not before its time');
  fly(flight, systems, 2);
  assert.ok(systems.engineFailed && systems.cause === 'random' && !systems.random);
  const jammed = new Systems(); jammed.fail('flaps');
  assert.equal(jammed.flapsWork(), false);
  assert.equal(jammed.fail('flaps'), false, 'once');
  jammed.repair();
  assert.ok(jammed.flapsWork() && !jammed.anyFailure);
});

test('cruising normally burns fuel slowly and changes nothing else', () => {
  const a = new FlightController(() => 78, 'airliner'), b = new FlightController(() => 78, 'airliner'), systems = new Systems();
  for (let i = 0; i < 120 * 30; i++) { a.update(dt, systems.step(a.state, a.type, dt, {})); b.update(dt, {}); }
  assert.ok(a.state.position.distanceTo(b.state.position) < 1e-9, 'identical flight');
  assert.ok(systems.fuel < 1 && systems.fuel > 0.99);
});
