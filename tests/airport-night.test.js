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

test('long runways: centreline lights white, then red and white, then red toward each far end; touchdown zones; ALS crossbar and red side rows', async () => {
  const { RUNWAY_LIGHTS, APPROACH } = await import('../src/runway-glow.js');
  const half = 1500, length = 3000, lights = runwayLightLayout({ edges: [], half, width: 45, length });
  for (const end of [1, -1]) {
    // Seen landing from the `end` side (lights facing it), how far each one is from the far end decides its colour.
    const seen = lights.filter(l => ['centreline', 'centreRed'].includes(l.color) && l.facing[2] === end).map(l => ({ left: end > 0 ? l.position[2] + half : half - l.position[2], red: l.color === 'centreRed' }));
    assert.ok(seen.length >= length / RUNWAY_LIGHTS.centreSpacing - 1);
    for (const s of seen) {
      if (s.left < RUNWAY_LIGHTS.red) assert.ok(s.red, `red at ${s.left} m from the end`);
      if (s.left > RUNWAY_LIGHTS.alternate) assert.ok(!s.red, `white at ${s.left} m from the end`);
    }
    const middle = seen.filter(s => s.left > RUNWAY_LIGHTS.red && s.left < RUNWAY_LIGHTS.alternate);
    assert.ok(middle.some(s => s.red) && middle.some(s => !s.red), 'red and white in turn');
    // Touchdown zone: barrettes either side over the first 900 m, facing the approach.
    const tdz = lights.filter(l => l.color === 'tdz' && l.facing[2] === end);
    assert.ok(tdz.length >= 2 * 3 * 25 && tdz.every(l => Math.abs(end * half - l.position[2]) <= RUNWAY_LIGHTS.tdz + 1e-9));
    // The long approach system: a crossbar 300 m out, wider than the bars, and red side rows inside it.
    const bar = lights.filter(l => l.color === 'approach' && Math.abs(Math.abs(l.position[2]) - (half + 3 + RUNWAY_LIGHTS.crossbar)) < 1e-9 && Math.sign(l.position[2]) === end);
    assert.ok(Math.max(...bar.map(l => Math.abs(l.position[0]))) > Math.max(...APPROACH.across) + 5);
    const side = lights.filter(l => l.color === 'sideRow' && Math.sign(l.position[2]) === end);
    assert.ok(side.length > 0 && side.every(l => Math.abs(l.position[2]) - half - 3 <= RUNWAY_LIGHTS.sideRows + 1e-9));
  }
  // A short field has none of them.
  const short = runwayLightLayout({ edges: [], half: 550, width: 30, length: 1100 });
  assert.equal(short.filter(l => ['centreline', 'centreRed', 'tdz', 'sideRow'].includes(l.color)).length, 0);
});

test('stop bars glow red across the stubs at the holds, facing the apron side', () => {
  for (const airport of AIRPORTS.filter(a => a.lit && !a.parallel && a.surface === 'asphalt')) {
    const { lights } = dressField(new Group(), airport, kit()), { side } = apronFrame(airport);
    const stops = lights.filter(l => l.color === 'end');
    assert.ok(stops.length >= 5, `${airport.id} stop bar`);
    for (const l of stops) { assert.deepEqual(l.facing, [side, 0, 0]); assert.ok(Math.abs(l.position[0]) > airport.runwayWidth / 2 + 10); }
  }
});

test('aircraft lights: red on the left wingtip, green on the right, white on the tail, strobes and a beacon, carried by the pose', async () => {
  const { aircraftLights, AIRCRAFT_LIGHTS } = await import('../src/nav-lights.js');
  const { Vector3, Matrix4 } = await import('three');
  const fleet = aircraftLights(new Vector3(34, 12, 38), createGlowMaterial(), 2), pos = fleet.points.geometry.attributes.position, n = AIRCRAFT_LIGHTS.length;
  fleet.place(0, new Matrix4().makeTranslation(100, 50, 200)); fleet.place(1, new Matrix4(), false); fleet.commit();
  const at = k => [pos.getX(k), pos.getY(k), pos.getZ(k)], colors = AIRCRAFT_LIGHTS.map(l => l.color);
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-3);
  assert.ok(near(at(colors.indexOf('navRed')), [100 - 17, 50 + 3.6, 200 + 1.9]), 'red on the left wingtip');
  assert.ok(near(at(colors.indexOf('navGreen')), [100 + 17, 50 + 3.6, 200 + 1.9]), 'green on the right');
  assert.ok(at(colors.indexOf('navWhite'))[2] > 200 + 18, 'tail light aft');
  assert.ok(AIRCRAFT_LIGHTS.filter(l => l.color === 'strobe' || l.color === 'beaconRed').every(l => l.flash >= 0 && l.rate > 0));
  // A hidden aircraft's lights go far away.
  for (let k = n; k < 2 * n; k++) assert.ok(at(k)[1] < -1e5);
  assert.equal(fleet.points.geometry.attributes.rate.count, 2 * n);
});
