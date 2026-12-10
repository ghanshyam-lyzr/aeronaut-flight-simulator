import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildTile, SEGMENTS } from '../src/world.js';

// Recorded from b6c1584 before adding vertex-assembly checkpoints: positions,
// normals, triangle indices (including skirts), and the exact bounding sphere.
const expected = {
  // (8, 7), step 1: re-recorded from an uninterrupted build when the original world's ranges gained their alpine
  // crests, and again for their couloirs and rock bands.
  full: '613a31c6979d0060ad9f5bbc28f26ed029b6435e935dc78a888a2903563992ca',
  // (0, 0), step 4: re-recorded when La Calotte's ice cap covered the north-west corner, and again when the
  // outer ranges gained their alpine crests and their couloirs and rock bands, each time from an uninterrupted
  // build of the same tile.
  coarse: 'b5c8bcf8b380fb60b1e2636214fcc121358b92fae5f3ba271987534a35975bc6',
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
