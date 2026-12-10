import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, Points } from 'three';
import { runwayLightLayout, runwayGlow, createGlowMaterial, PAPI } from '../src/runway-glow.js';
import { dressField, apronFrame } from '../src/airfield-dressing.js';
import { AIRPORTS, airportById } from '../src/airports.js';
import { litAtNight, floodPools, setAirportNight, airportNight, AIRPORT_NIGHT } from '../src/airport-night.js';

const kit = () => Object.fromEntries(['runway', 'concrete', 'stripe', 'wall', 'roof', 'glass', 'grass', 'mown', 'gravel', 'timber', 'stone', 'beacon', 'barn', 'snow', 'light'].map(k => [k, new MeshStandardMaterial()]));

test('each lit runway end has a PAPI: four units left of the touchdown zone, red below and white above their angles', () => {
  const half = 1300, width = 45, lights = runwayLightLayout({ edges: [], half, width, length: 2600 });
  for (const end of [1, -1]) {
    const units = lights.filter(l => l.color === 'papi' && Math.sign(l.position[2]) === end);
    assert.equal(units.length, 4);
    assert.deepEqual(units.map(u => +(u.papi * 180 / Math.PI).toFixed(2)), PAPI.angles);
    for (const u of units) {
      assert.ok(Math.abs(u.position[2] - end * (half - PAPI.aim)) < 1e-9, 'beside the touchdown zone');
      // Left of the approach: seen from beyond +z looking toward -z, left is -x.
      assert.ok(-end * u.position[0] > width / 2 + 10, 'left of the runway');
      assert.deepEqual(u.facing, [0, 0, end]);
    }
    // On a 3° path two units show white (their angles under 3°) and two red.
    assert.equal(units.filter(u => u.papi < 3 * Math.PI / 180).length, 2);
  }
  // A field can leave them out.
  assert.equal(runwayLightLayout({ edges: [], half, width, length: 2600, papi: false }).filter(l => l.color === 'papi').length, 0);
});

test('a lit field glows by night: taxiway edges and centrelines, a beacon sweeping white and green, floodlit apron masts', () => {
  for (const airport of AIRPORTS.filter(a => a.lit && !a.parallel)) {
    const group = new Group(), { lights, parts } = dressField(group, airport, kit());
    const kinds = color => lights.filter(l => l.color === color);
    assert.ok(kinds('taxi').length >= 2, `${airport.id} taxiway edges`);
    assert.ok(kinds('centre').length >= 1, `${airport.id} taxiway centrelines`);
    // The beacon: one white and one green flash on the same spot, half a turn apart, slowly.
    const [white] = kinds('beacon'), [green] = kinds('beaconGreen');
    assert.deepEqual(white.position, green.position);
    assert.ok(white.rate < 1 && white.rate === green.rate && Math.abs(green.flash - white.flash) === .5);
    // Floodlight masts along the apron's runway side, and their pools on it, in one mesh.
    const floods = kinds('flood'), { side, near, along } = apronFrame(airport);
    assert.ok(floods.length >= 2, `${airport.id}: ${floods.length} floodlights`);
    for (const f of floods) assert.ok(Math.abs(f.position[0] - near) < 6 && f.position[1] > 12, `${airport.id} mast by the apron`);
    const pools = parts.filter(p => p.name === 'flood pools');
    assert.equal(pools.length, 1);
    // All of it in one points draw with the runway's own halos.
    const glow = runwayGlow({ edges: [0, .9, 0], half: airport.runwayLength / 2, width: airport.runwayWidth, length: airport.runwayLength }, createGlowMaterial(), () => 0, lights);
    assert.ok(glow instanceof Points);
    assert.ok(glow.geometry.attributes.rate && glow.geometry.attributes.papi);
    assert.equal(glow.geometry.attributes.position.count, glow.geometry.attributes.rate.count);
  }
  // Unlit fields keep their nights dark.
  const dark = airportById('sorre-meadow'), { lights } = dressField(new Group(), dark, kit());
  assert.equal(lights.length, 0);
});

test('glazing and floodlight pools follow the night, off by day', () => {
  const glass = litAtNight(new MeshStandardMaterial()), pools = floodPools([[0, .4, 0], [80, .4, 0]]);
  setAirportNight(0);
  assert.equal(glass.emissiveIntensity, 0); assert.equal(pools.visible, false); assert.equal(pools.material.opacity, 0);
  setAirportNight(1);
  assert.equal(airportNight(), 1);
  assert.equal(glass.emissiveIntensity, AIRPORT_NIGHT.glazingStrength); assert.equal(pools.visible, true);
  assert.equal(pools.material.opacity, AIRPORT_NIGHT.poolOpacity);
  // Two pools, one mesh of two quads.
  assert.equal(pools.geometry.attributes.position.count, 8);
  setAirportNight(0);
});
