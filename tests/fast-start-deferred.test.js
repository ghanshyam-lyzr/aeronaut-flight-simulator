import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, DataTexture } from 'three';
import { dressField } from '../src/airfield-dressing.js';
import { ALPINE_FIELD } from '../src/airports.js';
import { ATLAS, clearTreeAtlas, fillTreeAtlas, treeAtlasTexture } from '../src/trees.js';

const kit = () => Object.fromEntries(['runway', 'concrete', 'stripe', 'wall', 'roof', 'glass', 'grass', 'mown', 'gravel', 'timber', 'stone', 'beacon', 'barn', 'snow', 'light'].map(k => [k, new MeshStandardMaterial()]));
const flying = objects => objects.filter(o => o.name === 'circuit traffic');
const parked = objects => objects.filter(o => o.name?.startsWith('parked '));

test('given a later list, a field\'s circuit and parked aircraft are built by it, into the field\'s group, and the rest at once', () => {
  const now = dressField(new Group(), ALPINE_FIELD, kit());
  const types = new Set(parked(now.parts).map(m => m.name));
  assert.ok(types.size >= 2, `Alpine Field parks ${[...types]}`);
  const group = new Group(), later = [], deferred = dressField(group, ALPINE_FIELD, kit(), later);
  assert.equal(parked(deferred.parts).length, 0, 'no parked aircraft among the parts built now');
  assert.equal(deferred.parts.length, now.parts.length - parked(now.parts).length - flying(now.parts).length, 'everything else still built at once');
  assert.deepEqual(deferred.lights, now.lights);
  assert.equal(later.length, 1);
  // The circuit aircraft waits too; the field's update runs harmlessly until it is built.
  assert.equal(typeof deferred.update, 'function');
  deferred.update(1);
  assert.ok(flying(now.parts).length > 0 && flying(deferred.parts).length === 0);
  later[0]();
  assert.equal(flying(group.children).length, flying(now.parts).length, 'the circuit aircraft joins the field');
  const matrix = () => [...flying(group.children)[0].instanceMatrix.array];
  const before = matrix();
  deferred.update(30);
  assert.notDeepEqual(matrix(), before, 'and flies its circuit');
  const built = parked(group.children);
  assert.deepEqual(built.map(m => [m.name, m.count, m.userData.lod]), parked(now.parts).map(m => [m.name, m.count, m.userData.lod]));
  for (const mesh of built) assert.ok(mesh.isInstancedMesh && mesh.parent === group);
});

test('the tree atlas can start clear and take its pixels later, without a new texture', () => {
  const texture = treeAtlasTexture(undefined, clearTreeAtlas());
  assert.ok(texture instanceof DataTexture);
  assert.equal(texture.image.width, ATLAS.width); assert.equal(texture.image.height, ATLAS.height);
  assert.ok(texture.image.data.every(v => v === 0), 'clear: every tree cut out');
  const version = texture.version, pixels = new Uint8ClampedArray(ATLAS.width * ATLAS.height * 4).fill(200);
  fillTreeAtlas(texture, pixels);
  assert.equal(texture.image.data[0], 200); assert.equal(texture.image.data.at(-1), 200);
  assert.ok(texture.version > version, 'uploaded again');
  assert.ok(texture.generateMipmaps && texture.flipY);
});
