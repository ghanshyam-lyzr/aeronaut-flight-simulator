import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { EXPANDED_AIRCRAFT, TAIL_SIT, tailSit } from '../src/fleet-models.js';
import { createAircraft } from '../src/aircraft.js';
import { RACER_SIT } from '../src/racer.js';
import { BIPLANE_SIT } from '../src/biplane.js';

const DRAGGERS = EXPANDED_AIRCRAFT.filter(id => ['bush', 'aerobatic', 'warbird'].includes(id));
const SIT = { bush: TAIL_SIT, aerobatic: TAIL_SIT, warbird: TAIL_SIT, racer: RACER_SIT, biplane: BIPLANE_SIT };
const lowest = o => { o.updateWorldMatrix(true, true); return new Box3().setFromObject(o, true).min.y; };
const tyres = a => { const list = []; a.group.traverse(o => { if (o.name === 'tyre') list.push(o); }); return list; };
const at = (speed, extra = {}) => ({ flightTime: 0, grounded: true, speed, spool: 0.3, gearDown: true, flaps: 0, bank: 0, pitch: 0, heading: 0, ...extra });

test('the tail lifts through the middle of the takeoff roll and stays level in the air', () => {
  const type = FLEET.bush, r = type.flight.rotateSpeed;
  assert.equal(tailSit(type, at(0)), TAIL_SIT); assert.equal(tailSit(type, at(r * 0.4)), TAIL_SIT);
  assert.ok(tailSit(type, at(r * 0.55)) > 0 && tailSit(type, at(r * 0.55)) < TAIL_SIT);
  assert.equal(tailSit(type, at(r * 0.8)), 0); assert.equal(tailSit(type, at(0, { grounded: false })), 0);
});

test('only the builder taildraggers sit nose-high; tricycle types stay level', () => {
  assert.deepEqual(DRAGGERS.sort(), ['aerobatic', 'bush', 'warbird']);
  for (const id of EXPANDED_AIRCRAFT.filter(id => !DRAGGERS.includes(id))) {
    const a = createAircraft(id); a.update(0.01, 0.3, at(0)); assert.equal(a.sit, 0, id); a.dispose();
  }
});

for (const id of Object.keys(SIT)) test(`${id}: rests on its mains and tailwheel at the sit attitude, levels as the tail comes up`, () => {
  const type = FLEET[id], a = createAircraft(id), datum = 0.925 - type.groundClearance;
  a.update(0.01, 0.3, at(0));
  const angle = SIT[id]; assert.equal(a.sit, angle); assert.ok(angle >= 0.1 && angle <= TAIL_SIT);
  const wheels = tyres(a), tail = wheels.find(w => w.parent.name.includes('tailwheel')), mains = wheels.filter(w => w !== tail);
  // Tyres are 16-sided: turned 10° about the axle, the lowest facet sits up to r(1 - cos 10°) above the runway.
  const facet = r => r * (1 - Math.cos(angle)) + 1e-6;
  for (const w of mains) assert.ok(lowest(w) >= datum - 1e-6 && lowest(w) - datum <= facet(w.geometry.parameters.radiusTop), `${id}: main tyre on the runway`);
  assert.ok(lowest(tail) >= datum - 1e-6 && lowest(tail) - datum <= facet(tail.geometry.parameters.radiusTop), `${id}: tailwheel on the runway (${lowest(tail) - datum})`);
  assert.ok(lowest(a.group) >= datum - 1e-6, `${id}: nothing below the runway`);
  const prop = []; a.group.traverse(o => { if (o.name === 'propeller') prop.push(o); });
  const restProp = new Box3().setFromObject(prop[0]).min.y;
  // Accelerate through the roll: the tail comes up smoothly, then the airframe is level on its mains.
  const s = at(0, { flightTime: 1 }); let last = a.sit;
  for (let v = 0; v <= type.flight.rotateSpeed; v += 0.5) {
    s.speed = v; a.update(1 / 30, 1, s);
    assert.ok(a.sit <= last + 1e-12, 'never noses up while accelerating'); last = a.sit;
  }
  for (let i = 0; i < 60; i++) a.update(1 / 30, 1, s);
  assert.ok(a.sit < 1e-3, `${id}: level for rotation`);
  for (const w of mains) assert.ok(Math.abs(lowest(w) - datum) < 1e-6, 'mains stay planted while the tail rises');
  assert.ok(lowest(tail) > datum + 0.1, 'tailwheel clear of the runway');
  assert.ok(new Box3().setFromObject(prop[0]).min.y < restProp, 'the nose came down');
  a.update(0.5, 1, { ...s, grounded: false }); assert.ok(a.sit < 1e-3);
  a.dispose();
});
