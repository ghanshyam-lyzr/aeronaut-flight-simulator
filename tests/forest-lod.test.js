import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { treeGeometries, FOREST_FAR } from '../src/world.js';

const triangles = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

test('far stands draw the same trees with fewer triangles, over the same ground and height', () => {
  const g = treeGeometries();
  // Three crossed cards, each in four quads so their normals round the crown, and a level crown card;
  // far away, two plain cards and the crown card.
  assert.deepEqual([triangles(g.conifer), triangles(g.broadleaf)], [26, 26]);
  assert.deepEqual([triangles(g.coniferFar), triangles(g.broadleafFar)], [6, 6]);
  for (const kind of ['conifer', 'broadleaf']) {
    const near = new Box3().setFromBufferAttribute(g[kind].attributes.position), far = new Box3().setFromBufferAttribute(g[`${kind}Far`].attributes.position);
    // As wide and as tall, so the woods keep their tone and outline at a distance.
    for (const axis of ['x', 'z']) assert.ok(Math.abs((far.max[axis] - far.min[axis]) / (near.max[axis] - near.min[axis]) - 1) < .25, `${kind} ${axis}`);
    assert.ok(Math.abs(far.max.y - near.max.y) < 1e-6, `${kind} top ${far.max.y} vs ${near.max.y}`);
    // Every geometry carries what the shared tree material reads.
    for (const name of ['position', 'normal', 'color', 'uv', 'card']) assert.ok(g[`${kind}Far`].attributes[name], `${kind}Far ${name}`);
  }
  // Two or three pixels tall at 1600 x 900 with a 54° view: nothing to see of the leaves.
  assert.ok(FOREST_FAR >= 6000);
});
