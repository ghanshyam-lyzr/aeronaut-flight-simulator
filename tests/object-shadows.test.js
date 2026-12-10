import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OBJECT_SHADOW, CASTER_LAYER, snapToTexels, createObjectShadows } from '../src/object-shadows.js';

const sun = new THREE.Vector3(-.5, .6, -.62).normalize();
const mockRenderer = () => { const r = { draws: 0, autoClear: false, target: null, getRenderTarget: () => r.target, setRenderTarget: t => { r.target = t; }, render: () => { r.draws++; } }; return r; };

test('the sun\'s camera moves in whole texels, so the shadows hold still as the camera flies', () => {
  const texel = 2 * OBJECT_SHADOW.half / OBJECT_SHADOW.resolution;
  const a = snapToTexels(new THREE.Vector3(1000, 0, 2000), sun, texel), b = snapToTexels(new THREE.Vector3(1000.3, 0, 2000.2), sun, texel);
  const forward = sun.clone().negate(), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize(), up = new THREE.Vector3().crossVectors(forward, right);
  for (const p of [a, b]) for (const axis of [right, up]) { const k = p.dot(axis) / texel; assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'on the texel grid'); }
  assert.ok(a.distanceTo(new THREE.Vector3(1000, 0, 2000)) < texel * 1.5, 'near the focus');
});

test('drawn when needed only: first, after moving far, after the sun turns, after a while; never by night or when off', () => {
  const renderer = mockRenderer(), scene = new THREE.Scene(), shadows = createObjectShadows(renderer, scene, { resolution: 16 });
  const at = new THREE.Vector3(0, 500, 0);
  let gathered = 0; const gather = () => { gathered++; };
  assert.equal(shadows.update(at, sun, 0, gather), true); assert.equal(gathered, 1); assert.equal(shadows.active, true);
  assert.equal(shadows.update(at.clone().add(new THREE.Vector3(50, 0, 0)), sun, 1, gather), false, 'a short way: kept');
  assert.equal(shadows.update(at.clone().add(new THREE.Vector3(OBJECT_SHADOW.move + 10, 0, 0)), sun, 2, gather), true, 'far: drawn again');
  const turned = sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), .05);
  assert.equal(shadows.update(at.clone().add(new THREE.Vector3(OBJECT_SHADOW.move + 10, 0, 0)), turned, 3, gather), true, 'the sun moved');
  assert.equal(shadows.update(at.clone().add(new THREE.Vector3(OBJECT_SHADOW.move + 10, 0, 0)), turned, 3 + OBJECT_SHADOW.every + .1, gather), true, 'stale');
  shadows.changed();
  assert.equal(shadows.update(at.clone().add(new THREE.Vector3(OBJECT_SHADOW.move + 10, 0, 0)), turned, 10, gather), true, 'something new was built');
  assert.equal(shadows.update(at, new THREE.Vector3(0, -1, 0), 20, gather), false); assert.equal(shadows.active, false, 'no sun, no shadows');
  shadows.setEnabled(false); assert.equal(shadows.update(at, sun, 30, gather), false); assert.equal(shadows.active, false);
  assert.equal(renderer.target, null, 'leaves the renderer drawing to the screen');
});

test('casters join the sun camera\'s layer, and only they are drawn into the map', () => {
  const shadows = createObjectShadows(mockRenderer(), new THREE.Scene(), { resolution: 16 });
  const house = new THREE.Group(), wall = new THREE.Mesh(new THREE.BoxGeometry()); house.add(wall);
  shadows.cast(house);
  assert.ok(wall.layers.isEnabled(CASTER_LAYER) && wall.layers.isEnabled(0), 'still seen by the main camera');
  assert.ok(shadows.camera.layers.isEnabled(CASTER_LAYER) && !shadows.camera.layers.isEnabled(0));
  const p = shadows.uniforms.objectShadowParams.value;
  assert.ok(p.z > 0 && p.z < .01 && p.w === OBJECT_SHADOW.strength);
});
