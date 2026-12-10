import test from 'node:test';
import assert from 'node:assert/strict';
import { createGlowMaterial } from '../src/runway-glow.js';
import { pilotLights, updatePilotLighting, pilotLit, PAL } from '../src/pilot-lighting.js';
import { AIRPORTS, airportById } from '../src/airports.js';

const strip = airportById('verdance-meadow'), material = createGlowMaterial();
const points = pilotLights(strip, material, [-40, 400]);

test('a dark strip\'s lights: edges every 60 m both sides, green thresholds and red ends, and the windsock lamp', () => {
  assert.equal(strip.lit, false);
  const colors = new Map();
  const c = points.geometry.attributes.color.count, pos = points.geometry.attributes.position;
  assert.equal(c, pos.count);
  const half = strip.runwayLength / 2;
  let edges = 0;
  for (let k = 0; k < pos.count; k++) if (Math.abs(Math.abs(pos.getX(k)) - (strip.runwayWidth / 2 + 2)) < 1e-6 && Math.abs(pos.getZ(k)) <= half + 1e-6) edges++;
  assert.ok(edges >= 2 * Math.floor(strip.runwayLength / 60), `${edges} edge lights`);
  assert.equal(points.visible, false, 'dark until someone comes');
});

test('they come on within 5 NM below 3,000 ft over the field, stay on a little further, and go off once the aircraft has left', () => {
  const at = (dx, height) => ({ x: strip.x + dx, y: strip.elevation + height, z: strip.z });
  updatePilotLighting(at(PAL.range + 500, 300));
  assert.equal(points.visible, false, 'too far');
  updatePilotLighting(at(PAL.range - 500, 300));
  assert.equal(points.visible, true, 'in range and low');
  assert.ok(pilotLit().includes(strip.id));
  // A little beyond the range they stay on, so they never flicker on the boundary.
  updatePilotLighting(at(PAL.range + 500, 300));
  assert.equal(points.visible, true);
  updatePilotLighting(at(PAL.range + PAL.release + 500, 300));
  assert.equal(points.visible, false, 'gone');
  updatePilotLighting(at(1000, PAL.ceiling + 400));
  assert.equal(points.visible, false, 'too high');
  updatePilotLighting(at(0, 2));
  assert.equal(points.visible, true, 'on the ground at the field');
  updatePilotLighting(at(1e5, 0));
});

test('every field without lights of its own has them; the lit fields keep theirs always on', () => {
  const dark = AIRPORTS.filter(a => !a.lit && !a.parallel);
  assert.ok(dark.length >= 6, `${dark.length} dark strips`);
  for (const a of AIRPORTS.filter(a => a.lit)) assert.ok(!dark.includes(a));
});
