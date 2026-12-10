// Port Serein's town (port-serein.js) as scenery: the avenues' carriageways
// over their pavements, the cross lanes in setts, the parked cars, the station
// square with its kiosk, the lakefront promenade's paving with its balustrade,
// lamps (lit after dark), benches and trees. The flats, houses and hotels are
// the kit's, built by world.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape } from './village-scenery.js';
import { lampGlow } from './lighting.js';
import { portSereinPlan } from './port-serein.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const bare = parts => mergeGeometries(parts.map(g => g.toNonIndexed().deleteAttribute('uv')));
const carGeometry = () => bare([new THREE.BoxGeometry(1.8, .75, 4.3).translate(0, .62, 0), new THREE.BoxGeometry(1.6, .62, 2.2).translate(0, 1.3, -.25)]);

/** Adds Port Serein's town to `scene`; `plan` is portSereinPlan() (world.js shares it with the kit), `plant(trees)` makes a forest stand. */
export function buildPortSerein(scene, { plan = portSereinPlan(), plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'port serein';
  const lanes = plan.streets.filter(s => s.kind === 'lane'), promenade = plan.streets.filter(s => s.kind === 'promenade'), avenues = plan.streets.filter(s => s.kind === 'avenue');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x8a8378, { side: THREE.DoubleSide })); setts.name = 'port serein lanes';
  const paving = new THREE.Mesh(ribbons(promenade, .9), plain(0xd4cab2, { side: THREE.DoubleSide })); paving.name = 'port serein promenade';
  const carriageway = new THREE.Mesh(ribbons(avenues, .95), plain(0x6b6c64, { side: THREE.DoubleSide })); carriageway.name = 'port serein avenues';
  const pavements = new THREE.Mesh(ribbons(avenues, .86, 4), plain(0xc9c2ae, { side: THREE.DoubleSide })); pavements.name = 'port serein pavements';
  group.add(setts, paving, carriageway, pavements);
  const carPaint = (p, c) => p.look < .28 ? c.setHSL(0, 0, .85) : p.look < .5 ? c.setHSL(.6, .04, .55) : p.look < .66 ? c.setHSL(0, 0, .07) : p.look < .8 ? c.setHSL(.99, .7, .35) : p.look < .94 ? c.setHSL(.61, .6, .3) : c.setHSL(.13, .8, .5);
  group.add(instanced('port serein cars', plan.cars, carGeometry(), plain(0xffffff, { roughness: .45, metalness: .35 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + .95; d.rotation.y = p.rot; }, carPaint));
  // The station square: a slab tilted to the ground's fall both ways, and its kiosk.
  const st = plan.station, slab = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.4, st.d), plain(0xbdb5a3)); slab.position.set(st.x, st.y - .2, st.z); slab.rotation.set(-st.tilt, 0, st.roll); slab.name = 'port serein station'; group.add(slab);
  const kiosk = batch(), green = plain(0x2f5a3a, { roughness: .7 }), cream = plain(0xe8dfc8);
  kiosk.add(new THREE.CylinderGeometry(2, 2, 2.8, 8).translate(0, 1.4, 0), cream, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  kiosk.add(new THREE.ConeGeometry(2.7, 1.3, 8).translate(0, 3.4, 0), green, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  group.add(...kiosk.meshes('port serein kiosk'));
  // The balustrade along the water side of the promenade.
  const rail = new THREE.InstancedMesh(box(), plain(0xe2dccb), Math.max(1, plan.posts.length)), post = new THREE.Object3D();
  plan.posts.forEach(([x, z, angle, l], i) => { post.position.set(x, groundHeight(x, z) + .2, z); post.rotation.set(0, angle, 0); post.scale.set(.45, 1.05, l + .3); post.updateMatrix(); rail.setMatrixAt(i, post.matrix); });
  rail.count = plan.posts.length; rail.name = 'port serein balustrade'; group.add(rail);
  group.add(instanced('port serein lamps', plan.lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(plan.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced('port serein benches', plan.benches, benchShape(), plain(0x5a4630, { roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'port serein trees'; group.add(stand); }
  scene.add(group);
  return group;
}
