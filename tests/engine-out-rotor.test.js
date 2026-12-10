import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { Systems } from '../src/systems.js';
import { ROTOR_ENERGY, discInflow } from '../src/helicopter-flight.js';

const dt = 1 / 120, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEG = Math.PI / 180;

// A helicopter at 500 m and 49 kt whose engine fails; `pilot(agl, s)` returns { collective, pitch } targets.
function autorotate(id, pilot, seconds = 200) {
  const flight = new FlightController(() => 78, id), s = flight.state, ground = s.position.y - 500, systems = new Systems();
  flight.groundAt = () => ground; flight.heightAt = () => ground;
  s.autopilot = false;
  s.velocity.set(Math.sin(s.heading) * 25, 0, -Math.cos(s.heading) * 25);
  systems.fail('engine', 'failure');
  let minRpm = 1, glide = [];
  for (let i = 0; i < 120 * seconds && !s.grounded && !s.crashed; i++) {
    const agl = s.position.y - ground, want = pilot(agl, s);
    const inputs = systems.step(s, flight.type, dt, { throttle: clamp((want.collective - s.throttle) * 8, -1, 1), pitch: clamp((want.pitch - s.pitch) * 3, -1, 1), roll: clamp(-s.bank * 2, -1, 1) });
    flight.update(dt, inputs);
    minRpm = Math.min(minRpm, s.rotorSpeed);
    if (agl < 350 && agl > 100) glide.push({ vs: s.verticalSpeed, rpm: s.rotorSpeed, gs: Math.hypot(s.velocity.x, s.velocity.z) });
  }
  return { s, minRpm, glide };
}
const technique = (flare, cushion, nose = 25, flarePitch = 20) => (agl, s) =>
  agl < cushion ? { collective: 1, pitch: 0 } : agl < flare ? { collective: 0, pitch: flarePitch * DEG } : { collective: 0, pitch: -nose * DEG };

test('an engine failure leaves the collective free and the rotor windmilling; the hover assist lets go', () => {
  const flight = new FlightController(() => 78, 'helicopter'), s = flight.state, systems = new Systems();
  s.autopilot = true;
  systems.fail('engine', 'failure');
  const inputs = systems.step(s, flight.type, dt, { throttle: 0.4 });
  assert.equal(inputs.throttle, 0.4, 'collective not forced down');
  assert.ok(s.engineOut && !s.autopilot);
  systems.repair(); systems.step(s, flight.type, dt, {});
  assert.equal(s.engineOut, false);
  assert.ok(discInflow(0, -8, 0, { x: 0, y: 1, z: 0 }) === 8 && ROTOR_ENERGY.max > 1);
});

test('collective down and nose down: a steady autorotative glide with the rotor in the green', () => {
  const r = autorotate('helicopter', technique(-1, -1));
  const mid = r.glide.slice(r.glide.length / 4);
  const vs = mid.reduce((a, g) => a + g.vs, 0) / mid.length, rpm = mid.reduce((a, g) => a + g.rpm, 0) / mid.length;
  assert.ok(vs < -6 && vs > -12, `descends ${(vs / 0.00508).toFixed(0)} fpm`);
  assert.ok(rpm > 0.95 && rpm <= ROTOR_ENERGY.max, `rotor ${(rpm * 100).toFixed(0)}%`);
  assert.ok(mid.every(g => g.gs > 15), 'it glides forward');
});

test('flare and cushion at the right heights land the H4 gently; too early, too late or holding the collective crash it', () => {
  const good = autorotate('helicopter', technique(35, 15));
  assert.ok(good.s.grounded && !good.s.crashed, `landed: ${good.s.crashReason}`);
  assert.ok(autorotate('helicopter', technique(35, 0)).s.crashed, 'no cushion');
  assert.ok(autorotate('helicopter', technique(30, 20, 25, 15)).s.crashed, 'cushion spent too early');
  const held = autorotate('helicopter', () => ({ collective: 0.58, pitch: 0 }));
  assert.ok(held.minRpm < 0.7 && held.s.crashed, `holding the collective bleeds the rotor to ${(held.minRpm * 100).toFixed(0)}%`);
  assert.ok(autorotate('transport', technique(45, 20, 30, 25)).s.grounded, 'the transport, with its own heights');
});
