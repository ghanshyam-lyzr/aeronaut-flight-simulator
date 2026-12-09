// The villages' character (villages.js) as scenery: each square's paving with
// its fountain or war memorial, lamps and trees; the lakeside villages' quays
// with their stone wall, apron, bollards, lamps, trees and moored boats. The
// squares' paving, the lamps, the bollards and the boats are instanced, the
// fountains and memorials merged by material: a dozen draws for every village.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { villageSquares, quays, QUAY } from './villages.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...options });

/** Parts merged by material, each placed at (x, y, z) turned `ry`. */
function batch() {
  const parts = new Map();
  return {
    add(geometry, material, x, y, z, ry = 0) {
      const part = (geometry.index ? geometry.toNonIndexed() : geometry).deleteAttribute('uv');
      part.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)));
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(part);
    },
    meshes(name) { return [...parts].map(([material, geometries]) => { const mesh = new THREE.Mesh(mergeGeometries(geometries), material); mesh.name = name; geometries.forEach(g => g.dispose()); return mesh; }); },
  };
}

/** Instanced `geometry` at each of `places` ([x, z] or { x, z, rot, look }), fitted by `fit(place, dummy)` and tinted by `tint(place)`. */
function instanced(name, places, geometry, material, fit, tint = null) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, places.length)), dummy = new THREE.Object3D(), colour = new THREE.Color();
  places.forEach((p, i) => {
    const x = Array.isArray(p) ? p[0] : p.x, z = Array.isArray(p) ? p[1] : p.z;
    dummy.position.set(x, 0, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); fit(p, dummy, x, z); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); if (tint) mesh.setColorAt(i, tint(p, colour));
  });
  mesh.count = places.length; mesh.computeBoundingSphere(); mesh.name = name;
  return mesh;
}

// A street lamp: a post with a lantern, 4.2 m; a bollard: a short stout post.
const lampGeometry = () => mergeGeometries([new THREE.CylinderGeometry(.07, .1, 4, 6).translate(0, 2, 0), new THREE.BoxGeometry(.45, .5, .45).translate(0, 4.2, 0), new THREE.ConeGeometry(.35, .25, 4).rotateY(Math.PI / 4).translate(0, 4.55, 0)].map(g => g.toNonIndexed().deleteAttribute('uv')));
const bollardGeometry = () => new THREE.CylinderGeometry(.22, .26, .9, 8).translate(0, .45, 0);
// A moored boat: a hull with a raked bow, a cabin and a short mast.
function boatGeometry() {
  const hull = new THREE.BoxGeometry(2.2, 1, 6).translate(0, .5, 0), bow = new THREE.ConeGeometry(1.1, 1.6, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 1, 1).translate(0, .5, 3.8);
  const cabin = new THREE.BoxGeometry(1.6, .9, 2.2).translate(0, 1.4, -.6), mast = new THREE.CylinderGeometry(.05, .05, 5, 5).translate(0, 3.5, .6);
  return mergeGeometries([hull, bow, cabin, mast].map(g => g.toNonIndexed().deleteAttribute('uv')));
}

// A fountain: a round stone basin holding water, a column and an upper bowl.
function fountain(parts, m, s) {
  const y = s.y + .45;
  parts.add(new THREE.CylinderGeometry(3.8, 4, 1, 16, 1, true), m.stone, s.x, y + .5, s.z);
  parts.add(new THREE.CylinderGeometry(3.4, 3.4, .1, 16), m.water, s.x, y + .75, s.z);
  parts.add(new THREE.CylinderGeometry(.45, .55, 2.6, 8).translate(0, 1.3, 0), m.stone, s.x, y, s.z);
  parts.add(new THREE.CylinderGeometry(1.5, .9, .5, 12).translate(0, .25, 0), m.stone, s.x, y + 2.6, s.z);
  parts.add(new THREE.CylinderGeometry(1.3, 1.3, .08, 12), m.water, s.x, y + 3.1, s.z);
  parts.add(new THREE.CylinderGeometry(.2, .3, 1.2, 6).translate(0, .6, 0), m.stone, s.x, y + 3.1, s.z);
}
// A war memorial: steps, a plinth and an obelisk with a bronze wreath.
function memorial(parts, m, s) {
  const y = s.y + .45;
  parts.add(new THREE.BoxGeometry(5, .4, 5), m.stone, s.x, y + .2, s.z);
  parts.add(new THREE.BoxGeometry(3.4, .4, 3.4), m.stone, s.x, y + .6, s.z);
  parts.add(new THREE.BoxGeometry(1.8, 1.6, 1.8), m.stone, s.x, y + 1.6, s.z);
  parts.add(new THREE.CylinderGeometry(.35, .7, 6, 4).rotateY(Math.PI / 4).translate(0, 3, 0), m.stone, s.x, y + 2.4, s.z);
  parts.add(new THREE.ConeGeometry(.45, .5, 4).rotateY(Math.PI / 4), m.stone, s.x, y + 8.65, s.z);
  parts.add(new THREE.TorusGeometry(.5, .08, 6, 16).rotateY(Math.PI / 4), m.bronze, s.x, y + 2.2, s.z + .92);
}

