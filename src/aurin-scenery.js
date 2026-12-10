// Aurin's seafront and harbour quarter (aurin.js) as scenery: the quarter's
// lanes in setts, the promenade's paving with its balustrade, lamps (lit at
// the golden hour), benches and trees, the harbour square with its fountain.
// The houses and hotels are the kit's, built by world.js.
import * as THREE from 'three';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape, fountain } from './village-scenery.js';
import { lampGlow } from './lighting.js';
import { aurinPlan } from './aurin.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);

/** Adds Aurin's seafront to `scene`; `plan` is aurinPlan() (world.js shares it with the kit), `plant(trees)` makes a forest stand. */
export function buildAurin(scene, { plan = aurinPlan(), plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'aurin';
  const lanes = plan.streets.filter(s => s.kind === 'lane'), promenade = plan.streets.filter(s => s.kind === 'promenade');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x8a8378, { side: THREE.DoubleSide })); setts.name = 'aurin lanes';
  const paving = new THREE.Mesh(ribbons(promenade, .9), plain(0xd4cab2, { side: THREE.DoubleSide })); paving.name = 'aurin promenade';
  group.add(setts, paving);
  // The balustrade along the sea side of the promenade.
  const rail = new THREE.InstancedMesh(box(), plain(0xe2dccb), Math.max(1, plan.posts.length)), post = new THREE.Object3D();
  plan.posts.forEach(([x, z, angle, l], i) => { post.position.set(x, groundHeight(x, z) + .2, z); post.rotation.set(0, angle, 0); post.scale.set(.45, 1.05, l + .3); post.updateMatrix(); rail.setMatrixAt(i, post.matrix); });
  rail.count = plan.posts.length; rail.name = 'aurin balustrade'; group.add(rail);
  // The harbour square's paving, its fountain, benches and lamps.
  const square = new THREE.Mesh(new THREE.BoxGeometry(plan.square.w, 1.2, plan.square.d), plain(0xbdb5a3)); square.position.set(plan.square.x, plan.square.y - .1, plan.square.z); square.name = 'aurin square'; group.add(square);
  const parts = batch();
  fountain(parts, { stone: plain(0xd2cab8), water: plain(0x3c8f9e, { roughness: .2, metalness: .3 }) }, plan.fountain);
  group.add(...parts.meshes('aurin fountain'));
  group.add(instanced('aurin lamps', plan.lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(plan.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced('aurin benches', plan.benches, benchShape(), plain(0x5a4630, { roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'aurin trees'; group.add(stand); }
  scene.add(group);
  return group;
}
