import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { trackGeometry } from '../src/landmark-scenery.js';

// Every triangle as its three corners' position, normal and colour, in winding order.
function triangles(geometry) {
  const { position: p, normal: n, color: c } = geometry.attributes, index = geometry.index, out = [];
  const corner = i => [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), c.getX(i), c.getY(i), c.getZ(i)];
  for (let t = 0; t < index.count; t += 3) out.push([0, 1, 2].map(k => corner(index.getX(t + k))));
  return out;
}
// The same triangle, wound the same way, to within float rounding (0.5 mm).
const same = (a, b) => [0, 1, 2].some(r => a.every((corner, k) => corner.every((v, i) => Math.abs(v - b[(k + r) % 3][i]) < 5e-4)));
const painted = (geometry, hex) => {
  const color = new THREE.Color(hex), colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
  return geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
};

test('railway boxes and banks are written exactly as the three.js geometries they replace', () => {
  const place = new THREE.Object3D();
  place.position.set(1200, 35, -800); place.lookAt(1240, 37, -770); place.updateMatrix();
  const track = trackGeometry();
  track.box(4.4, .6, 50.4, 0, 0, place.matrix, 0x8a8478);
  track.box(.18, .18, 50.4, -.72, 0, place.matrix, 0x4a4440);
  track.box(5.4, 18, 4, 0, 9, place.matrix, 0xa49d8c);
  track.bank(3.5, 50.4, place.matrix, 0x7a8450);
  const shape = new THREE.Shape([new THREE.Vector2(-5.9, 0), new THREE.Vector2(5.9, 0), new THREE.Vector2(2.4, 3.5), new THREE.Vector2(-2.4, 3.5)]);
  const expected = [
    painted(new THREE.BoxGeometry(4.4, .6, 50.4), 0x8a8478),
    painted(new THREE.BoxGeometry(.18, .18, 50.4).translate(-.72, 0, 0), 0x4a4440),
    painted(new THREE.BoxGeometry(5.4, 18, 4).translate(0, 9, 0), 0xa49d8c),
    painted(mergeVertices(new THREE.ExtrudeGeometry(shape, { depth: 50.4, bevelEnabled: false }).translate(0, 0, -25.2)), 0x7a8450),
  ].flatMap(g => triangles(g.applyMatrix4(place.matrix)));
  const built = track.geometry();
  assert.equal(built.index.count, (3 * 12 + 12) * 3, 'three boxes of 12 triangles and a bank of 12');
  const actual = triangles(built);
  assert.equal(actual.length, expected.length);
  for (const t of expected) {
    const i = actual.findIndex(a => same(a, t));
    assert.ok(i >= 0, `triangle ${JSON.stringify(t[0])} missing or wound the other way`); actual.splice(i, 1);
  }
  assert.deepEqual(Object.keys(built.attributes).sort(), ['color', 'normal', 'position', 'uv'], 'the same attributes as the rest of the painted draw');
});
