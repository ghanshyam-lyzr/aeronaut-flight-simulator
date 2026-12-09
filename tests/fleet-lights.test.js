import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPANDED_AIRCRAFT, lightPulse } from '../src/fleet-models.js';
import { createAircraft } from '../src/aircraft.js';

const sprites = (a, kind) => { const list = []; a.group.traverse(o => { if (o.isSprite && o.name === `${kind} light`) list.push(o); }); return list; };

test('the anti-collision cycle double-flashes the strobes and blinks the beacon between them', () => {
  const samples = Array.from({ length: 240 }, (_, i) => i * 0.01);
  const strobe = samples.map(t => lightPulse('strobe', t)), beacon = samples.map(t => lightPulse('beacon', t));
  let flashes = 0; for (let i = 1; i < 120; i++) if (strobe[i] && !strobe[i - 1]) flashes++;
  assert.equal(flashes + (strobe[0] ? 1 : 0), 2, 'two strobe flashes per 1.2 s cycle');
  assert.ok(beacon.some(Boolean) && beacon.some(v => !v));
  assert.ok(samples.every((_, i) => !(strobe[i] && beacon[i])), 'strobe and beacon never fire together');
  assert.equal(lightPulse('nav', 3.7), 1);
});

for (const id of EXPANDED_AIRCRAFT) test(`${id}: red left, green right and white tail lights; strobes and beacons flash and go dark after a crash`, () => {
  const a = createAircraft(id), nav = sprites(a, 'nav'), strobes = sprites(a, 'strobe'), beacons = sprites(a, 'beacon');
  assert.equal(nav.length, 3);
  const [left, right] = nav.filter(s => s.position.x !== 0).sort((p, q) => p.position.x - q.position.x), tail = nav.find(s => s.position.x === 0);
  const hue = s => s.material.color.getHSL({}).h;
  assert.ok(hue(left) < 0.05 || hue(left) > 0.95, 'left wingtip red'); assert.ok(hue(right) > 0.3 && hue(right) < 0.45, 'right wingtip green');
  assert.ok(tail.material.color.toArray().every(c => c > 0.7), 'white tail light');
  assert.ok(tail.position.z > 0 && left.position.x < -3 && right.position.x > 3);
  for (const s of [...nav, ...strobes, ...beacons]) { assert.equal(s.material.depthWrite, false); assert.ok(s.material.map); }
  if (id === 'warbird') assert.equal(strobes.length + beacons.length, 0, 'period warbird: nav lights only');
  else { assert.equal(strobes.length, 2); assert.ok(beacons.length >= 1); }
  const state = { flightTime: 1, spool: 0.7, speed: 50, bank: 0, pitch: 0, heading: 0, gearDown: true, flaps: 0 };
  const seen = new Map([...strobes, ...beacons].map(s => [s, new Set()]));
  for (let i = 0; i < 150; i++) { a.update(0.01, 0.7, state); for (const [s, set] of seen) set.add(s.material.opacity); }
  for (const [s, set] of seen) assert.deepEqual([...set].sort(), [0, 1], `${s.name} flashes`);
  assert.ok(nav.every(s => s.material.opacity > 0.8));
  a.update(0.01, 0.7, { ...state, crashed: true });
  assert.ok([...nav, ...strobes, ...beacons].every(s => s.material.opacity === 0));
  assert.ok(a.lights.every(l => l.opacity === 0));
  // Shared halo and per-light materials are released with the airframe.
  const released = new Set(), resources = new Set(); for (const s of [...nav, ...strobes, ...beacons]) { resources.add(s.material); resources.add(s.material.map); }
  resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});

// Custom-model aircraft light their own coloured bulbs through the same rig.
const CUSTOM = ['canard', 'utility', 'cargo', 'cityliner', 'racer', 'pushpull', 'motorglider'];
for (const id of CUSTOM) test(`${id}: its wingtip bulbs glow red and green with flashing white strobes, dark after a crash`, () => {
  const a = createAircraft(id), nav = sprites(a, 'nav'), strobes = sprites(a, 'strobe'), beacons = sprites(a, 'beacon');
  const tips = nav.filter(s => Math.abs(s.position.x) > 0.5).sort((p, q) => p.position.x - q.position.x);
  assert.equal(tips.length, 2); assert.equal(strobes.length, 2);
  const hue = s => s.material.color.getHSL({}).h;
  assert.ok(hue(tips[0]) < 0.05 || hue(tips[0]) > 0.95, 'left red'); assert.ok(hue(tips[1]) > 0.3 && hue(tips[1]) < 0.45, 'right green');
  for (const s of strobes) assert.ok(tips.some(t => Math.abs(t.position.x - s.position.x) < 1e-9), 'strobe at a wingtip');
  if (id === 'utility') assert.equal(beacons.length, 1, 'the red fin-top bulb flashes as a beacon');
  const state = { flightTime: 1, spool: 0.7, speed: 50, bank: 0, pitch: 0, heading: 0, gearDown: true, flaps: 0 };
  const seen = new Map([...strobes, ...beacons].map(s => [s, new Set()]));
  for (let i = 0; i < 150; i++) { a.update(0.01, 0.7, state); for (const [s, set] of seen) set.add(s.material.opacity); }
  for (const [s, set] of seen) assert.deepEqual([...set].sort(), [0, 1], `${s.name} flashes`);
  assert.ok(nav.every(s => s.material.opacity > 0.8));
  a.update(0.01, 0.7, { ...state, crashed: true }); assert.ok(a.lights.every(l => l.opacity === 0));
  const released = new Set(), resources = new Set(); for (const s of [...nav, ...strobes, ...beacons]) { resources.add(s.material); resources.add(s.material.map); }
  resources.forEach(r => r.addEventListener('dispose', () => released.add(r))); a.dispose(); assert.equal(released.size, resources.size);
});

