// Aurin's seafront and harbour quarter (aurin.js) as scenery: the quarter's
// lanes in setts, the promenade's paving with its balustrade, lamps (lit after
// dark), benches and trees, the harbour square with its fountain; the Avenue de
// la Gare's carriageway and pavements with its parked cars, the station square
// with its kiosk, the marina's quay, mole, pontoons, boats and yacht club, and
// the fish market hall. The houses, flats and hotels are the kit's, built by
// world.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { ribbons } from './city-scenery.js';
import { batch, instanced, lampGeometry, benchShape, fountain } from './village-scenery.js';
import { roofShape, roofMaterial, roofRepeats, ROOF_ROW } from './roof-kit.js';
import { lampGlow } from './lighting.js';
import { aurinPlan } from './aurin.js';

const plain = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...options });
const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const bare = parts => mergeGeometries(parts.map(g => g.toNonIndexed().deleteAttribute('uv')));
// A parked car, 4.3 m along z: body and cabin, tinted per instance.
const carGeometry = () => bare([new THREE.BoxGeometry(1.8, .75, 4.3).translate(0, .62, 0), new THREE.BoxGeometry(1.6, .62, 2.2).translate(0, 1.3, -.25)]);
// A moored yacht or launch, bow along +z: hull, cabin and (a yacht) a mast, the hull tinted per instance.
const hullGeometry = () => bare([new THREE.SphereGeometry(1, 10, 6).scale(1.2, .6, 3.4).translate(0, .3, 0), new THREE.BoxGeometry(1.5, .9, 2.4).translate(0, 1.1, -.4)]);
const mastGeometry = () => new THREE.CylinderGeometry(.07, .07, 9, 4).translate(0, 5.2, .4);
// A market stall: a table under a striped awning on two poles.
const stallGeometry = () => bare([new THREE.BoxGeometry(2.4, .1, 1.2).translate(0, .9, 0), new THREE.BoxGeometry(2.6, .08, 1.6).translate(0, 2.3, 0), ...[-1.2, 1.2].map(x => new THREE.BoxGeometry(.08, 2.3, .08).translate(x, 1.15, .7))]);