/**
 * Adds the villages' squares and the lakeside quays to `scene`. `plant(trees)`
 * turns their trees into a forest stand (world.js), when given. Returns the group.
 */
export function buildVillageCharacter(scene, { plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'village character';
  const squares = villageSquares(), list = quays(), trees = [];
  const m = { stone: plain(0xd2cab8, { roughness: .95 }), water: plain(0x3c8f9e, { roughness: .2, metalness: .3 }), bronze: plain(0x6b5a2e, { roughness: .5, metalness: .6 }),
    wall: plain(0x9a9384, { roughness: 1 }), apron: plain(0xc8c1b0, { roughness: 1 }) };
  // Paving: a disc from under the ground to just over it, so a slope shows a low kerb.
  group.add(instanced('village squares', squares, new THREE.CylinderGeometry(1, 1, 1, 28).translate(0, .5, 0), plain(0xb9b3a5, { roughness: 1 }),
    (s, d) => { d.position.y = s.y - 3; d.scale.set(s.radius, 3.45, s.radius); }));
  const parts = batch();
  for (const s of squares) (s.kind === 'fountain' ? fountain : memorial)(parts, m, s);
  // The quays: a stone wall into the water, an apron behind it up to the deck.
  for (const q of list) {
    const [dx, dz] = q.dir, ry = Math.atan2(-dz, dx) + Math.PI / 2, bed = WATER_LEVEL - 4;
    parts.add(new THREE.BoxGeometry(q.length, q.deck - bed, 2.4).translate(0, (q.deck - bed) / 2, 1.2), m.wall, q.x, bed, q.z, ry);
    parts.add(new THREE.BoxGeometry(q.length, q.deck - bed, QUAY.width).translate(0, (q.deck - bed) / 2 - .15, QUAY.width / 2 + 1), m.apron, q.x, bed, q.z, ry);
    for (const [x, z] of q.trees) { const t = (x * 7 + z * 13) % 1; trees.push([x, groundHeight(x, z) - 2, z, .7 + Math.abs(t) * .3, Math.abs(t), 1, .8]); }
  }
  group.add(...parts.meshes('village landmarks'));
  // Lamps on the squares and quays, bollards and boats along the quays.
  const lamps = [...squares.flatMap(s => s.lamps.map(([x, z]) => ({ x, z, y: s.y + .45 }))), ...list.flatMap(q => q.lamps.map(([x, z]) => ({ x, z, y: q.deck })))];
  group.add(instanced('village lamps', lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(instanced('quay bollards', list.flatMap(q => q.bollards.map(([x, z]) => ({ x, z, y: q.deck }))), bollardGeometry(), plain(0x2b2d30, { roughness: .5, metalness: .5 }), (p, d) => { d.position.y = p.y; }));
  const hulls = [[.95, .95, .92], [.2, .35, .6], [.7, .15, .12], [.15, .4, .3], [.9, .85, .6]];
  group.add(instanced('moored boats', list.flatMap(q => q.boats), boatGeometry(), plain(0xffffff, { roughness: .6 }), (b, d) => { d.position.y = WATER_LEVEL - .25; d.rotation.y = b.rot; const s = .8 + b.look * .5; d.scale.set(s, s, s); },
    (b, c) => c.setRGB(...hulls[Math.floor(b.look * hulls.length) % hulls.length])));
  for (const s of squares) for (const [x, z] of s.trees) { const t = Math.abs(Math.sin(x * .37 + z * .11)); trees.push([x, groundHeight(x, z) - 2, z, .6 + t * .3, t, 1, .7 + t * .2]); }
  if (plant && trees.length) { const stand = plant(trees); stand.name = 'village trees'; group.add(stand); }
  scene.add(group);
  return group;
}