// The Vela J8 and Boeing 737-800 light their own bulbs through the same rig; the 737's beacon bulbs blink with their halos.
for (const id of ['jet', 'airliner']) test(`${id}: glowing wingtips with strobes, two flashing red beacons, a white tail light`, () => {
  const a = createAircraft(id), nav = sprites(a, 'nav'), strobes = sprites(a, 'strobe'), beacons = sprites(a, 'beacon');
  assert.equal(nav.length, 3); assert.equal(strobes.length, 2); assert.equal(beacons.length, 2);
  assert.ok(beacons.some(b => b.position.y > 0) && beacons.some(b => b.position.y < 0), 'one beacon on top, one underneath');
  const state = { flightTime: 1, spool: 0.7, speed: 80, bank: 0, pitch: 0, heading: 0, gearDown: false, flaps: 0 };
  const seen = new Map([...strobes, ...beacons].map(s => [s, new Set()]));
  let bulbOn = false, bulbOff = false, together = true;
  for (let i = 0; i < 150; i++) {
    a.update(0.01, 0.7, state); for (const [s, set] of seen) set.add(s.material.opacity);
    if (id === 'airliner') a.group.traverse(o => {
      if (o.isMesh && o.material.isMeshBasicMaterial && o.material.color.r > 0.9 && o.material.color.g < 0.5 && Math.abs(o.position.x) < 0.01) {
        bulbOn ||= o.visible; bulbOff ||= !o.visible; together &&= o.visible === (beacons[0].material.opacity > 0);
      }
    });
  }
  for (const [s, set] of seen) assert.deepEqual([...set].sort(), [0, 1], `${s.name} flashes`);
  if (id === 'airliner') { assert.ok(bulbOn && bulbOff, 'beacon bulbs blink'); assert.ok(together, 'bulbs blink with their halos'); }
  a.update(0.01, 0.7, { ...state, crashed: true }); assert.ok(a.lights.every(l => l.opacity === 0));
  a.dispose();
});

// The biplane and ultralight carry steady position lights only; the wingless gyro hangs them on its stabiliser endplates
// and adds a red fin beacon.
for (const [id, beaconCount] of [['biplane', 0], ['ultralight', 0], ['gyro', 1]]) test(`${id}: red left, green right and white tail position lights, no strobes`, () => {
  const a = createAircraft(id), nav = sprites(a, 'nav'), strobes = sprites(a, 'strobe'), beacons = sprites(a, 'beacon');
  const sides = nav.filter(s => Math.abs(s.position.x) > 0.5).sort((p, q) => p.position.x - q.position.x);
  assert.equal(nav.length, 3); assert.equal(sides.length, 2); assert.equal(strobes.length, 0); assert.equal(beacons.length, beaconCount);
  const hue = s => s.material.color.getHSL({}).h;
  assert.ok(hue(sides[0]) < 0.05 || hue(sides[0]) > 0.95, 'left red'); assert.ok(hue(sides[1]) > 0.3 && hue(sides[1]) < 0.45, 'right green');
  const state = { flightTime: 1, spool: 0.7, speed: 30, bank: 0, pitch: 0, heading: 0, gearDown: true, flaps: 0 };
  const seen = new Set(); for (let i = 0; i < 150; i++) { a.update(0.01, 0.7, state); for (const b of beacons) seen.add(b.material.opacity); }
  if (beaconCount) assert.deepEqual([...seen].sort(), [0, 1], 'the beacon flashes');
  assert.ok(nav.every(s => s.material.opacity > 0.8));
  a.update(0.01, 0.7, { ...state, crashed: true }); assert.ok(a.lights.every(l => l.opacity === 0));
  a.dispose();
});
