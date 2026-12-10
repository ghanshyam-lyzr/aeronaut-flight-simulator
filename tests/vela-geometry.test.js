import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAircraft } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';

// Recorded from 5515946 before changing Vela's grid storage. Covers the whole
// procedural model, including lofts, windshield, topology, normals and UVs.
// Browser-only canvas decals are checked separately by the browser benchmark.
// Re-recorded when its fixed parts were batched per material (static-batch.js):
// the same 63,416 triangles in airframe space, every corner within 0.001 m, same
// materials and shadow flags (see docs/aircraft-batching-performance.md).
const expected = 'bc5b26d531461e41da6015bf5a53832f536bd105d877e243da436767811f888d';

test('Vela construction preserves its complete geometry and initial transforms', () => {
  const aircraft = createAircraft('jet'), hash = createHash('sha256');
  try {
    aircraft.group.traverse(o => {
      // Light halos are sprites on a shared plane, not airframe geometry; tests/fleet-lights.test.js covers them.
      if (!o.geometry || o.isSprite) return;
      const g = o.geometry;
      hash.update(JSON.stringify({ name: o.name, position: o.position.toArray(), quaternion: o.quaternion.toArray(),
        scale: o.scale.toArray(), visible: o.visible, groups: g.groups, drawRange: g.drawRange }));
      // The livery attribute is paint coordinates baked from this geometry (tests/livery-schemes.test.js), not shape.
      for (const name of Object.keys(g.attributes).sort().filter(name => name !== 'livery')) {
        const attr = g.attributes[name];
        hash.update(JSON.stringify({ name, itemSize: attr.itemSize, normalized: attr.normalized, type: attr.array.constructor.name }));
        hash.update(new Uint8Array(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
      }
      if (g.index) hash.update(new Uint8Array(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength));
    });
    assert.equal(hash.digest('hex'), expected);
  } finally { disposeObject(aircraft.group); }
});