/** Adds Aurin's seafront to `scene`; `plan` is aurinPlan() (world.js shares it with the kit), `plant(trees)` makes a forest stand. */
export function buildAurin(scene, { plan = aurinPlan(), plant = null } = {}) {
  const group = new THREE.Group(); group.name = 'aurin';
  const lanes = plan.streets.filter(s => s.kind === 'lane'), promenade = plan.streets.filter(s => s.kind === 'promenade'), avenue = plan.streets.filter(s => s.kind === 'avenue');
  const setts = new THREE.Mesh(ribbons(lanes, .9), plain(0x8a8378, { side: THREE.DoubleSide })); setts.name = 'aurin lanes';
  const paving = new THREE.Mesh(ribbons(promenade, .9), plain(0xd4cab2, { side: THREE.DoubleSide })); paving.name = 'aurin promenade';
  group.add(setts, paving);
  // The avenue: its carriageway over its pavements, the parked cars along the kerbs.
  const carriageway = new THREE.Mesh(ribbons(avenue, .95), plain(0x6b6c64, { side: THREE.DoubleSide })); carriageway.name = 'aurin avenue';
  const pavements = new THREE.Mesh(ribbons(avenue, .86, 4), plain(0xc9c2ae, { side: THREE.DoubleSide })); pavements.name = 'aurin pavements';
  group.add(carriageway, pavements);
  const carPaint = (p, c) => p.look < .28 ? c.setHSL(0, 0, .85) : p.look < .5 ? c.setHSL(.6, .04, .55) : p.look < .66 ? c.setHSL(0, 0, .07) : p.look < .8 ? c.setHSL(.99, .7, .35) : p.look < .94 ? c.setHSL(.61, .6, .3) : c.setHSL(.13, .8, .5);
  group.add(instanced('aurin cars', plan.cars, carGeometry(), plain(0xffffff, { roughness: .45, metalness: .35 }), (p, d, x, z) => { d.position.y = groundHeight(x, z) + .95; d.rotation.y = p.rot; }, carPaint));
  // The station square: a slab tilted to the plain's fall, and its kiosk.
  const st = plan.station, slab = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.4, st.d), plain(0xbdb5a3)); slab.position.set(st.x, st.y - .2, st.z); slab.rotation.x = -st.tilt; slab.name = 'aurin station'; group.add(slab);
  const kiosk = batch(), green = plain(0x2f5a3a, { roughness: .7 }), cream = plain(0xe8dfc8);
  kiosk.add(new THREE.CylinderGeometry(2, 2, 2.8, 8).translate(0, 1.4, 0), cream, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  kiosk.add(new THREE.ConeGeometry(2.7, 1.3, 8).translate(0, 3.4, 0), green, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  kiosk.add(new THREE.CylinderGeometry(.12, .12, .8, 6).translate(0, 4.4, 0), green, st.kiosk.x, st.kiosk.y, st.kiosk.z);
  group.add(...kiosk.meshes('aurin kiosk'));
  // The marina: quay, mole and yacht club in stone and render, pontoons in timber, boats at their berths.
  const ma = plan.marina, stone = plain(0xa9a29a), works = batch();
  works.add(new THREE.BoxGeometry(ma.quay.w, ma.quay.top - ma.quay.bed, ma.quay.d).translate(0, (ma.quay.top - ma.quay.bed) / 2, 0), stone, ma.quay.x, ma.quay.bed, ma.quay.z);
  for (const m of ma.moles) works.add(new THREE.BoxGeometry(m.w, m.top - m.bed, m.l).translate(0, (m.top - m.bed) / 2, 0), stone, m.x, m.bed, m.z, m.angle);
  works.add(new THREE.CylinderGeometry(1.2, 1.5, 5, 10).translate(0, 2.5, 0), plain(0xf2eee4), ma.light.x, ma.light.y, ma.light.z);
  works.add(new THREE.CylinderGeometry(1.3, 1.3, 1.6, 10).translate(0, 5.8, 0), plain(0x2e9e4a, { emissive: 0x1c7a34 }), ma.light.x, ma.light.y, ma.light.z);
  const club = ma.club, white = plain(0xf4f1e8), glass = plain(0x6f8e9a, { roughness: .25, metalness: .4 });
  works.add(new THREE.BoxGeometry(club.w, 7.2, club.d).translate(0, 3.6, 0), white, club.x, club.y, club.z);
  works.add(new THREE.BoxGeometry(club.w - 2, 2.2, .3).translate(0, 5, club.d / 2 + .1), glass, club.x, club.y, club.z);
  works.add(new THREE.BoxGeometry(club.w - 2, 2.2, .3).translate(0, 1.8, club.d / 2 + .1), glass, club.x, club.y, club.z);
  works.add(new THREE.BoxGeometry(club.w + 1.2, .5, club.d + 1.2).translate(0, 7.4, 0), plain(0x4d5560), club.x, club.y, club.z);
  works.add(new THREE.BoxGeometry(5, 12, 5).translate(0, 6, 0), white, club.x + club.w / 2 - 2.5, club.y, club.z - club.d / 2 + 2.5);
  works.add(new THREE.BoxGeometry(6, .4, 6).translate(0, 12.2, 0), plain(0x4d5560), club.x + club.w / 2 - 2.5, club.y, club.z - club.d / 2 + 2.5);
  group.add(...works.meshes('aurin marina'));
  group.add(instanced('aurin pontoons', ma.pontoons, box(), plain(0x8a6a44, { roughness: .9 }), (p, d) => { d.position.set(p.x, p.y, (p.from + p.to) / 2); d.scale.set(3, .6, p.to - p.from); }));
  const hullPaint = (p, c) => p.look < .55 ? c.setHSL(.1, .08, .92) : p.look < .7 ? c.setHSL(.62, .5, .25) : p.look < .85 ? c.setHSL(.1, .08, .92) : c.setHSL(.99, .7, .4);
  group.add(instanced('aurin boats', ma.boats, hullGeometry(), plain(0xffffff, { roughness: .5, metalness: .1 }), (p, d) => { d.position.y = ma.quay.top - 1.7; d.rotation.y = p.rot; }, hullPaint));
  group.add(instanced('aurin masts', ma.boats.filter(b => b.sail), mastGeometry(), plain(0xd8d8d2, { roughness: .4, metalness: .6 }), (p, d) => { d.position.y = ma.quay.top - 1.7; d.rotation.y = p.rot; }));
  // The fish market hall: a hipped pantile roof on its pillars, the stalls under it.
  const mk = plan.market, roof = new THREE.InstancedMesh(roofShape(true), roofMaterial({ roughness: .88 }), 1), pose = new THREE.Object3D();
  pose.position.set(mk.x, mk.y + 4.6, mk.z); pose.scale.set(mk.w * 1.15, mk.w * .4, mk.d * 1.06); pose.updateMatrix(); roof.setMatrixAt(0, pose.matrix); roof.setColorAt(0, new THREE.Color().setHSL(.04, .45, .33));
  roof.geometry.setAttribute('facade', new THREE.InstancedBufferAttribute(new Float32Array(roofRepeats(1.2 * mk.w * 1.15, .55 * mk.w * .4, 1.2 * mk.d * 1.06, ROOF_ROW.tile)), 3));
  roof.name = 'aurin market roof'; group.add(roof);
  group.add(instanced('aurin market pillars', mk.pillars, box(), plain(0xd9d2c0), (p, d) => { d.position.y = mk.y + .2; d.scale.set(.7, 5.9, .7); }));
  const awning = (p, c) => p.look < .35 ? c.setHSL(.6, .5, .4) : p.look < .7 ? c.setHSL(.0, .6, .45) : c.setHSL(.12, .55, .55);
  group.add(instanced('aurin stalls', mk.stalls, stallGeometry(), plain(0xffffff, { roughness: .8 }), (p, d) => { d.position.y = mk.y + .3; }, awning));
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
