import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { batchStaticMeshes } from '../src/static-batch.js';
import { createAircraft } from '../src/aircraft.js';

const box = (material, x, parent, extra = {}) => {
  const mesh = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material), { castShadow: true, receiveShadow: true }, extra);
  mesh.position.x = x; parent.add(mesh); return mesh;
};
// Every triangle's normal from its winding, against its stored corner normals: +1 when they agree.
function facing(geometry, matrix) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
  const flip = matrix.determinant() < 0 ? -1 : 1, signs = [];
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t).applyMatrix4(matrix); b.fromBufferAttribute(p, t + 1).applyMatrix4(matrix); c.fromBufferAttribute(p, t + 2).applyMatrix4(matrix);
    const face = b.sub(a).cross(c.sub(a)).multiplyScalar(flip);
    signs.push(Math.sign(face.dot(m.fromBufferAttribute(n, t).applyMatrix3(nm))));
  }
  return signs;
}

test('fixed parts merge per material and shadow flags; kept, named, textured and see-through parts stay', () => {
  const parent = new THREE.Group(), paint = new THREE.MeshStandardMaterial(), dark = new THREE.MeshStandardMaterial();
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: .5 }), decal = new THREE.MeshBasicMaterial({ map: new THREE.Texture() });
  box(paint, 0, parent); box(paint, 2, parent); box(paint, 4, parent); box(dark, 6, parent); box(dark, 8, parent);
  box(paint, 10, parent, { castShadow: false }); box(paint, 12, parent, { castShadow: false });
  const spinning = box(paint, 14, parent), named = box(paint, 16, parent, { name: 'door' });
  const seeThrough = [box(glass, 18, parent), box(glass, 20, parent)], textured = [box(decal, 22, parent), box(decal, 24, parent)];
  const pivot = new THREE.Group(); parent.add(pivot);
  assert.equal(batchStaticMeshes(parent, [spinning]), 4);
  const meshes = parent.children.filter(o => o.isMesh);
  assert.equal(meshes.length, 3 + 6, 'paint, dark and unshadowed paint merged; six kept');
  for (const kept of [spinning, named, ...seeThrough, ...textured]) assert.ok(kept.parent === parent);
  assert.ok(pivot.parent === parent, 'groups are never touched');
  const merged = meshes.find(m => m.material === paint && m.castShadow && m !== spinning && m !== named);
  assert.equal(merged.geometry.attributes.position.count, 3 * 36, 'three boxes of 12 triangles');
  assert.ok(merged.position.equals(new THREE.Vector3()) && merged.receiveShadow);
});

test('a mirrored part keeps its faces the right way out', () => {
  const parent = new THREE.Group(), paint = new THREE.MeshStandardMaterial();
  const plain = box(paint, 0, parent), mirrored = box(paint, 3, parent);
  mirrored.scale.set(-1, 1, 1.5); mirrored.rotation.y = .4;
  parent.updateMatrixWorld(true);
  assert.ok(facing(mirrored.geometry, mirrored.matrix).every(s => s > 0));
  batchStaticMeshes(parent);
  const [merged] = parent.children;
  assert.equal(parent.children.length, 1);
  assert.ok(facing(merged.geometry, merged.matrix).every(s => s > 0), 'winding and normals agree after baking a mirror');
  assert.equal(merged.geometry.attributes.position.count, 72);
  void plain;
});

test('the Vela and the 737 draw their fixed parts per material, and their fans still spin', () => {
  for (const [id, most] of [['jet', 40], ['airliner', 70]]) {
    const a = createAircraft(id), meshes = [];
    a.group.traverse(o => { if (o.isMesh) meshes.push(o); });
    assert.ok(meshes.length <= most, `${id}: ${meshes.length} meshes`);
    // The fans are the meshes that turn when the engines run; batching kept them as their own meshes.
    const before = meshes.map(m => m.rotation.z);
    a.update(.1, 1, { grounded: true, gearDown: true, flightTime: 5 });
    assert.ok(meshes.filter((m, i) => m.rotation.z !== before[i]).length >= 2, `${id} fans spin`);
    a.dispose();
  }
});

test('the fighter draws its fixed parts per material; its surfaces, gear and flames still move', () => {
  const a = createAircraft('fighter');
  let meshes = 0;
  a.group.traverse(o => { if (o.isMesh) meshes++; });
  assert.ok(meshes <= 45, `fighter: ${meshes} meshes`);
  const s = { grounded: false, gearDown: false, flightTime: 10, afterburner: true, bank: 0, pitch: 0, heading: 0, speed: 200 };
  for (let i = 0; i < 40; i++) { s.bank += .01; a.update(1 / 30, 1, s); }
  assert.ok(a.gearPosition < 1 && a.afterburner > .5 && a.surfaces.ailerons.some(x => Math.abs(x) > .01));
  a.dispose();
});

test('fleet types batch inside their gear and surface pivots, but propellers keep every blade', () => {
  const widebody = createAircraft('widebody');
  let meshes = 0;
  widebody.group.traverse(o => { if (o.isMesh) meshes++; });
  assert.ok(meshes <= 40, `widebody: ${meshes} meshes`);
  widebody.dispose();
  const cargo = createAircraft('cargo'), blades = [];
  cargo.group.traverse(o => { if (o.name === 'propeller') blades.push(o.children.filter(c => c.isMesh && c.geometry.type === 'BoxGeometry').length); });
  assert.ok(blades.length >= 2 && blades.every(n => n >= 6), `propeller blades and tips: ${blades}`);
  cargo.dispose();
});

test('batchModel merges each moving frame but leaves rotors and propellers, and everything they hold, alone', async () => {
  const { batchModel } = await import('../src/static-batch.js');
  const root = new THREE.Group(), paint = new THREE.MeshStandardMaterial(), metal = new THREE.MeshStandardMaterial();
  const flap = new THREE.Group(), rotor = new THREE.Group(), hub = new THREE.Group();
  rotor.name = 'main rotor'; root.add(flap, rotor); rotor.add(hub);
  box(paint, 0, root); box(paint, 2, root); box(metal, 0, flap); box(metal, 1, flap);
  for (const parent of [rotor, hub]) { box(metal, 0, parent); box(metal, 1, parent); }
  assert.equal(batchModel(root), 2, 'one merge at the root, one in the flap');
  assert.equal(rotor.children.filter(o => o.isMesh).length, 2);
  assert.equal(hub.children.filter(o => o.isMesh).length, 2);
  for (const id of ['racer', 'utility', 'canard', 'pushpull', 'tandem']) {
    const a = createAircraft(id), s = { grounded: false, gearDown: false, flightTime: 10, bank: 0, pitch: 0, heading: 0, speed: 60 };
    for (let i = 0; i < 30; i++) { s.bank += .01; a.update(1 / 30, .8, s); }
    if (a.surfaces) assert.ok(Object.values(a.surfaces).flat().some(x => Math.abs(x) > .005), `${id} surfaces still move`);
    a.dispose?.();
  }
});
