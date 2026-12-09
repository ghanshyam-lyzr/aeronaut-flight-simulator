import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { createAircraft } from '../src/aircraft.js';
import { bladeCone, BLADE_DROOP, BLADE_CONE } from '../src/rotor-cone.js';

test('blades sag at rest, straighten with rotor speed and cone up with collective', () => {
  assert.equal(bladeCone({ rotorSpeed: 0 }, 0, 0.6), -BLADE_DROOP);
  assert.equal(bladeCone({ rotorSpeed: 1 }, 0, 0.6), 0, 'flat at full speed with the lever down');
  assert.ok(Math.abs(bladeCone({ rotorSpeed: 1 }, 0.6, 0.6) - BLADE_CONE) < 1e-12, 'coned at hover');
  assert.ok(bladeCone({ rotorSpeed: 1 }, 0.9, 0.6) > BLADE_CONE, 'more collective, more coning');
  assert.ok(bladeCone({ rotorSpeed: 0.5 }, 0.6, 0.6) > -BLADE_DROOP && bladeCone({ rotorSpeed: 0.5 }, 0.6, 0.6) < BLADE_CONE);
  assert.equal(bladeCone({ rotorSpeed: 1, crashed: true }, 0.6, 0.6), -BLADE_DROOP);
});

for (const id of ['helicopter', 'transport', 'tandem']) test(`${id}: stopped blades droop at the tips; a spinning rotor at hover cones them up`, () => {
  const a = createAircraft(id), hover = FLEET[id].flight.hoverCollective, tips = [], hubs = [];
  a.group.traverse(o => { if (o.isMesh && o.parent?.isGroup && /blade/.test(o.parent.name) && o.geometry.parameters?.width < 0.6) tips.push(o); });
  a.group.traverse(o => { if (/rotor$/.test(o.name) && !/tail/.test(o.name)) hubs.push(o); });
  assert.ok(tips.length >= 3 && hubs.length >= 1, `${tips.length} tips`);
  const lift = () => { a.group.updateMatrixWorld(true); const hub = hubs[0].getWorldPosition(new Vector3()).y;
    return Math.min(...tips.filter(t => { let p = t.parent; while (p && !hubs.includes(p)) p = p.parent; return p === hubs[0]; }).map(t => t.getWorldPosition(new Vector3()).y - hub)); };
  a.update(0.01, 0, { flightTime: 0, grounded: true, rotorSpeed: 0 });
  assert.ok(Math.abs(a.bladeCone + BLADE_DROOP) < 1e-12); const sag = lift();
  assert.ok(sag < -0.1, `tips sag ${sag} m at rest`);
  const s = { flightTime: 5, grounded: false, rotorSpeed: 1 };
  a.update(0.1, hover, s); assert.ok(a.bladeCone > -BLADE_DROOP && a.bladeCone < BLADE_CONE, 'eases rather than jumps');
  for (let i = 0; i < 60; i++) a.update(1 / 30, hover, s);
  assert.ok(Math.abs(a.bladeCone - BLADE_CONE) < 1e-3); const coned = lift();
  assert.ok(coned > sag + 0.3, `tips rise ${coned - sag} m from rest to hover`);
  a.dispose();
});
