// The villages' character (villages.js) as scenery: each square's paving with
// its fountain or war memorial, lamps and trees; the lakeside villages' quays
// with their stone wall, apron, bollards, lamps, trees and moored boats. The
// squares' paving, the lamps, the bollards and the boats are instanced, the
// fountains and memorials merged by material: a dozen draws for every village.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { villageSquares, quays, villageCharacter, QUAY } from './villages.js';
import { shoreHamlets } from './shore-hamlets.js';
import { lampGlow } from './lighting.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...options });

/** Parts merged by material, each placed at (x, y, z) turned `ry`. */
export function batch() {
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
export function instanced(name, places, geometry, material, fit, tint = null) {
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
export const lampGeometry = () => mergeGeometries([new THREE.CylinderGeometry(.07, .1, 4, 6).translate(0, 2, 0), new THREE.BoxGeometry(.45, .5, .45).translate(0, 4.2, 0), new THREE.ConeGeometry(.35, .25, 4).rotateY(Math.PI / 4).translate(0, 4.55, 0)].map(g => g.toNonIndexed().deleteAttribute('uv')));
// A park bench: seat, back and two ends; a bus shelter: a glass back and sides under a flat roof, with a bench.
export const benchShape = () => mergeGeometries([new THREE.BoxGeometry(2, .08, .5).translate(0, .45, 0), new THREE.BoxGeometry(2, .5, .06).translate(0, .75, -.25), ...[-.85, .85].map(x => new THREE.BoxGeometry(.08, .45, .45).translate(x, .22, 0))].map(g => g.toNonIndexed().deleteAttribute('uv')));
export const shelterShape = () => mergeGeometries([new THREE.BoxGeometry(4, 2.4, .1).translate(0, 1.2, -1), ...[-2, 2].map(x => new THREE.BoxGeometry(.1, 2.4, 2).translate(x, 1.2, 0)), new THREE.BoxGeometry(4.6, .15, 2.6).translate(0, 2.5, 0), new THREE.BoxGeometry(3.6, .4, .4).translate(0, .6, -.6)].map(g => g.toNonIndexed().deleteAttribute('uv')));
export const bollardGeometry = () => new THREE.CylinderGeometry(.22, .26, .9, 8).translate(0, .45, 0);
// A moored boat: a hull with a raked bow, a cabin and a short mast.
function boatGeometry() {
  const hull = new THREE.BoxGeometry(2.2, 1, 6).translate(0, .5, 0), bow = new THREE.ConeGeometry(1.1, 1.6, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 1, 1).translate(0, .5, 3.8);
  const cabin = new THREE.BoxGeometry(1.6, .9, 2.2).translate(0, 1.4, -.6), mast = new THREE.CylinderGeometry(.05, .05, 5, 5).translate(0, 3.5, .6);
  return mergeGeometries([hull, bow, cabin, mast].map(g => g.toNonIndexed().deleteAttribute('uv')));
}

// A fountain: a round stone basin holding water, a column and an upper bowl.
export function fountain(parts, m, s) {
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
    wall: plain(0x9a9384, { roughness: 1 }), apron: plain(0xc8c1b0, { roughness: 1 }), timber: plain(0x6b4a2c, { roughness: .85 }), shingle: plain(0x4e3f33, { roughness: .9, side: THREE.DoubleSide }),
    deck: plain(0x8b6b45, { roughness: .9 }), yard: plain(0xa89d8a, { roughness: 1 }) };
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
  // Each village's own: a market hall by the square, a walled churchyard with a lychgate, a boathouse and a bathing jetty by the lake.
  const characters = villageCharacter();
  // A jetty: planks on posts from the lake bed, straight out from the shore.
  const jettyParts = j => {
    const [dx, dz] = j.dir, ry = Math.atan2(dx, dz), bed = WATER_LEVEL - 3.5;
    parts.add(new THREE.BoxGeometry(2.4, .22, j.length).translate(0, 0, j.length / 2), m.deck, j.x, j.deck, j.z, ry);
    for (let t = 2; t < j.length; t += 4) for (const side of [-1, 1]) parts.add(new THREE.CylinderGeometry(.12, .12, j.deck - bed, 5).translate(side * 1.05, (j.deck - bed) / 2, t), m.timber, j.x, bed, j.z, ry);
  };
  const gable = (w, rise, l) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.6, 0, -.6, .6, 0, -.6, 0, .55, -.6, -.6, 0, .6, 0, .55, .6, .6, 0, .6, -.6, 0, -.6, 0, .55, -.6, 0, .55, .6, -.6, 0, -.6, 0, .55, .6, -.6, 0, .6, .6, 0, -.6, .6, 0, .6, 0, .55, .6, .6, 0, -.6, 0, .55, .6, 0, .55, -.6]), 3)); g.computeVertexNormals(); return g.scale(w / 1.2, rise / .55, l / 1.2); };
  for (const c of characters) {
    if (c.hall) {
      const h = c.hall;
      parts.add(new THREE.BoxGeometry(h.w + 2, .4, h.d + 2).translate(0, .2, 0), m.stone, h.x, h.y, h.z, h.rot);
      for (const px of [-h.w / 2 + 1, 0, h.w / 2 - 1]) for (const pz of [-h.d / 2 + 1, h.d / 2 - 1]) parts.add(new THREE.CylinderGeometry(.2, .22, 3.6, 7).translate(px, 2.2, pz), m.timber, h.x, h.y, h.z, h.rot);
      parts.add(new THREE.BoxGeometry(h.w + .6, .35, .35).translate(0, 4.1, -h.d / 2 + 1), m.timber, h.x, h.y, h.z, h.rot);
      parts.add(new THREE.BoxGeometry(h.w + .6, .35, .35).translate(0, 4.1, h.d / 2 - 1), m.timber, h.x, h.y, h.z, h.rot);
      parts.add(gable(h.d + 2.6, (h.d + 2.6) * .42, h.w + 2.6).rotateY(Math.PI / 2).translate(0, 4.2, 0), m.shingle, h.x, h.y, h.z, h.rot);
    }
    if (c.yard) {
      const y = c.yard, g = groundHeight(y.x, y.z), n = 28;
      for (let i = 0; i < n; i++) {
        const a = (i + .5) / n * Math.PI * 2, da = Math.abs(((a - y.gate + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);
        if (da < .17) continue;
        const wx = y.x + Math.cos(a) * y.radius, wz = y.z + Math.sin(a) * y.radius, wy = groundHeight(wx, wz);
        parts.add(new THREE.BoxGeometry(Math.PI * 2 * y.radius / n + .25, 1.6, .45).translate(0, .5, 0), m.yard, wx, wy - .3, wz, -a);
      }
      // The lychgate: two posts and a little gabled roof over the gap.
      const gx = y.x + Math.cos(y.gate) * y.radius, gz = y.z + Math.sin(y.gate) * y.radius, gy = groundHeight(gx, gz), ry = -y.gate;
      for (const side of [-1.4, 1.4]) parts.add(new THREE.BoxGeometry(.3, 2.8, .3).translate(side, 1.4, 0), m.timber, gx, gy - .2, gz, ry);
      parts.add(gable(2.2, .9, 3.8).translate(0, 2.8, 0), m.shingle, gx, gy - .2, gz, ry + Math.PI / 2);
      void g;
    }
    if (c.boathouse) {
      const b = c.boathouse;
      parts.add(new THREE.BoxGeometry(b.w, 3.6, b.d).translate(0, 1.8, 0), m.timber, b.x, b.y, b.z, b.rot);
      parts.add(gable(b.w + 1.2, (b.w + 1.2) * .5, b.d + 1).translate(0, 3.6, 0), m.shingle, b.x, b.y, b.z, b.rot);
    }
    if (c.jetty) jettyParts(c.jetty);
  }
  // The shore hamlets' jetties (shore-hamlets.js); their houses are the kit's, built by world.js.
  for (const h of shoreHamlets()) jettyParts(h.jetty);
  group.add(...parts.meshes('village landmarks'));
  // Benches round the fountain, a bus shelter at the rim, yews in the churchyards.
  const benchGeometry = benchShape();
  group.add(instanced('village benches', characters.flatMap(c => { const s = squares.find(s => s.village === c.village); return c.benches.map(b => ({ ...b, y: s.y + .45 })); }), benchGeometry, plain(0x5a4630, { roughness: .8 }), (b, d) => { d.position.y = b.y; d.rotation.y = b.rot; }));
  const shelterGeometry = shelterShape();
  group.add(instanced('bus shelters', characters.filter(c => c.shelter).map(c => c.shelter), shelterGeometry, plain(0x7f9398, { roughness: .4, metalness: .4 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  group.add(instanced('churchyard yews', characters.filter(c => c.yard).flatMap(c => c.yard.yews.map(([x, z], i) => ({ x, z, i }))), new THREE.ConeGeometry(1.5, 7, 7).translate(0, 3.5, 0), plain(0x2a4a24, { roughness: 1 }), (p, d) => { d.position.y = groundHeight(p.x, p.z) - .3; const s = .85 + (p.i % 3) * .12; d.scale.set(s, s, s); }));
  // Lamps on the squares and quays, bollards and boats along the quays.
  const lamps = [...squares.flatMap(s => s.lamps.map(([x, z]) => ({ x, z, y: s.y + .45 }))), ...list.flatMap(q => q.lamps.map(([x, z]) => ({ x, z, y: q.deck })))];
  group.add(instanced('village lamps', lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(lamps.map(p => [p.x, p.y, p.z])));
  group.add(instanced('quay bollards', list.flatMap(q => q.bollards.map(([x, z]) => ({ x, z, y: q.deck }))), bollardGeometry(), plain(0x2b2d30, { roughness: .5, metalness: .5 }), (p, d) => { d.position.y = p.y; }));
  const hulls = [[.95, .95, .92], [.2, .35, .6], [.7, .15, .12], [.15, .4, .3], [.9, .85, .6]];
  group.add(instanced('moored boats', [...list.flatMap(q => q.boats), ...shoreHamlets().flatMap(h => h.boats)], boatGeometry(), plain(0xffffff, { roughness: .6 }), (b, d) => { d.position.y = WATER_LEVEL - .25; d.rotation.y = b.rot; const s = .8 + b.look * .5; d.scale.set(s, s, s); },
    (b, c) => c.setRGB(...hulls[Math.floor(b.look * hulls.length) % hulls.length])));
  for (const s of squares) for (const [x, z] of s.trees) { const t = Math.abs(Math.sin(x * .37 + z * .11)); trees.push([x, groundHeight(x, z) - 2, z, .6 + t * .3, t, 1, .7 + t * .2]); }
  if (plant && trees.length) { const stand = plant(trees); stand.name = 'village trees'; group.add(stand); }
  scene.add(group);
  return group;
}
