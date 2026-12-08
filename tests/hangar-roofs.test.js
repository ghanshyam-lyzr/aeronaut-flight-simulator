import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { vaultGeometry } from '../src/world.js';

const close = (a, b) => Math.abs(a - b) < 1e-6;

test('a hangar vault lies along z, spans its width across x and rises above its eaves', () => {
  for (const [w, d, rise] of [[50, 45, 7.5], [44, 56, 6.6], [54, 66, 8.1]]) {
    const g = vaultGeometry(w, d, rise);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    assert.ok(close(min.x, -w / 2) && close(max.x, w / 2), `${w} m across`);
    assert.ok(close(min.z, -d / 2) && close(max.z, d / 2), `${d} m along`);
    assert.ok(close(max.y, rise) && min.y > -1e-6, `rises ${rise} m from its eaves`);
    // The crown runs along the middle: the highest points are on x = 0, at both ends.
    const p = new Vector3(), crown = [];
    for (let i = 0; i < g.attributes.position.count; i++) { p.fromBufferAttribute(g.attributes.position, i); if (close(p.y, rise)) crown.push(p.clone()); }
    assert.ok(crown.length >= 2 && crown.every(q => close(q.x, 0)));
    assert.ok(crown.some(q => close(q.z, d / 2)) && crown.some(q => close(q.z, -d / 2)));
    g.dispose();
  }
  // The default rise is the network fields' 30% of the half-width.
  const g = vaultGeometry(40, 30); g.computeBoundingBox(); assert.ok(close(g.boundingBox.max.y, 6)); g.dispose();
});
