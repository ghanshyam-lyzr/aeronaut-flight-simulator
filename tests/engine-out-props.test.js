import test from 'node:test';
import assert from 'node:assert/strict';
import { createAircraft } from '../src/aircraft.js';

const named = (root, name) => { const list = []; root.traverse(o => { if (o.name === name) list.push(o); }); return list; };
const fly = (a, engines, seconds) => { for (let i = 0; i < seconds * 30; i++) a.update(1 / 30, 0.72, { flightTime: 20, grounded: false, gearDown: false, speed: 70, spool: 0.72, engines, bank: 0, pitch: 0, heading: 0 }); };
const turn = (rotor, a, engines) => { const before = rotor.rotation.z; fly(a, engines, 1); return Math.abs(rotor.rotation.z - before); };

test('Merla D4, left engine out: its prop winds down, feathers edge-on and stops; the right one keeps turning', () => {
  const a = createAircraft('twin'), props = named(a.group, 'propeller').sort((p, q) => p.position.x - q.position.x), engines = [false, true];
  fly(a, [true, true], 1);
  const blade = named(props[0], 'blade')[0], pitch = blade.rotation.x;
  fly(a, engines, 1);
  assert.ok(turn(props[0], a, engines) < turn(props[1], a, engines), 'the dead prop winds down');
  fly(a, engines, 8);
  assert.ok(turn(props[0], a, engines) < 1e-9, 'feathered and stopped');
  assert.ok(turn(props[1], a, engines) > 50, 'the live prop runs on');
  assert.ok(Math.abs(blade.rotation.x - 1.45) < 1e-9 && Math.abs(pitch - 0.32) < 1e-9, 'blades turned edge-on');
  const [dead, live] = props.map(p => p.getObjectByName('prop disc').material);
  assert.notEqual(dead, live); assert.equal(dead.opacity, 0); assert.ok(live.opacity > 0.1);
  fly(a, [true, true], 6);
  assert.ok(turn(props[0], a, [true, true]) > 50 && Math.abs(blade.rotation.x - pitch) < 1e-9, 'restarted: unfeathered and turning');
  a.dispose();
});

test('Montis C90: engines are numbered left to right, so engine 2 is the left inner prop', () => {
  const a = createAircraft('cargo'), props = named(a.group, 'propeller'), engines = [true, false, true, true];
  fly(a, engines, 10);
  const stopped = props.filter(p => turn(p, a, engines) < 1e-9);
  assert.equal(stopped.length, 1); assert.ok(stopped[0].position.x < 0 && Math.abs(stopped[0].position.x) < 8, 'the left inner engine');
  a.dispose();
});

test('jets: a dead engine\'s fan only windmills; a fresh start with no engine data runs everything', () => {
  const a = createAircraft('regional'), fans = named(a.group, 'turbofan fan').sort((p, q) => p.position.x - q.position.x);
  fly(a, [true, false], 6);
  const left = turn(fans[0], a, [true, false]), right = turn(fans[1], a, [true, false]);
  assert.ok(right < left && right > 0, `windmilling ${right} vs ${left}`);
  fly(a, undefined, 4);
  assert.ok(Math.abs(turn(fans[0], a, undefined) - turn(fans[1], a, undefined)) < 1e-6);
  a.dispose();
});
