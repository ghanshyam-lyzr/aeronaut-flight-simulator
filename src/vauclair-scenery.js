// Vauclair's resort (vauclair.js) as scenery: the boulevard's carriageway over
// its pavements, the quarter's lanes, the Place du Téléphérique's terrace with
// its wall, balustrade, fountain, lamps (lit after dark), benches and bus
// shelter, the coaches and the parked cars, and the spruces. The chalets and
// hotels are the kit's, built by world.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape, shelterShape, fountain } from './village-scenery.js';
import { lampGlow } from './lighting.js';
import { vauclairPlan } from './vauclair.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const bare = parts => mergeGeometries(parts.map(g => g.toNonIndexed().deleteAttribute('uv')));
const carGeometry = () => bare([new THREE.BoxGeometry(1.8, .75, 4.3).translate(0, .62, 0), new THREE.BoxGeometry(1.6, .62, 2.2).translate(0, 1.3, -.25)]);
// A coach, 12 m along z: a tall body on its wheels, a dark window band, tinted per instance.
const coachGeometry = () => bare([new THREE.BoxGeometry(2.5, 2.9, 12).translate(0, 2, 0), new THREE.BoxGeometry(2.55, .9, 11).translate(0, 2.6, 0), ...[-3.6, 3.6].map(z => new THREE.BoxGeometry(2.3, .9, .8).translate(0, .45, z))]);

/** Adds Vauclair's resort to `scene`; `plan` is vauclairPlan() (world.js shares it with the kit), `plant(trees)` makes a forest stand. */
export function buildVauclair(scene, { plan = vauclairPlan(), plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'vauclair';
  const lanes = plan.streets.filter(s => s.kind === 'lane'), boulevard = plan.streets.filter(s => s.kind === 'avenue');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x857d72, { side: THREE.DoubleSide })); setts.name = 'vauclair lanes';
  const carriageway = new THREE.Mesh(ribbons(boulevard, .95), plain(0x6b6c64, { side: THREE.DoubleSide })); carriageway.name = 'vauclair boulevard';
  const pavements = new THREE.Mesh(ribbons(boulevard, .86, 3), plain(0xc4bcaa, { side: THREE.DoubleSide })); pavements.name = 'vauclair pavements';
  group.add(setts, carriageway, pavements);
  // The terrace: its slab from the wall's foot to the paving, in stone with a paved top.
  const sq = plan.square, slab = new THREE.Mesh(new THREE.BoxGeometry(sq.w, sq.top - sq.bed, sq.d), plain(0x9a918a)); slab.position.set(sq.x, (sq.top + sq.bed) / 2, sq.z); slab.name = 'vauclair terrace';
  const paving = new THREE.Mesh(new THREE.BoxGeometry(sq.w - 1, .3, sq.d - 1), plain(0xbfb7a6)); paving.position.set(sq.x, sq.top + .1, sq.z); paving.name = 'vauclair square';
  group.add(slab, paving);
  const rail = new THREE.InstancedMesh(box(), plain(0xe2dccb), Math.max(1, plan.posts.length)), post = new THREE.Object3D();
  plan.posts.forEach((p, i) => { post.position.set(p.x, p.y + .2, p.z); post.rotation.set(0, p.angle, 0); post.scale.set(.45, sq.wall, p.l + .3); post.updateMatrix(); rail.setMatrixAt(i, post.matrix); });
  rail.count = plan.posts.length; rail.name = 'vauclair balustrade'; group.add(rail);
  const parts = batch();
  fountain(parts, { stone: plain(0xd2cab8), water: plain(0x3c8f9e, { roughness: .2, metalness: .3 }) }, plan.fountain);
  group.add(...parts.meshes('vauclair fountain'));
  group.add(instanced('vauclair shelter', [plan.shelter], shelterShape(), plain(0x3a4a44, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y + .3; d.rotation.y = p.rot; }));
  group.add(instanced('vauclair lamps', plan.lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(plan.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced('vauclair benches', plan.benches, benchShape(), plain(0x5a4630, { roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  const coachPaint = (p, c) => p.look < .4 ? c.setHSL(.6, .55, .35) : p.look < .7 ? c.setHSL(.0, .6, .4) : c.setHSL(.1, .1, .9);
  group.add(instanced('vauclair coaches', plan.coaches, coachGeometry(), plain(0xffffff, { roughness: .4, metalness: .3 }), (p, d) => { d.position.y = p.y + .3; d.rotation.y = p.rot; }, coachPaint));
  const carPaint = (p, c) => p.look < .28 ? c.setHSL(0, 0, .85) : p.look < .5 ? c.setHSL(.6, .04, .55) : p.look < .66 ? c.setHSL(0, 0, .07) : p.look < .8 ? c.setHSL(.99, .7, .35) : p.look < .94 ? c.setHSL(.61, .6, .3) : c.setHSL(.13, .8, .5);
  group.add(instanced('vauclair cars', plan.cars, carGeometry(), plain(0xffffff, { roughness: .45, metalness: .35 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + .95; d.rotation.y = p.rot; }, carPaint));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'vauclair trees'; group.add(stand); }
  scene.add(group);
  return group;
}
