import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildTile, SEGMENTS } from '../src/world.js';

// Recorded from b6c1584 before adding vertex-assembly checkpoints: positions,
// normals, triangle indices (including skirts), and the exact bounding sphere.
const expected = {
  // (8, 7), step 1: re-recorded from an uninterrupted build when the original world's ranges gained their alpine crests.
  full: 'df429fa24d2ef8d89e4969eb814346e59b25f924c23fe521abab6b8cdda3cc59',
  // (0, 0), step 4: re-recorded when La Calotte's ice cap covered the north-west corner, and again when the
  // outer ranges gained their alpine crests, each time from an uninterrupted build of the same tile.
  coarse: '93e340222b2f467518cca7f72f09e87fc4c2918c00d1304f2ff444b1f706f481',
};
const digest = geometry => {
  const hash = createHash('sha256');
  for (const array of [geometry.attributes.position.array, geometry.attributes.normal.array, geometry.index.array]) {
    hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
  }
  return hash.update(JSON.stringify(geometry.boundingSphere)).digest('hex');
};
const dispose = geometry => { geometry.setIndex(null); geometry.dispose(); };
const finish = builder => { let next; do { next = builder.next(); } while (!next.done); return next.value; };

test('full terrain assembly can pause after sampling instead of finishing all vertices at once', () => {
  const builder = buildTile(8, 7, 1);
  const heightBatches = Math.ceil((SEGMENTS + 3) / 8);
  for (let i = 0; i < heightBatches; i++) assert.equal(builder.next().done, false);
  // The first vertex batch also gives the scheduler a chance to stop. Previously
  // this next() assembled every vertex, skirt and bound without a checkpoint.
  assert.equal(builder.next().done, false);
  const geometry = finish(builder);
  try { assert.equal(digest(geometry), expected.full); }
  finally { dispose(geometry); }
});

test('paused and abandoned builds do not corrupt interleaved terrain meshes', () => {
  const abandoned = buildTile(2, 2, 1);
  abandoned.next(); abandoned.return();
  const full = buildTile(8, 7, 1), coarse = buildTile(0, 0, 4);
  let a, b;
  do {
    if (!a?.done) a = full.next();
    if (!b?.done) b = coarse.next();
  } while (!a.done || !b.done);
  try {
    assert.equal(digest(a.value), expected.full);
    assert.equal(digest(b.value), expected.coarse);
  } finally { dispose(a.value); dispose(b.value); }
});
