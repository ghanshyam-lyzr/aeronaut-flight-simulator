import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { StallBehaviour, STALL_CLASS, STALL_CHARACTER, stallCharacter } from '../src/stall-behaviour.js';

const dt = 1 / 120, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEG = 180 / Math.PI;
// Holds the nose up at idle into the stall; returns when the warning and the stall came, and the bank 6 s into it.
function stallIt(id, realistic) {
  const flight = new FlightController(() => -5000, id), s = flight.state, behaviour = new StallBehaviour();
  s.autopilot = false;
  let warnAt = null, stallAt = null, maxBank = 0;
  for (let i = 0; i < 120 * 40; i++) {
    const t = i / 120;
    behaviour.apply(flight, dt, realistic);
    flight.update(dt, { pitch: clamp(clamp((0.2 - s.pitch) * 2, -1, 1) / flight.type.flight.pitchRate, -1, 1), throttle: -1 });
    if (behaviour.warning && warnAt === null) warnAt = t;
    if (s.stalled && stallAt === null) stallAt = t;
    if (stallAt !== null && t < stallAt + 6) maxBank = Math.max(maxBank, Math.abs(s.bank) * DEG);
  }
  return { warnAt, stallAt, maxBank, crashed: s.crashed, events: behaviour.events };
}

test('every class warns before it stalls: a horn in light aircraft, a stick shaker in jets', () => {
  for (const id of ['trainer', 'airliner', 'twin', 'fighter']) {
    const r = stallIt(id, true);
    assert.ok(r.warnAt !== null && r.stallAt !== null && r.stallAt - r.warnAt > 0.4, `${id} warns ${(r.stallAt - r.warnAt).toFixed(1)} s ahead`);
    assert.equal(r.events[0].device, stallCharacter(FLEET[id]).device);
  }
  assert.equal(stallCharacter(FLEET.trainer).device, 'horn'); assert.equal(stallCharacter(FLEET.airliner).device, 'shaker');
});

test('wing drop by class: a trainer stalls straight ahead, a warbird and a swept-wing jet roll off, a canard does not stall', () => {
  const bank = Object.fromEntries(['canard', 'trainer', 'twin', 'fighter', 'airliner', 'warbird'].map(id => [id, stallIt(id, true).maxBank]));
  assert.ok(bank.canard < 1, `canard ${bank.canard.toFixed(1)}°`);
  assert.ok(bank.trainer < 8, `trainer ${bank.trainer.toFixed(1)}°`);
  assert.ok(bank.twin > bank.trainer && bank.airliner > bank.twin && bank.warbird > 30, JSON.stringify(bank));
});

test('classic performance keeps the warning but flies the original, symmetric stall', () => {
  for (const id of ['airliner', 'warbird']) {
    const r = stallIt(id, false);
    assert.ok(r.warnAt !== null && r.maxBank < 0.5, `${id} classic bank ${r.maxBank.toFixed(2)}°`);
  }
  // Classic flight is the flight without the behaviour at all.
  const a = new FlightController(() => -5000, 'airliner'), b = new FlightController(() => -5000, 'airliner'), behaviour = new StallBehaviour();
  for (let i = 0; i < 120 * 20; i++) { behaviour.apply(a, dt, false); a.update(dt, { pitch: 0.5, throttle: -1 }); b.update(dt, { pitch: 0.5, throttle: -1 }); }
  assert.ok(a.state.position.distanceTo(b.state.position) < 1e-9);
});

test('every fixed-wing type has a stall character', () => {
  for (const id of Object.keys(STALL_CLASS)) { assert.ok(FLEET[id], `${id} exists`); assert.ok(STALL_CHARACTER[STALL_CLASS[id]]); }
  for (const t of Object.values(FLEET)) if (!t.flight.rotorcraft) assert.ok(stallCharacter(t).warn > 1, t.id);
});
