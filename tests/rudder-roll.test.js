import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { RUDDER_ROLL } from '../src/handling.js';

const CONVENTIONAL = Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft && !FLEET[id].flight.aerobatic);
const deg = r => r * 180 / Math.PI;

function rudder(id, yaw, seconds) {
  const flight = new FlightController(() => 78, id), s = flight.state;
  for (let i = 0; i < seconds * 120; i++) flight.update(1 / 120, { yaw });
  return s;
}

test('rudder rolls every conventional type into the yaw, both ways', () => {
  assert.ok(RUDDER_ROLL > 0 && RUDDER_ROLL < 1);
  for (const id of CONVENTIONAL) {
    const right = rudder(id, 1, 3), left = rudder(id, -1, 3);
    assert.ok(deg(right.bank) > 3, `${id} banks right ${deg(right.bank).toFixed(1)}°`);
    assert.ok(Math.abs(left.bank + right.bank) < 1e-9, `${id} is symmetric`);
    assert.ok(Math.abs(right.bank) <= FLEET[id].flight.bankLimit + 1e-9, `${id} stays within its bank limit`);
  }
});

test('the induced bank keeps turning the aircraft after release, then self-levelling winds it out', () => {
  for (const id of CONVENTIONAL) {
    const flight = new FlightController(() => 78, id), s = flight.state;
    for (let i = 0; i < 120 * 3; i++) flight.update(1 / 120, { yaw: 1 });
    const heading = s.heading, bank = s.bank;
    for (let i = 0; i < 120 * 5; i++) flight.update(1 / 120, {});
    assert.ok(s.heading > heading + 0.01, `${id} keeps turning on its bank`);
    assert.ok(s.bank < bank, `${id} levels: ${deg(bank).toFixed(1)}° → ${deg(s.bank).toFixed(1)}°`);
  }
});

test('a short decrab tap barely banks, and on the wheels rudder never banks', () => {
  for (const id of CONVENTIONAL) {
    assert.ok(Math.abs(deg(rudder(id, 1, 0.5).bank)) < 4, `${id} half-second tap`);
    const flight = new FlightController(() => 78, id), s = flight.runwayStart(0, 78 + (FLEET[id].groundClearance ?? 2.8), 0);
    Object.assign(s, { speed: 10, throttle: 0.3, spool: 0.3 });
    for (let i = 0; i < 120 * 2; i++) flight.update(1 / 120, { yaw: 1 });
    assert.ok(s.grounded && Math.abs(s.bank) < 1e-9, `${id} on the runway`);
  }
});
