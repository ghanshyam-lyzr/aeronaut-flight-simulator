import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { EXPANDED_AIRCRAFT, reverserPosition } from '../src/fleet-models.js';
import { createAircraft } from '../src/aircraft.js';
import { FlightController } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { groundHeight } from '../src/world.js';
import { LandingMission } from '../src/landing-mission.js';

const JETS = ['regional', 'widebody', 'airliner'];
const named = (a, name) => { const list = []; a.group.traverse(o => { if (o.name === name) list.push(o); }); return list; };
const roll = { flightTime: 5, grounded: true, spool: 0.2, speed: 45, gearDown: true, flaps: 2, bank: 0, pitch: 0, heading: 0 };

test('reversers open only on an idle landing roll above about 39 kt and stow as it slows', () => {
  let p = 0;
  for (let i = 0; i < 60; i++) p = reverserPosition(p, { ...roll, grounded: false }, 0.2, 1 / 60);
  assert.equal(p, 0, 'never in flight');
  p = reverserPosition(p, roll, 0.2, 0.6); assert.ok(Math.abs(p - 0.5) < 1e-9, 'about 1.2 s to open');
  p = reverserPosition(p, roll, 0.2, 1); assert.equal(p, 1);
  assert.ok(reverserPosition(1, { ...roll, speed: 15 }, 0.2, 0.5) < 1, 'slowing below 20 m/s stows them');
  assert.ok(reverserPosition(1, roll, 0.8, 0.5) < 1, 'power stows them');
  assert.equal(reverserPosition(1, { ...roll, crashed: true }, 0.2, 3), 0);
});

test('only the jets with underwing or rear turbofans carry reverser sleeves', () => {
  for (const id of [...EXPANDED_AIRCRAFT, 'airliner']) {
    const a = createAircraft(id), sleeves = named(a, 'thrust reverser');
    assert.equal(sleeves.length, JETS.includes(id) ? 2 : 0, id);
    assert.equal(a.reversers, JETS.includes(id) ? 0 : null, id); a.dispose();
  }
});

for (const id of JETS) test(`${id}: the sleeve sits flush when stowed and slides aft over dark cascades on the roll`, () => {
  const a = createAircraft(id), sleeves = named(a, 'thrust reverser'), cascades = named(a, 'reverser cascade');
  if (id === 'airliner') assert.equal(cascades.length, 2);
  for (const sleeve of sleeves) sleeve.traverse(o => { if (o.isMesh && o.geometry.type !== 'TorusGeometry') assert.ok(a.paint.materials.body.includes(o.material), 'sleeve painted with the body'); });
  const front = s => { s.updateWorldMatrix(true, true); return new Box3().setFromObject(s).min.z; };
  const stowed = sleeves.map(front);
  for (let i = 0; i < 120; i++) a.update(1 / 60, 0.2, roll);
  assert.equal(a.reversers, 1);
  const open = sleeves.map(front);
  open.forEach((z, i) => assert.ok(z - stowed[i] > 0.4, `sleeve travels aft ${z - stowed[i]}`));
  for (let i = 0; i < 180; i++) a.update(1 / 60, 0.2, { ...roll, speed: 10 });
  assert.equal(a.reversers, 0); sleeves.map(front).forEach((z, i) => assert.ok(Math.abs(z - stowed[i]) < 1e-9, 'back flush'));
  a.dispose();
});

for (const id of ['regional', 'airliner']) test(`a real ${FLEET[id].name} landing opens the reversers after touchdown and stows them before the stop`, () => {
  const flight = new FlightController(groundHeight, id), s = flight.state, model = createAircraft(id);
  const mission = new LandingMission(), input = new FlightInputs(0); mission.start(flight);
  const p = mission.profile, field = mission.field;
  let airborne = 0, peak = 0, slowest = Infinity, atSlowest = 1;
  for (let frame = 1; frame < 90 * 60 && mission.active; frame++) {
    const height = s.position.y - field.elevation - p.clearance;
    const sink = height < 8 ? Math.min(1.8, p.maxSink * 0.65) : p.speed * p.slope;
    const desiredPitch = Math.asin((-sink + Math.max(0, 0.32 - s.spool) * 6) / Math.max(s.speed, 1));
    input.set({ pitch: (desiredPitch - s.pitch) * 4, throttle: s.grounded ? -1 : 0 }, (frame - 1) / 60);
    input.advance(frame / 60, (dt, c) => { if (!mission.active) return; flight.update(dt, c); mission.update(dt, s); });
    model.update(1 / 60, s.throttle, s);
    if (!s.grounded) airborne = Math.max(airborne, model.reversers); else { peak = Math.max(peak, model.reversers); if (s.speed < slowest) { slowest = s.speed; atSlowest = model.reversers; } }
  }
  assert.equal(mission.status, 'success', JSON.stringify(mission.snapshot()));
  assert.equal(airborne, 0); assert.ok(peak > 0.9, `peak ${peak}`); assert.ok(atSlowest < 0.5, `stowing by the stop: ${atSlowest}`);
  model.dispose();
});
