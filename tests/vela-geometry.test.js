import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAircraft } from '../src/aircraft.js';
import { disposeObject } from '../src/helicopter.js';

// Recorded from 5515946 before changing Vela's grid storage. Covers the whole
// procedural model, including lofts, windshield, topology, normals and UVs.
// Browser-only canvas decals are checked separately by the browser benchmark.
const expected = '26e3dbfdc058439376864415ce454d421f4d8d00bd8b56df2a2b7bf3bf90c746';

test('Vela construction preserves its complete geometry and initial transforms', () => {
  const aircraft = createAircraft('jet'), hash = createHash('sha256');
  try {
    aircraft.group.traverse(o => {
      if (!o.geometry) return;
      const g = o.geometry;
      hash.update(JSON.stringify({ name: o.name, position: o.position.toArray(), quaternion: o.quaternion.toArray(),
        scale: o.scale.toArray(), visible: o.visible, groups: g.groups, drawRange: g.drawRange }));
      for (const name of Object.keys(g.attributes).sort()) {
        const attr = g.attributes[name];
        hash.update(JSON.stringify({ name, itemSize: attr.itemSize, normalized: attr.normalized, type: attr.array.constructor.name }));
        hash.update(new Uint8Array(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
      }
      if (g.index) hash.update(new Uint8Array(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength));
    });
    assert.equal(hash.digest('hex'), expected);
  } finally { disposeObject(aircraft.group); }
});
