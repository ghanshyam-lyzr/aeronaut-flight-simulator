// A town of the kit (town-kit.js) as scenery: the avenues' carriageways over
// their pavements, bridge decks with parapets and piers, cross lanes in setts,
// the promenade's paving with its balustrade, the station square with its
// kiosk, parked cars and coaches, lamps (lit after dark), benches and trees.
// The flats, houses and hotels are the house kit's, built by world.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape } from './village-scenery.js';
import { lampGlow } from './lighting.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const bare = parts => mergeGeometries(parts.map(g => g.toNonIndexed().deleteAttribute('uv')));
const carGeometry = () => bare([new THREE.BoxGeometry(1.8, .75, 4.3).translate(0, .62, 0), new THREE.BoxGeometry(1.6, .62, 2.2).translate(0, 1.3, -.25)]);
const coachGeometry = () => bare([new THREE.BoxGeometry(2.5, 2.9, 12).translate(0, 2, 0), new THREE.BoxGeometry(2.55, .9, 11).translate(0, 2.6, 0), ...[-3.6, 3.6].map(z => new THREE.BoxGeometry(2.3, .9, .8).translate(0, .45, z))]);
const carPaint = (p, c) => p.look < .28 ? c.setHSL(0, 0, .85) : p.look < .5 ? c.setHSL(.6, .04, .55) : p.look < .66 ? c.setHSL(0, 0, .07) : p.look < .8 ? c.setHSL(.99, .7, .35) : p.look < .94 ? c.setHSL(.61, .6, .3) : c.setHSL(.13, .8, .5);
const coachPaint = (p, c) => p.look < .4 ? c.setHSL(.6, .55, .35) : p.look < .7 ? c.setHSL(.0, .6, .4) : c.setHSL(.1, .1, .9);

/** Adds a town's scenery to `scene` under group `key`; `plan` is townPlan(spec, …) (world.js shares it with the house kit), `plant(trees)` makes a forest stand. */
export function buildTown(scene, key, plan, { plant = null } = {}) {
  const group = new THREE.Group(); group.name = key;
  const lanes = plan.streets.filter(s => s.kind === 'lane'), promenade = plan.streets.filter(s => s.kind === 'promenade'), avenues = plan.streets.filter(s => s.kind === 'avenue');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x8a8378, { side: THREE.DoubleSide })); setts.name = `${key} lanes`;
  const carriageway = new THREE.Mesh(ribbons(avenues, .95), plain(0x6b6c64, { side: THREE.DoubleSide })); carriageway.name = `${key} avenues`;
  const pavements = new THREE.Mesh(ribbons(avenues, .86, 4), plain(0xc9c2ae, { side: THREE.DoubleSide })); pavements.name = `${key} pavements`;
  group.add(setts, carriageway, pavements);
  if (promenade.length) { const paving = new THREE.Mesh(ribbons(promenade, .9), plain(0xd4cab2, { side: THREE.DoubleSide })); paving.name = `${key} promenade`; group.add(paving); }
  const works = batch(), concrete = plain(0xa8a49c), stone = plain(0x8f8780);
  for (const br of plan.bridges) {
    const dx = br.to[0] - br.from[0], dz = br.to[1] - br.from[1], l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), cx = (br.from[0] + br.to[0]) / 2, cz = (br.from[1] + br.to[1]) / 2;
    works.add(new THREE.BoxGeometry(br.width, 1.2, l + 4).translate(0, .2, 0), concrete, cx, br.y - .1, cz, ry);
    for (const side of [-1, 1]) works.add(new THREE.BoxGeometry(.4, br.parapet, l + 4).translate(side * (br.width / 2 - .2), br.parapet / 2, 0), concrete, cx, br.y + .9, cz, ry);
    for (const [px, pz] of [br.from, br.to]) { const g = groundHeight(px, pz) - 3; works.add(new THREE.BoxGeometry(br.width - 2, br.y - g, 3).translate(0, (br.y - g) / 2, 0), stone, px, g, pz, ry); }
  }
  if (plan.bridges.length) group.add(...works.meshes(`${key} bridges`));
  group.add(instanced(`${key} cars`, plan.cars, carGeometry(), plain(0xffffff, { roughness: .45, metalness: .35 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + .95; d.rotation.y = p.rot; }, carPaint));
  if (plan.coaches.length) group.add(instanced(`${key} coaches`, plan.coaches, coachGeometry(), plain(0xffffff, { roughness: .4, metalness: .3 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + 1; d.rotation.y = p.rot; }, coachPaint));
  if (plan.station) {
    const st = plan.station, slab = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.4, st.d), plain(0xbdb5a3)); slab.position.set(st.x, st.y - .2, st.z); slab.rotation.set(-st.tilt, 0, st.roll); slab.name = `${key} station`; group.add(slab);
    const kiosk = batch(), green = plain(0x2f5a3a, { roughness: .7 }), cream = plain(0xe8dfc8);
    kiosk.add(new THREE.CylinderGeometry(2, 2, 2.8, 8).translate(0, 1.4, 0), cream, st.kiosk.x, st.kiosk.y, st.kiosk.z);
    kiosk.add(new THREE.ConeGeometry(2.7, 1.3, 8).translate(0, 3.4, 0), green, st.kiosk.x, st.kiosk.y, st.kiosk.z);
    group.add(...kiosk.meshes(`${key} kiosk`));
  }
  if (plan.posts.length) {
    const rail = new THREE.InstancedMesh(box(), plain(0xe2dccb), plan.posts.length), post = new THREE.Object3D();
    plan.posts.forEach(([x, z, angle, l], i) => { post.position.set(x, groundHeight(x, z) + .2, z); post.rotation.set(0, angle, 0); post.scale.set(.45, 1.05, l + .3); post.updateMatrix(); rail.setMatrixAt(i, post.matrix); });
    rail.name = `${key} balustrade`; group.add(rail);
  }
  group.add(instanced(`${key} lamps`, plan.lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(plan.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced(`${key} benches`, plan.benches, benchShape(), plain(0x5a4630, { roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = `${key} trees`; group.add(stand); }
  scene.add(group);
  return group;
}
