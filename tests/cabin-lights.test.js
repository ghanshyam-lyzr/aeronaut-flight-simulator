import test from 'node:test';
import assert from 'node:assert/strict';
import { createAircraft, nightGlow } from '../src/aircraft.js';

const PASSENGER = ['twin', 'commuter', 'regional', 'widebody', 'airship', 'airliner'];

for (const id of PASSENGER) test(`${id}: passenger windows glow warm after dark and go dark by day; the flight-deck glass never glows`, () => {
  const a = createAircraft(id);
  assert.equal(nightGlow(a, 0), 1, 'one cabin glass material');
  const [cabin] = a.glowing;
  assert.equal(cabin.emissiveIntensity, 0);
  assert.ok(cabin.emissive.r > cabin.emissive.b, 'a warm light');
  nightGlow(a, 1); assert.ok(cabin.emissiveIntensity > 0.8);
  nightGlow(a, 0.5); assert.ok(Math.abs(cabin.emissiveIntensity - cabin.userData.nightGlow / 2) < 1e-9);
  nightGlow(a, 3); assert.equal(cabin.emissiveIntensity, cabin.userData.nightGlow, 'clamped at full dark');
  assert.notEqual(cabin, a.materials.glass); assert.ok(!a.materials.glass.userData?.nightGlow, 'the windscreen stays dark');
  assert.ok(!Object.values(a.paint.materials).flat().includes(cabin), 'themes never repaint the light');
  let windows = 0; a.group.traverse(o => { if (o.isMesh && o.material === cabin) windows += o.geometry.attributes.position.count; });
  assert.ok(windows > 100, 'the cabin windows use it');
  a.dispose();
});

test('light aircraft without a passenger cabin stay dark', () => {
  for (const id of ['trainer', 'bush', 'aerobatic', 'glider', 'jettrainer']) { const a = createAircraft(id); assert.equal(nightGlow(a, 1), 0, id); a.dispose(); }
});
