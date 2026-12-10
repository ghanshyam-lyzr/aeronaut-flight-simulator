import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Atmosphere } from '../src/atmosphere.js';
import { createThermalView, THERMAL_VIEW, SOARING_TYPES } from '../src/thermal-view.js';

const clouds = [
  { x: 0, z: -2000, base: 2800, width: 4000, kind: 'cumulus' },
  { x: 3000, z: 0, base: 3000, width: 5000, kind: 'towering' },
  { x: -3000, z: 0, base: 3000, width: 5000, kind: 'stratus' },
  { x: 90000, z: 0, base: 3000, width: 5000, kind: 'cumulus' },
];
const setup = (weather = 'clear') => {
  const scene = new THREE.Scene(), atmosphere = new Atmosphere({ thermals: () => clouds, weather: () => weather });
  const view = createThermalView(scene, { atmosphere, groundAt: () => 100 });
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 600, 0);
  return { scene, view, camera, atmosphere };
};

test('raptors circle in every nearby thermal; the columns show in sailplanes by default', () => {
  const { view, camera } = setup();
  view.update(1 / 60, camera, { id: 'airliner' });
  let snap = view.snapshot();
  assert.equal(snap.birds, 2 * THERMAL_VIEW.birds, 'birds in the two thermals in range (no stratus, nothing 90 km away)');
  assert.equal(snap.shown, 0, 'no columns in an airliner');
  assert.ok(SOARING_TYPES.includes('glider'));
  view.update(1 / 60, camera, { id: 'glider' });
  assert.equal(view.snapshot().shown, 2, 'columns in the sailplane');
  view.setHelpers(false);
  view.update(1 / 60, camera, { id: 'glider' });
  assert.equal(view.snapshot().shown, 0, 'hidden on request');
  view.setHelpers(true);
  view.update(1 / 60, camera, { id: 'airliner' });
  assert.equal(view.snapshot().shown, 2, 'shown on request');
  assert.equal(Math.round(view.snapshot().nearest.distance), 2000);
});

test('a column stands from the ground to the cloud base, as wide as the core', () => {
  const { view, camera, scene, atmosphere } = setup();
  view.setHelpers(true);
  view.update(1 / 60, camera, { id: 'glider' });
  const group = scene.getObjectByName('thermals'), columns = group.children.filter(c => c.isMesh && !c.isInstancedMesh && c.visible);
  const near = columns.find(c => Math.abs(c.position.z + 2000) < 1);
  const mark = atmosphere.thermalMarks()[0];
  assert.equal(near.position.y, 100);
  assert.equal(near.scale.y, 2700);
  assert.ok(Math.abs(near.scale.x - mark.radius) < 1e-9);
});

test('no thermals under overcast: no birds, no columns', () => {
  const { view, camera } = setup('overcast');
  view.setHelpers(true);
  view.update(1 / 60, camera, { id: 'glider' });
  assert.deepEqual([view.snapshot().birds, view.snapshot().shown], [0, 0]);
});

test('a microburst shows as a storm cloud over a falling rain shaft, in any aircraft', () => {
  const { view, camera, scene, atmosphere } = setup('overcast');
  atmosphere.addMicroburst({ x: 1000, z: -3000 });
  view.update(1 / 60, camera, { id: 'airliner' });
  assert.equal(view.snapshot().bursts, 1);
  const shaft = scene.getObjectByName('thermals').children.find(c => c.visible && c.material?.uniforms?.uDown?.value === 1);
  assert.ok(shaft && shaft.position.x === 1000 && shaft.position.y === 100 && shaft.scale.y === 1700);
  atmosphere.clearMicrobursts();
  view.update(1 / 60, camera, { id: 'airliner' });
  assert.equal(view.snapshot().bursts, 0);
});
