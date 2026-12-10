import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, MeshStandardMaterial, Group, Mesh, Matrix4, Vector3, Quaternion } from 'three';
import { CIRCUIT, circuitRoute, circuitStand, circuitMargin, circuitPose, flyCircuit, fieldToWorld } from '../src/circuit-traffic.js';
import { routeLegs } from '../src/hub-airport.js';
import { parkingSpots } from '../src/airfield-dressing.js';
import { AIRPORTS, ALPINE_FIELD } from '../src/airports.js';

const routes = new Map(AIRPORTS.map(a => [a.id, circuitRoute(a)]));

test('every field but the hub flies circuits with one of its own light aircraft, from and back to its stand', () => {
  for (const airport of AIRPORTS) {
    const route = routes.get(airport.id);
    if (airport.parallel) { assert.equal(route, null, 'the hub has its own traffic'); continue; }
    assert.ok(route, `${airport.id} has a circuit`);
    assert.ok(CIRCUIT.types.includes(route.type));
    assert.deepEqual(route.stand, circuitStand(airport));
    assert.ok(parkingSpots(airport).some(s => s.along === route.stand.along && s.type === route.type), 'its stand is one of the field\'s');
    const first = route.points[0], last = route.points.at(-1);
    for (const p of [first, last]) assert.deepEqual([p.cross, p.along, p.y], [route.stand.cross, route.stand.along, 0]);
    assert.ok(first.hold > 0, 'it waits at its stand');
    // It reaches circuit height, wide of the runway, and touches down on it.
    const top = Math.max(...route.points.map(p => p.y)), wide = Math.max(...route.points.map(p => Math.abs(p.cross)));
    assert.ok(top > route.height - 10 && top <= route.height, `${airport.id} up to ${top.toFixed(0)} m`);
    assert.ok(Math.abs(wide - route.width) < 1, `${airport.id} downwind ${wide.toFixed(0)} m out`);
    for (const p of route.points.filter(p => p.y === 0 && Math.abs(p.cross) < airport.runwayWidth / 2)) assert.ok(p.along >= 0 && p.along <= airport.runwayLength, 'on the ground only on the runway or off it to the side');
  }
});

test('each circuit clears the terrain all the way round, and a field boxed in by high ground gets none', () => {
  for (const airport of AIRPORTS) {
    const route = routes.get(airport.id);
    if (route) assert.ok(circuitMargin(airport, route.points) >= 0, `${airport.id} clear of the ground`);
  }
  // A wall of ridges 2 km out on every side: no circuit fits.
  const walled = (x, z) => Math.hypot(x - ALPINE_FIELD.x, z - ALPINE_FIELD.z) > 1400 ? ALPINE_FIELD.elevation + 600 : ALPINE_FIELD.elevation;
  assert.equal(circuitRoute(ALPINE_FIELD, walled), null);
  // High ground on one side only: the circuit is flown on the other.
  const ridge = (x, z) => {
    const [cx] = [x - ALPINE_FIELD.x];
    return cx < -300 ? ALPINE_FIELD.elevation + 900 : ALPINE_FIELD.elevation;
  };
  const east = circuitRoute(ALPINE_FIELD, ridge);
  assert.ok(east, 'a circuit on the open side');
  for (const p of east.points) assert.ok(fieldToWorld(ALPINE_FIELD, p.cross, p.along)[0] - ALPINE_FIELD.x > -300);
});

test('a circuit aircraft moves smoothly, banks into its turns and stays its loop', () => {
  for (const airport of AIRPORTS) {
    const route = routes.get(airport.id);
    if (!route) continue;
    const timing = routeLegs(route), dt = .1;
    let before = circuitPose(route, 0, timing), banked = 0, airborne = 0;
    for (let t = dt; t < timing.period; t += dt) {
      const p = circuitPose(route, t, timing);
      for (const v of Object.values(p)) assert.ok(Number.isFinite(v));
      const step = Math.hypot(p.cross - before.cross, p.along - before.along, p.y - before.y);
      assert.ok(step < 50 * dt, `${airport.id} jumps ${step.toFixed(1)} m at ${t.toFixed(1)} s`);
      const turn = Math.abs(Math.atan2(Math.sin(p.yaw - before.yaw), Math.cos(p.yaw - before.yaw)));
      assert.ok(turn < .25, `${airport.id} snaps ${turn.toFixed(2)} rad at ${t.toFixed(1)} s`);
      assert.ok(Math.abs(p.roll) <= .6 + 1e-9);
      if (p.y > 0) airborne += dt;
      if (Math.abs(p.roll) > .3) banked += dt;
      if (p.y === 0) assert.equal(p.roll, 0, 'wings level on the ground');
      before = p;
    }
    assert.ok(airborne > 150, `${airport.id} flies ${airborne.toFixed(0)} s of each loop`);
    assert.ok(banked > 15, `${airport.id} banks into its four turns`);
    // The loop closes: the pose at the period is the pose at 0.
    const a = circuitPose(route, 0, timing), b = circuitPose(route, timing.period, timing);
    assert.ok(Math.hypot(a.cross - b.cross, a.along - b.along) < 1e-6);
  }
});

test('the flying aircraft is an instance of each part of its model, placed where the pose says', () => {
  const route = routes.get(ALPINE_FIELD.id), half = ALPINE_FIELD.runwayLength / 2;
  const model = () => {
    const group = new Group(), part = new Mesh(new BoxGeometry(2, 1, 6), new MeshStandardMaterial());
    group.add(part);
    return { group };
  };
  const { meshes, update } = flyCircuit({ ...route, type: 'test-box' }, half, model);
  assert.equal(meshes.length, 1);
  const t = 300, p = circuitPose(route, t);
  update(t);
  const m = new Matrix4(), position = new Vector3();
  meshes[0].getMatrixAt(0, m); m.decompose(position, new Quaternion(), new Vector3());
  assert.ok(position.distanceTo(new Vector3(p.cross, .2 + p.y, half - p.along)) < 1e-6);
  meshes[0].geometry.dispose(); meshes[0].material.dispose();
});

test('with a glow material the circuit aircraft carries its lights, moved by the same update', async () => {
  const { createGlowMaterial } = await import('../src/runway-glow.js');
  const route = routes.get(ALPINE_FIELD.id), half = ALPINE_FIELD.runwayLength / 2;
  const model = () => { const group = new Group(); group.add(new Mesh(new BoxGeometry(10, 2, 8), new MeshStandardMaterial())); return { group }; };
  const { meshes, update } = flyCircuit({ ...route, type: 'test-lit-box' }, half, model, createGlowMaterial());
  const lights = meshes.find(m => m.isPoints);
  assert.ok(lights, 'lights come with the model');
  const t = 300, p = circuitPose(route, t);
  update(t); update(t + 1);
  // Every light within the aircraft's reach of where the pose puts it.
  const pos = lights.geometry.attributes.position, at = new Vector3(), centre = new Vector3();
  update(t); centre.set(p.cross, .2 + p.y, half - p.along);
  for (let k = 0; k < pos.count; k++) { at.fromBufferAttribute(pos, k); assert.ok(at.distanceTo(centre) < 12, `light ${k} on the aircraft`); }
});
