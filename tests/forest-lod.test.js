import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { treeGeometries, FOREST_FAR } from '../src/world.js';

const triangles = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

test('far stands draw the same trees with fewer triangles, over about the same ground and height', () => {
  const g = treeGeometries();
  assert.deepEqual([triangles(g.conifer), triangles(g.broadleaf)], [15, 28]);
  assert.deepEqual([triangles(g.coniferFar), triangles(g.broadleafFar)], [5, 8]);
  for (const kind of ['conifer', 'broadleaf']) {
    const near = new Box3().setFromBufferAttribute(g[kind].attributes.position), far = new Box3().setFromBufferAttribute(g[`${kind}Far`].attributes.position);
    // About as wide and as tall, so the woods keep their tone and outline at a distance. The far
    // broadleaf crown reaches a little wider: eight faces cover less than the lumpy twenty of the same reach.
    for (const axis of ['x', 'z']) assert.ok(Math.abs((far.max[axis] - far.min[axis]) / (near.max[axis] - near.min[axis]) - 1) < .25, `${kind} ${axis}`);
    assert.ok(Math.abs(far.max.y - near.max.y) < 1.5, `${kind} top ${far.max.y} vs ${near.max.y}`);
    // Every geometry carries what the shared tree material reads.
    for (const name of ['position', 'normal', 'color']) assert.ok(g[`${kind}Far`].attributes[name], `${kind}Far ${name}`);
  }
  // The broadleaf is drawn indexed: its corners are shaded once each, not once per face.
  assert.ok(g.broadleaf.index && g.broadleaf.attributes.position.count === 22);
  // Two or three pixels tall at 1600 x 900 with a 54° view: nothing to see of the tiers or lobes.
  assert.ok(FOREST_FAR >= 6000);
});
