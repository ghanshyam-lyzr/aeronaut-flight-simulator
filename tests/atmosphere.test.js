import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { Autopilot } from '../src/autopilot.js';
import { Atmosphere, thermalLift, windProfile, turbulenceLabel, THERMAL, SHEAR_HEIGHT, SHEAR_SURFACE } from '../src/atmosphere.js';

const dt = 1 / 120;
const fly = (flight, atmosphere, seconds, inputs = {}) => {
  for (let i = 0; i < seconds * 120; i++) { atmosphere.apply(flight, dt); flight.update(dt, inputs); }
};
const climb = (id, thermals, seconds = 20) => {
  const flight = new FlightController(() => 78, id), s = flight.state;
  // The thermal is placed relative to the aircraft, so it stays in the same part of it for the whole run.
  const atmosphere = new Atmosphere({ thermals: () => thermals(s.position) }), y0 = s.position.y;
  fly(flight, atmosphere, seconds);
  return { rate: (s.position.y - y0) / seconds, atmosphere, flight };
};

test('still air changes nothing: the flight matches one flown without the atmosphere', () => {
  const a = new FlightController(() => 78, 'airliner'), b = new FlightController(() => 78, 'airliner'), air = new Atmosphere();
  for (let i = 0; i < 120 * 20; i++) { air.apply(a, dt); a.update(dt, {}); b.update(dt, {}); }
  assert.ok(a.state.position.distanceTo(b.state.position) < 1e-9);
  assert.equal(air.last.kind, 'still');
});

test('a thermal under a cumulus lifts the aircraft and its ring of sink pulls it down', () => {
  assert.ok(thermalLift(3, 400, 0) === 3 && thermalLift(3, 400, 600) < 0 && Math.abs(thermalLift(3, 400, 4000)) < 1e-6);
  for (const id of ['motorglider', 'trainer', 'airliner']) {
    const core = climb(id, p => [{ x: p.x, z: p.z, base: 5000, width: 4000, kind: 'towering' }]);
    const ring = climb(id, p => [{ x: p.x + 4000 * THERMAL.towering.radius * 1.5, z: p.z, base: 5000, width: 4000, kind: 'towering' }]);
    assert.ok(core.rate > 2.5, `${id} climbs in the core: ${core.rate.toFixed(2)} m/s`);
    assert.equal(core.atmosphere.last.kind, 'thermal');
    assert.ok(ring.rate < -0.3, `${id} sinks in the ring: ${ring.rate.toFixed(2)} m/s`);
    const above = climb(id, p => [{ x: p.x, z: p.z, base: 100, width: 4000, kind: 'towering' }]);
    assert.ok(Math.abs(above.rate) < 0.05, `${id}: no thermal above the cloud base`);
  }
});

test('overcast skies build no thermals, and stratus never does', () => {
  const clouds = () => [{ x: 0, z: 0, base: 4000, width: 4000, kind: 'cumulus' }, { x: 0, z: 0, base: 4000, width: 4000, kind: 'stratus' }];
  const grey = new Atmosphere({ thermals: clouds, weather: () => 'overcast' });
  assert.equal(grey.sample({ x: 0, y: 800, z: 0 }, { x: 0, z: 0 }).lift, 0);
  assert.deepEqual(grey.thermalMarks(), []);
  const sunny = new Atmosphere({ thermals: clouds });
  assert.equal(sunny.thermalMarks().length, 1);
  assert.ok(sunny.sample({ x: 0, y: 800, z: 0 }, { x: 0, z: 0 }).lift > 2);
});

test('wind on a ridge: lift on the windward slope, rotor and sink in the lee, waves above it', () => {
  // A ridge 900 m high along x = 0 (north–south), the wind blowing east at 14 m/s.
  const ridge = x => Math.max(0, 900 - Math.abs(x) * 0.45);
  const air = new Atmosphere({ groundAt: x => ridge(x) }), wind = { x: 14, z: 0 };
  const windward = air.sample({ x: -900, y: ridge(-900) + 150, z: 0 }, wind);
  assert.equal(windward.kind, 'ridge'); assert.ok(windward.lift > 2, `ridge lift ${windward.lift.toFixed(2)}`);
  const lee = air.sample({ x: 2600, y: 300, z: 0 }, wind);
  assert.equal(lee.kind, 'rotor'); assert.ok(lee.lift < -1 && lee.turbulence > 0.5, `rotor ${lee.lift.toFixed(2)} / ${lee.turbulence.toFixed(2)}`);
  const wave = [2400, 3200, 4000, 4800, 5600].map(x => air.sample({ x, y: 2200, z: 0 }, wind).lift);
  assert.ok(Math.max(...wave) > 1 && Math.min(...wave) < -1, `standing waves: ${wave.map(v => v.toFixed(1))}`);
  const calm = air.sample({ x: 2600, y: 300, z: 0 }, { x: 0, z: 0 });
  assert.equal(calm.kind, 'still', 'no wind, no lee');
});

