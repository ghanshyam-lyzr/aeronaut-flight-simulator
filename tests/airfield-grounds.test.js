import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, footprint, localCoordinates } from '../src/airports.js';
import { AIRFIELD_GROUNDS, groundsFrames, airfieldGroundsAt, airfieldGroundsShader } from '../src/airfield-grounds.js';

// A world point from a field's runway-local along/cross (the inverse of localCoordinates).
function world(airport, along, cross) {
  const s = Math.sin(airport.heading), c = Math.cos(airport.heading), a = along - airport.runwayLength / 2;
  return [airport.x + a * s + cross * c, airport.z - a * c + cross * s];
}

test('every field but the glacier strip sits in its own mown ground', () => {
  const frames = groundsFrames();
  assert.equal(frames.length, AIRPORTS.filter(a => a.kind !== 'glacier').length);
  for (const { airport } of frames) {
    const f = footprint(airport);
    // The runway's middle, its ends and the apron's corners are mown.
    for (const [along, cross] of [[airport.runwayLength / 2, 0], [0, airport.runwayWidth / 2 + 5], [airport.runwayLength, -airport.runwayWidth / 2 - 5], [f.along[0], f.cross[0]], [f.along[1], f.cross[1]]]) {
      const [x, z] = world(airport, along, cross), at = airfieldGroundsAt(x, z, frames);
      assert.equal(at.mown, 1, `${airport.id} at ${along}, ${cross}`);
      const back = localCoordinates(airport, x, z);
      assert.ok(Math.abs(back.along - along) < 1e-6 && Math.abs(back.cross - cross) < 1e-6);
    }
  }
});

test('beyond the mown edge comes the rough, then the farms', () => {
  const alpine = AIRPORTS[0], frames = groundsFrames(), f = footprint(alpine), m = AIRFIELD_GROUNDS.margin;
  const edge = f.cross[1] + m.cross, mid = alpine.runwayLength / 2;
  const inRough = airfieldGroundsAt(...world(alpine, mid, edge + 15), frames);
  assert.equal(inRough.mown, 0); assert.equal(inRough.rough, 1);
  const beyond = airfieldGroundsAt(...world(alpine, mid, edge + AIRFIELD_GROUNDS.rough[1] + 5), frames);
  assert.equal(beyond.rough, 0); assert.equal(beyond.airport, null);
});

test('the rough stays inside the ground kept clear of trees and farms', () => {
  // inProtectedArea keeps 120 m round the footprint; the mown margin, its rough and the edge's wobble fit in it.
  const { margin, rough, wobble } = AIRFIELD_GROUNDS;
  assert.ok(margin.cross + rough[1] + wobble <= 130 && margin.along + rough[1] + wobble <= 120);
});

test('the shader carries every field and the hub its parallel runway', () => {
  const glsl = airfieldGroundsShader();
  for (const { airport } of groundsFrames()) assert.ok(glsl.includes(`vec2(${Number.isInteger(airport.x) ? airport.x.toFixed(1) : airport.x}, `), airport.id);
  const hub = AIRPORTS.find(a => a.parallel);
  assert.match(glsl, new RegExp(`abreast - ${hub.parallel.cross.toFixed(1)}`));
  for (const word of ['out', 'half', 'cross =']) assert.ok(!new RegExp(`\\b${word}\\b`).test(glsl), `${word}: a GLSL keyword or built-in`);
});
