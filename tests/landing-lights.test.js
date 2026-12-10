import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LANDING_LIGHT, landingLightWanted, createLandingLight } from '../src/landing-lights.js';
import { createMovingLights, VEHICLE_LIGHTS } from '../src/night-lights.js';
import { LIT, setLit } from '../src/lighting.js';

const state = (extra = {}) => ({ position: new THREE.Vector3(0, 500, 0), quaternion: new THREE.Quaternion(), gearDown: true, grounded: false, crashed: false, ...extra });

test('the landing light comes on after dark with the gear down or on the ground', () => {
  assert.equal(landingLightWanted(state(), 1), true);
  assert.equal(landingLightWanted(state({ gearDown: false }), 1), false);
  assert.equal(landingLightWanted(state({ gearDown: false, grounded: true }), 1), true, 'a taxi light on the ground');
  assert.equal(landingLightWanted(state(), 0), false, 'never by day');
  assert.equal(landingLightWanted(state({ crashed: true }), 1), false);
});

test('it fades in, shines ahead of the nose and a little down, and its beam follows', () => {
  const scene = new THREE.Scene(), light = createLandingLight(scene), s = state();
  light.update(s, 1, .1);
  assert.ok(light.spot.intensity > 0 && light.spot.intensity < LANDING_LIGHT.intensity, 'fading in');
  for (let i = 0; i < 10; i++) light.update(s, 1, .1);
  assert.equal(light.spot.intensity, LANDING_LIGHT.intensity); assert.ok(light.on && light.beam.visible);
  const aim = light.spot.target.position.clone().sub(light.spot.position).normalize();
  assert.ok(aim.z < -.99 && aim.y < 0 && aim.y > -.1, `ahead (-z) and slightly down: ${aim.toArray()}`);
  assert.ok(light.spot.position.z < 0 && light.spot.position.y < 500, 'at the nose, below the centre');
  // Turned to fly east (+x), the light turns with it.
  s.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  light.update(s, 1, .1);
  assert.ok(light.spot.target.position.x - light.spot.position.x > 250);
  light.update(state({ gearDown: false }), 1, 1);
  assert.equal(light.spot.intensity, 0, 'gear up: off');
  light.setEnabled(false);
  assert.equal(light.spot.visible, false, 'Performance takes the light out');
});

test('vehicle lights: white ahead, red behind, only after dark', () => {
  const scene = new THREE.Scene(), lights = createMovingLights(scene, 4, LIT);
  lights.write(0, 100, 10, 50, 0);
  setLit(1); lights.done(1);
  const p = lights.points.geometry.attributes.position.array, t = lights.points.geometry.attributes.tint.array;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} vs ${b}`);
  near(p[0], 100 + VEHICLE_LIGHTS.ahead); near(p[1], 10 + VEHICLE_LIGHTS.height); near(p[2], 50);
  near(p[3], 100 - VEHICLE_LIGHTS.behind); near(p[5], 50);
  assert.ok(t[0] > .9 && t[2] > .5, 'headlight white'); assert.ok(t[3] > .9 && t[4] < .3, 'tail-light red');
  assert.equal(lights.points.geometry.drawRange.count, 2); assert.equal(lights.points.visible, true);
  setLit(0); lights.update(); assert.equal(lights.points.visible, false);
});
