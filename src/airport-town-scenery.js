// Calmeterre-Aéroport (airport-town.js) as scenery: the avenues' carriageways
// over their pavements, the cross lanes in setts, the parked cars and airport
// coaches, the station square with its kiosk, lamps (lit after dark), benches
// and trees. The flats, houses and hotels are the kit's, built by world.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape } from './village-scenery.js';
import { lampGlow } from './lighting.js';
import { airportTownPlan } from './airport-town.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const bare = parts => mergeGeometries(parts.map(g => g.toNonIndexed().deleteAttribute('uv')));
const carGeometry = () => bare([new THREE.BoxGeometry(1.8, .75, 4.3).translate(0, .62, 0), new THREE.BoxGeometry(1.6, .62, 2.2).translate(0, 1.3, -.25)]);
const coachGeometry = () => bare([new THREE.BoxGeometry(2.5, 2.9, 12).translate(0, 2, 0), new THREE.BoxGeometry(2.55, .9, 11).translate(0, 2.6, 0), ...[-3.6, 3.6].map(z => new THREE.BoxGeometry(2.3, .9, .8).translate(0, .45, z))]);

/** Adds Calmeterre-Aéroport to `scene`; `plan` is airportTownPlan() (world.js shares it with the kit), `plant(trees)` makes a forest stand. */
export function buildAirportTown(scene, { plan = airportTownPlan(), plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'airport town';
  const lanes = plan.streets.filter(s => s.kind === 'lane'), avenues = plan.streets.filter(s => s.kind === 'avenue');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x8a8378, { side: THREE.DoubleSide })); setts.name = 'airport town lanes';
  const carriageway = new THREE.Mesh(ribbons(avenues, .95), plain(0x6b6c64, { side: THREE.DoubleSide })); carriageway.name = 'airport town avenues';
  const pavements = new THREE.Mesh(ribbons(avenues, .86, 4), plain(0xc9c2ae, { side: THREE.DoubleSide })); pavements.name = 'airport town pavements';
  group.add(setts, carriageway, pavements);
  const carPaint = (p, c) => p.look < .28 ? c.setHSL(0, 0, .85) : p.look < .5 ? c.setHSL(.6, .04, .55) : p.look < .66 ? c.setHSL(0, 0, .07) : p.look < .8 ? c.setHSL(.99, .7, .35) : p.look < .94 ? c.setHSL(.61, .6, .3) : c.setHSL(.13, .8, .5);
  group.add(instanced('airport town cars', plan.cars, carGeometry(), plain(0xffffff, { roughness: .45, metalness: .35 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + .95; d.rotation.y = p.rot; }, carPaint));
  const coachPaint = (p, c) => p.look < .4 ? c.setHSL(.6, .55, .35) : p.look < .7 ? c.setHSL(.0, .6, .4) : c.setHSL(.1, .1, .9);
  group.add(instanced('airport town coaches', plan.coaches, coachGeometry(), plain(0xffffff, { roughness: .4, metalness: .3 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + 1; d.rotation.y = p.rot; }, coachPaint));
  const st = plan.station, slab = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.4, st.d), plain(0xbdb5a3)); slab.position.set(st.x, st.y - .2, st.z); slab.rotation.set(-st.tilt, 0, st.roll); slab.name = 'airport town station'; group.add(slab);
  const kiosk = batch(), green = plain(0x2f5a3a, { roughness: .7 }), cream = plain(0xe8dfc8);
  kiosk.add(new THREE.CylinderGeometry(2, 2, 2.8, 8).translate(0, 1.4, 0), cream, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  kiosk.add(new THREE.ConeGeometry(2.7, 1.3, 8).translate(0, 3.4, 0), green, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  group.add(...kiosk.meshes('airport town kiosk'));
  group.add(instanced('airport town lamps', plan.lamps, lampGeometry(), plain(0x2f3a30, { roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(plan.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced('airport town benches', plan.benches, benchShape(), plain(0x5a4630, { roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'airport town trees'; group.add(stand); }
  scene.add(group);
  return group;
}
