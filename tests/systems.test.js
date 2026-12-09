import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { Autopilot } from '../src/autopilot.js';
import { Systems, ENGINES, engineCount, BATTERY_SECONDS, LOW_FUEL, GYRO_DRIFT, burnRate, enduranceHours, glideRange, glideRatio, ENDURANCE_HOURS, GLIDE_RATIO, RESTART_TIME } from '../src/systems.js';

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

test('one engine out on a twin: half the thrust, a yaw towards the dead engine that rudder or the autopilot holds', () => {
  for (const id of ['airliner', 'twin', 'commuter']) {
    const run = mode => {
      const flight = new FlightController(() => 78, id), s = flight.state, systems = new Systems().configure(flight.type), ap = new Autopilot();
      if (mode === 'ap') { ap.engage(flight); ap.toggleAutothrottle(flight); }
      const h0 = s.heading;
      assert.ok(systems.failEngine(0) && systems.partialFailure && !systems.engineFailed);
      for (let i = 0; i < 120 * 30; i++) {
        let inputs = mode === 'ap' ? ap.command(flight, dt, {}) : {};
        if (mode === 'rudder') inputs = { ...inputs, yaw: -systems.asymmetry };
        flight.update(dt, systems.step(s, flight.type, dt, inputs));
      }
      return { turn: Math.atan2(Math.sin(s.heading - h0), Math.cos(s.heading - h0)) * 180 / Math.PI, s, systems, ap };
    };
    const free = run('free'), rudder = run('rudder'), auto = run('ap');
    assert.ok(free.turn < -8, `${id} yaws left towards dead engine 1: ${free.turn.toFixed(1)}°`);
    assert.ok(Math.abs(free.s.throttle - 0.36) < 0.03, `${id} thrust halves (lever 0.72 → 0.36): ${free.s.throttle.toFixed(2)}`);
    assert.ok(Math.abs(rudder.turn) < 1, `${id} rudder holds the heading: ${rudder.turn.toFixed(1)}°`);
    assert.ok(Math.abs(auto.turn) < 5 && auto.ap.engaged, `${id} autopilot holds the heading: ${auto.turn.toFixed(1)}°`);
    assert.ok(auto.s.bank > 0.02, `${id} autopilot banks towards the live engine`);
    assert.ok(auto.systems.lever > 0.9, `${id} autothrottle pushes the live engine to full`);
  }
});

test('engine counts, centreline thrust, the last engine, random picks and restarts', () => {
  assert.equal(engineCount(FLEET.trainer), 1);
  assert.equal(engineCount(FLEET.helicopter), 1, 'rotorcraft count as one engine');
  assert.equal(engineCount(FLEET.cargo), 4);
  for (const id of Object.keys(ENGINES)) assert.ok(FLEET[id], `${id} exists`);
  // Push-pull: centreline engines, no yaw.
  const pp = new FlightController(() => 78, 'pushpull'), ps = new Systems().configure(pp.type);
  ps.failEngine(1);
  fly(pp, ps, 10);
  assert.equal(Math.abs(ps.asymmetry), 0);
  // Both engines of a twin: a full engine failure.
  const tw = new Systems().configure(FLEET.twin);
  tw.failEngine(0); tw.failEngine(1);
  assert.ok(tw.engineFailed && tw.deadEngines === 2);
  // A random failure on a quad takes one engine.
  const q = new FlightController(() => 78, 'cargo'), qs = new Systems();
  qs.armRandom(60, 0.5);
  fly(q, qs, 36);
  assert.equal(qs.deadEngines, 1); assert.ok(!qs.engineFailed && qs.cause === '');
  // A restart brings it back.
  qs.beginRestart();
  fly(q, qs, RESTART_TIME + 1);
  assert.ok(!qs.anyFailure && qs.events.at(-1).cause === 'restarted');
});

test('an alternator failure runs the battery down, then the power is gone', () => {
  const flight = new FlightController(() => 78, 'trainer'), systems = new Systems();
  systems.fail('electrical');
  assert.ok(systems.powered && systems.anyFailure);
  fly(flight, systems, BATTERY_SECONDS / 2);
  assert.ok(systems.powered && Math.abs(systems.battery - BATTERY_SECONDS / 2) < 0.1, 'half the battery left');
  fly(flight, systems, BATTERY_SECONDS / 2 + 1);
  assert.ok(!systems.powered && systems.battery === 0);
  assert.equal(systems.events.at(-1).cause, 'battery-flat');
  assert.equal(systems.snapshot().powered, false);
  systems.repair();
  assert.ok(systems.powered && !systems.anyFailure);
});

test('a failed gyro drifts away from the truth, is flagged past a few degrees, and never changes the flight', () => {
  const a = new FlightController(() => 78, 'airliner'), b = new FlightController(() => 78, 'airliner'), systems = new Systems();
  systems.fail('attitude');
  assert.ok(!systems.attitudeFlagged, 'silent at first');
  for (let i = 0; i < 120 * 2; i++) { a.update(dt, systems.step(a.state, a.type, dt, {})); b.update(dt, {}); }
  assert.ok(!systems.attitudeFlagged, 'still silent after 2 s');
  for (let i = 0; i < 120 * 30; i++) { a.update(dt, systems.step(a.state, a.type, dt, {})); b.update(dt, {}); }
  const shown = systems.indicatedAttitude(a.state);
  assert.ok(systems.attitudeFlagged);
  assert.ok(Math.abs(shown.bank - a.state.bank) > 20 * Math.PI / 180 && Math.abs(shown.bank - a.state.bank) <= GYRO_DRIFT.maxBank + 1e-9, 'the shown bank wandered');
  assert.ok(a.state.position.distanceTo(b.state.position) < 1e-9, 'the aircraft itself flies on unchanged');
});

test('low fuel warns once below the reserve, and the random failure can take power or the gyro', () => {
  const flight = new FlightController(() => 78, 'trainer'), systems = new Systems();
  systems.fuel = LOW_FUEL + 0.00001;
  fly(flight, systems, 3);
  assert.ok(systems.lowFuel && systems.events.filter(e => e.cause === 'low-fuel').length === 1);
  fly(flight, systems, 3);
  assert.equal(systems.events.filter(e => e.cause === 'low-fuel').length, 1, 'once');
  const picks = [0.8, 0.95].map(seed => { const s = new Systems(); s.armRandom(60, seed); return s.random.system; });
  assert.deepEqual(picks, ['electrical', 'attitude']);
});
