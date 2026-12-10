import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { createAircraft } from '../src/aircraft.js';
import { airframeBounds } from './airframe-bounds.js';

// The high-detail airframes and the marks each carries (titles where the livery has one).
const LIVERIED = { trainer: 1, bush: 1, aerobatic: 1, warbird: 1, jettrainer: 1, twin: 1, commuter: 3, regional: 3, widebody: 3,
  cargo: 2, tiltrotor: 1, helicopter: 1, glider: 2, airship: 2, amphibian: 1 };

function withCanvas(t) {
  const original = globalThis.document, drawn = [];
  const ctx = { font: '', textAlign: '', textBaseline: '', fillStyle: '', fillText: (text, x, y) => drawn.push({ text, y }), measureText: text => ({ width: text.length * 110 }) };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  return drawn;
}

test('without a DOM there are no decals (and no change to any airframe)', () => {
  for (const id of Object.keys(LIVERIED)) {
    const a = createAircraft(id); assert.equal(a.group.getObjectByName('livery decals'), undefined, id); a.dispose();
  }
});

for (const [id, marks] of Object.entries(LIVERIED)) test(`${id}: registration${marks > 1 ? ' and title' : ''} on both flanks, panel seams, inside the airframe, unpainted by themes`, t => {
  const drawn = withCanvas(t), a = createAircraft(id);
  a.update(0.01, 0, { flightTime: 0, grounded: true, gearDown: true, speed: 0 });
  const decals = a.group.getObjectByName('livery decals');
  assert.ok(decals, 'one decal mesh');
  assert.ok(drawn.some(d => d.text === FLEET[id].registration), 'the type registration is painted');
  const p = decals.geometry.attributes.position, uv = decals.geometry.attributes.uv, point = new Vector3();
  decals.updateWorldMatrix(true, false);
  let left = 0, right = 0;
  // Markings sample the atlas' text rows; the panel seams sample one dark texel in its last corner (u near 1).
  let seams = 0;
  for (let i = 0; i < p.count; i++) {
    if (uv.getX(i) > 0.97) { seams++; continue; }
    point.fromBufferAttribute(p, i).applyMatrix4(decals.matrixWorld); if (point.x < -0.01) left++; if (point.x > 0.01) right++;
  }
  assert.ok(left > 0 && left === right, `both flanks (${left} / ${right})`);
  // The airship's fabric envelope keeps its own gore seams and takes no metal panel lines.
  if (id === 'airship') assert.equal(seams, 0); else assert.ok(seams > 200, `panel seams drawn (${seams} vertices)`);
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1); }
  assert.equal(p.count / (marks * 2) > 3, true, 'a patch per mark and side');
  // The marks sit on the airframe: within its bounds grown by a few centimetres.
  const decalBox = new Box3().setFromObject(decals), body = airframeBounds(a.group).expandByScalar(0.1);
  assert.ok(body.containsBox(decalBox), 'decals hug the airframe');
  const before = decals.material.color.getHex(); a.paint.apply('midnight'); assert.equal(decals.material.color.getHex(), before, 'themes leave the marks alone');
  assert.ok(!Object.values(a.paint.materials).flat().includes(decals.material));
  if (id === 'widebody') { let meshes = 0; a.group.traverse(o => { if (o.isMesh) meshes++; }); assert.ok(meshes <= 40, `${meshes} meshes`); }
  a.dispose();
});