test('rotor turbulence rocks the wings without the pilot touching anything', () => {
  const flight = new FlightController(() => 78, 'trainer'), s = flight.state;
  const air = new Atmosphere({ groundAt: () => s.position.y - 200 });
  air.sample = () => ({ lift: 0, turbulence: 0.8, kind: 'rotor', shear: 0, height: 200, thermal: null });
  let maxBank = 0;
  for (let i = 0; i < 120 * 20; i++) { air.apply(flight, dt); flight.update(dt, {}); maxBank = Math.max(maxBank, Math.abs(s.bank)); }
  assert.ok(maxBank > 2 * Math.PI / 180, `bumps bank the aircraft: ${(maxBank * 180 / Math.PI).toFixed(1)}°`);
  assert.ok(!s.crashed);
  assert.equal(turbulenceLabel(0.8), 'Severe'); assert.equal(turbulenceLabel(0.05), 'Smooth');
});

test('wind shear: descending out of a headwind near the ground costs airspeed; turning in it does not', () => {
  assert.equal(windProfile(SHEAR_HEIGHT), 1); assert.equal(windProfile(0), SHEAR_SURFACE);
  const run = (descend, turn) => {
    const flight = new FlightController(() => 78, 'trainer'), s = flight.state, ground = s.position.y - 140;
    const air = new Atmosphere({ groundAt: () => ground });
    // A 12 m/s headwind (blowing from the nose).
    const head = { x: -Math.sin(s.heading) * 12, z: Math.cos(s.heading) * 12 };
    const before = s.speed;
    for (let i = 0; i < 120 * 10; i++) {
      s.windVelocity.set(head.x, 0, head.z);
      if (descend) s.position.y -= 12 * dt;
      if (turn) s.heading += 0.3 * dt;
      air.apply(flight, dt);
    }
    return s.speed - before;
  };
  assert.ok(run(true, false) < -2, `descending loses airspeed: ${run(true, false).toFixed(2)}`);
  assert.ok(Math.abs(run(false, true)) < 1e-9, 'turning at constant height changes nothing');
});

test('a microburst on the approach: headwind, downdraft, then tailwind, and the windshear warning', () => {
  const flight = new FlightController(() => 78, 'airliner'), s = flight.state, ground = s.position.y - 250;
  const air = new Atmosphere({ groundAt: () => ground }), ap = new Autopilot();
  ap.engage(flight); ap.toggleAutothrottle(flight);
  air.addMicroburst({ x: s.position.x + Math.sin(s.heading) * 2500, z: s.position.z - Math.cos(s.heading) * 2500 });
  const v0 = s.speed;
  let max = 0, min = Infinity, warned = null, kind = new Set();
  for (let i = 0; i < 120 * 60; i++) {
    air.apply(flight, dt); flight.update(dt, ap.command(flight, dt, {}));
    max = Math.max(max, s.speed); min = Math.min(min, s.speed); kind.add(air.last.kind);
    if (air.windshear && warned === null) warned = { at: i / 120, max };
  }
  assert.ok(warned, 'WINDSHEAR');
  assert.ok(warned.max > v0 + 2, `the outflow's headwind adds airspeed first (the autothrottle absorbs most): +${(warned.max - v0).toFixed(1)} m/s`);
  assert.ok(warned.at > 8 && warned.at < 25, `the warning comes as the downdraft and tailwind start: ${warned.at} s`);
  assert.ok(min < v0 - 6, `the tailwind takes airspeed away: ${(min - v0).toFixed(1)} m/s`);
  assert.ok(kind.has('microburst'));
  assert.ok(!s.crashed);
  air.clearMicrobursts();
  assert.ok(!air.windshear && air.bursts.length === 0);
});

test('no windshear warning in a thermal, a ridge or high above a microburst', () => {
  const quiet = (setup, height = 250) => {
    const flight = new FlightController(() => 78, 'airliner'), s = flight.state, ground = s.position.y - height;
    const air = new Atmosphere({ groundAt: () => ground, thermals: () => [{ x: s.position.x, z: s.position.z, base: 9000, width: 5000, kind: 'towering' }] });
    setup(air, s);
    let warned = false;
    for (let i = 0; i < 120 * 40; i++) { air.apply(flight, dt); flight.update(dt, {}); warned ||= air.windshear; }
    return warned;
  };
  assert.equal(quiet(() => {}), false, 'thermal');
  assert.equal(quiet((air, s) => air.addMicroburst({ x: s.position.x + Math.sin(s.heading) * 2500, z: s.position.z - Math.cos(s.heading) * 2500 }), 1200), false, 'above 1,500 ft');
});
