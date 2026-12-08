import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { EXPANDED_AIRCRAFT, SPOILER_ANGLE } from '../src/fleet-models.js';
import { createAircraft } from '../src/aircraft.js';
import { FlightController } from '../src/flight.js';
import { FlightInputs } from '../src/controls.js';
import { groundHeight } from '../src/world.js';
import { LandingMission } from '../src/landing-mission.js';

const JETS = ['regional', 'widebody', 'airliner'], PANELS = { regional: 2, widebody: 2, airliner: 8 };
const panels = a => { const list = []; a.group.traverse(o => { if (o.name === 'ground spoiler') list.push(o); }); return list; };
const trailing = pivot => { pivot.updateWorldMatrix(true, true); return new Box3().setFromObject(pivot).max.y; };

test('the jets with spoiler panels: the Orsino R70, Aven W280 and Boeing 737-800', () => {
  for (const id of [...EXPANDED_AIRCRAFT, 'airliner']) {
    const a = createAircraft(id);
    assert.equal(panels(a).length, PANELS[id] ?? 0, id);
    assert.equal(a.spoilers, JETS.includes(id) ? 0 : null, id); a.dispose();
  }
});

for (const id of JETS) test(`${id}: spoilers rise on a rolling idle touchdown, fold on power, stay down in flight and on a standstill`, () => {
  const a = createAircraft(id), all = panels(a), [left, right] = [all[0], all.at(-1)], state = { flightTime: 5, grounded: false, spool: 0.2, speed: 70, gearDown: true, flaps: 2, bank: 0, pitch: 0, heading: 0 };
  const rest = trailing(left);
  for (let i = 0; i < 60; i++) a.update(1 / 60, 0.2, state);
  assert.equal(a.spoilers, 0, 'never deployed in flight');
  state.grounded = true;
  a.update(0.3, 0.2, state); assert.ok(a.spoilers > 0.4 && a.spoilers < 0.6, 'deploys over about 0.6 s, not instantly');
  for (let i = 0; i < 30; i++) a.update(1 / 60, 0.2, state);
  assert.equal(a.spoilers, 1);
  assert.ok(trailing(left) > rest + 0.3 && trailing(right) > rest + 0.3, 'panels stand up from the upper skin');
  for (const pivot of all) assert.ok(Math.abs(pivot.quaternion.angleTo(pivot.quaternion.clone().identity()) - SPOILER_ANGLE) < 1e-6);
  for (const pivot of all) {
    const meshes = pivot.children.filter(o => o.isMesh), body = a.paint.materials.body;
    assert.equal(meshes.filter(m => body.includes(m.material)).length, 1, 'top skin painted with the body');
    const well = meshes.find(m => !body.includes(m.material)); assert.ok(well && well.material.color.r < 0.3, 'grey unpainted underside');
  }
  a.update(0.5, 0.8, { ...state, spool: 0.8 }); assert.ok(a.spoilers < 0.8, 'power folds them away');
  for (let i = 0; i < 150; i++) a.update(1 / 60, 0.8, { ...state, spool: 0.8 });
  assert.equal(a.spoilers, 0);
  for (let i = 0; i < 150; i++) a.update(1 / 60, 0, { ...state, spool: 0, speed: 0 });
  assert.equal(a.spoilers, 0, 'a standing aircraft at idle keeps them stowed');
  a.dispose();
});

for (const id of ['regional', 'airliner']) test(`a real ${FLEET[id].name} landing mission lifts the spoilers after touchdown and not before`, () => {
  const flight = new FlightController(groundHeight, id), s = flight.state, model = createAircraft(id);
  const mission = new LandingMission(), input = new FlightInputs(0); mission.start(flight);
  const p = mission.profile, field = mission.field;
  let beforeTouchdown = 0, afterTouchdown = 0;
  for (let frame = 1; frame < 90 * 60 && mission.active; frame++) {
    const height = s.position.y - field.elevation - p.clearance;
    const sink = height < 8 ? Math.min(1.8, p.maxSink * 0.65) : p.speed * p.slope;
    const desiredPitch = Math.asin((-sink + Math.max(0, 0.32 - s.spool) * 6) / Math.max(s.speed, 1));
    input.set({ pitch: (desiredPitch - s.pitch) * 4, throttle: s.grounded ? -1 : 0 }, (frame - 1) / 60);
    input.advance(frame / 60, (dt, c) => { if (!mission.active) return; flight.update(dt, c); mission.update(dt, s); });
    model.update(1 / 60, s.throttle, s);
    if (!s.grounded) beforeTouchdown = Math.max(beforeTouchdown, model.spoilers); else afterTouchdown = Math.max(afterTouchdown, model.spoilers);
  }
  assert.equal(mission.status, 'success', JSON.stringify(mission.snapshot()));
  assert.equal(beforeTouchdown, 0); assert.ok(afterTouchdown > 0.9, `peak ${afterTouchdown}`);
  model.dispose();
});
