import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, ShaderLib, Vector3 } from 'three';
import { CRASH_CAMERA, createCrashCamera } from '../src/crash-camera.js';
import { createAirframeBreakup, wreckMaterial } from '../src/airframe-breakup.js';
import { createAircraft } from '../src/aircraft.js';

const chase = () => { const c = new PerspectiveCamera(53, 16 / 9, 0.5, 5000); c.position.set(0, 48, 23); c.lookAt(0, 40, -8); return c; };
const wreck = { centre: new Vector3(0, 40, -30), radius: 30 };
const run = (cam, camera, seconds, options) => { for (let i = 0; i < seconds * 30; i++) cam.update(1 / 30, camera, options); };

test('flying, the crash camera leaves the view alone', () => {
  const cam = createCrashCamera(), camera = chase(), before = camera.position.clone();
  assert.equal(cam.update(1 / 30, camera, { crashed: false, wreck }), false);
  assert.ok(camera.position.equals(before)); assert.equal(cam.active, false);
});

test('after a crash: a jolt, then a pull out to a wide shot of the whole wreck field that slowly circles it', () => {
  const cam = createCrashCamera(), camera = chase(), start = camera.position.clone(), options = { crashed: true, wreck, heightAt: () => 40 };
  cam.update(1 / 30, camera, options);
  const shaken = camera.position.distanceTo(start);
  assert.ok(shaken > 0.05 && shaken < 3, `impact jolt ${shaken.toFixed(2)} m`);
  run(cam, camera, CRASH_CAMERA.pull + 0.5, options);
  const out = camera.position.distanceTo(wreck.centre);
  assert.ok(out > wreck.radius * 1.4, `wide enough for the field: ${out.toFixed(0)} m`);
  assert.ok(camera.position.y > 40 + 10, 'looking down on it');
  const ahead = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion), to = wreck.centre.clone().sub(camera.position).normalize();
  assert.ok(ahead.dot(to) > 0.99, 'centred on the wreck');
  const a = camera.position.clone(); run(cam, camera, 10, options);
  assert.ok(Math.abs(camera.position.distanceTo(wreck.centre) - out) < 3, 'circling at the same distance');
  assert.ok(camera.position.distanceTo(a) > 10, 'and moving round');
  assert.equal(cam.update(1 / 30, camera, { crashed: false, wreck }), false, 'a new flight hands the view back');
});

test('the shot never goes below the ground, even in a valley', () => {
  const cam = createCrashCamera(), camera = chase();
  run(cam, camera, 8, { crashed: true, wreck, heightAt: (x, z) => 40 + Math.max(0, -z) * 3 });
  assert.ok(camera.position.y > 40 + Math.max(0, -camera.position.z) * 3 + 1);
});

test('the breakup reports its wreck field; torn edges crumple in the vertex shader', () => {
  const fx = createAirframeBreakup(new Scene(), () => 0), model = createAircraft('airliner'), state = { crashed: false, position: new Vector3(0, 3, 0) };
  assert.equal(fx.field, null);
  for (let i = 0; i < 5; i++) { state.position.z -= 2; fx.update(1 / 30, state, model); }
  Object.assign(state, { crashed: true, touchdown: { speed: 70, sink: 8 } });
  fx.update(1 / 30, state, model);
  for (let i = 0; i < 30 * 8; i++) fx.update(1 / 30, state, model);
  const { centre, radius } = fx.field;
  assert.ok(radius > 15, `a 737 wreck spreads: ${radius.toFixed(0)} m`);
  for (const p of fx.pieces) assert.ok(p.group.position.distanceTo(centre) <= radius);
  const shader = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  wreckMaterial(model.paint.materials.body[0], { wreckState: { value: null } }).onBeforeCompile(shader, null);
  assert.match(shader.vertexShader, /transformed \+= normal \* \(wreckNoiseV/);
  const basic = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
  wreckMaterial(model.paint.materials.body[0], { wreckState: { value: null } }).onBeforeCompile(basic, null);
  assert.doesNotMatch(basic.vertexShader, /objectNormal \*/, 'basic materials have no objectNormal');
});

test('in a wind the shot settles upwind, so the smoke blows away from the lens', () => {
  const cam = createCrashCamera(), camera = chase(), wind = new Vector3(6, 0, 0);
  run(cam, camera, CRASH_CAMERA.pull + 1, { crashed: true, wreck, heightAt: () => 40, wind });
  assert.ok(camera.position.x < wreck.centre.x - wreck.radius, `upwind (west) of the wreck: x ${camera.position.x.toFixed(0)}`);
  for (let i = 0; i < 30 * 60; i++) { cam.update(1 / 30, camera, { crashed: true, wreck, heightAt: () => 40, wind }); assert.ok(camera.position.x < wreck.centre.x, 'never downwind'); }
});
