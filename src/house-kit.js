// A kit of real houses for the villages, their streets, the hamlets and the
// farms, in place of plain boxes under a gable: every wall carries a window
// tile that repeats once per window (the city's facade trick, city-scenery.js),
// with a door on the ground floor and shutters above, and each region builds
// in its own way. Alpine valleys: chalets, a timber upper storey on a stone
// plinth under deep low eaves, with a balcony along the front. The plateau and
// the highlands: stone farmhouses under slate, half of them hipped. The
// lowlands and the coasts: rendered houses under terracotta. Barns and sheds in
// dark timber or corrugated cladding. Every house has a chimney. All instanced:
// a set of a thousand houses is eight or nine draws.
import * as THREE from 'three';
import { hash } from './terrain.js';
import { regionAt } from './regions.js';
import { facadeMaterial } from './city-scenery.js';
import { roofShape, roofMaterial, roofRepeats, ROOF_ROW } from './roof-kit.js';

/** Which way a region builds: 'alpine', 'stone' or 'render'. */
export function regionStyle(x, z) {
  const id = regionAt(x, z)?.id;
  if (id === 'eastern-plateau' || id === 'western-highlands') return 'stone';
  if (id === 'eastern-lowlands' || id === 'southern-basin' || id === 'southern-coast') return 'render';
  return 'alpine';
}

// The kit's shapes: a unit box on its base, the villages' gable (ridge along z,
// overhanging a tenth), a hipped roof (its ridge shortened to the middle half)
// and a balcony rail with its floor.
const unitBox = () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const fromTriangles = vertices => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3)); g.computeVertexNormals(); return g; };
export const gableGeometry = () => fromTriangles([
  -.6, 0, -.6, .6, 0, -.6, 0, .55, -.6,
  -.6, 0, .6, 0, .55, .6, .6, 0, .6,
  -.6, 0, -.6, 0, .55, -.6, 0, .55, .6, -.6, 0, -.6, 0, .55, .6, -.6, 0, .6,
  .6, 0, -.6, .6, 0, .6, 0, .55, .6, .6, 0, -.6, 0, .55, .6, 0, .55, -.6,
]);
export const hipGeometry = () => fromTriangles([
  -.6, 0, -.6, .6, 0, -.6, 0, .55, -.3,
  -.6, 0, .6, 0, .55, .3, .6, 0, .6,
  -.6, 0, -.6, 0, .55, -.3, 0, .55, .3, -.6, 0, -.6, 0, .55, .3, -.6, 0, .6,
  .6, 0, -.6, .6, 0, .6, 0, .55, .3, .6, 0, -.6, 0, .55, .3, 0, .55, -.3,
]);
function balcony() {
  const floor = new THREE.BoxGeometry(1, .18, 1).translate(0, .09, 0), rail = new THREE.BoxGeometry(.08, .95, 1).translate(.46, .65, 0);
  const posts = [-.45, -.15, .15, .45].map(z => new THREE.BoxGeometry(.08, .95, .06).translate(.46, .65, z));
  const parts = [floor, rail, ...posts].map(g => g.toNonIndexed());
  const merged = new THREE.BufferGeometry(), positions = [], normals = [];
  for (const g of parts) { positions.push(...g.attributes.position.array); normals.push(...g.attributes.normal.array); g.dispose(); }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

/** The look of one house: its kit, tints, roof shape and chimney, from its region, kind and draws. */
export function houseLook(h) {
  const style = regionStyle(h.x, h.z), t = hash(Math.floor(h.x * 2) + 11, Math.floor(h.z * 2) + 7), k = h.look ?? t, wall = new THREE.Color(), roof = new THREE.Color();
  const chimney = new THREE.Color().setHSL(t < .5 ? .04 : .08, t < .5 ? .35 : .05, t < .5 ? .36 : .55);
  // A shop is a house whose ground floor is a shopfront: the same kit with the shop tiles.
  const shop = h.kind === 'shop' || h.kind === 'hotel' ? 'Shop' : '';
  if (h.kind === 'barn' || h.kind === 'shed') {
    // Barns in weathered or oxblood timber, sheds in cladding; grey or rust roofs; no chimney.
    const timber = h.kind === 'barn';
    if (k < .4) wall.setHSL(.02, .45, .3 + t * .06); else if (k < .8) wall.setHSL(.07, .3, .28 + t * .08); else wall.setHSL(.1, .08, .64);
    roof.setHSL(t < .5 ? .6 : .04, t < .5 ? .05 : .38, t < .5 ? .24 : .26);
    return { kit: timber ? 'timber' : 'shed', wall, roof, plinth: false, balcony: false, hip: false, chimney: null, eaves: timber ? 1.12 : 1.04, pitch: timber ? .5 : .32, tile: timber ? ROOF_ROW.shingle : ROOF_ROW.slate };
  }
  // The widest houses take a hipped roof; so do half the stone farmhouses.
  const hip = h.w > 15 ? k > .35 : style === 'stone' && k > .5;
  if (style === 'alpine') {
    // Chalets: honey to dark timber over a pale stone plinth, under low deep eaves of weathered shingle or slate.
    wall.setHSL(.07 + t * .03, .42 + k * .2, .3 + k * .2);
    roof.setHSL(t < .5 ? .06 : .6, t < .5 ? .3 : .05, t < .5 ? .23 + t * .06 : .26);
    return { kit: 'timber' + shop, wall, roof, plinth: !shop, balcony: !hip && !shop, hip, chimney, eaves: 1.34, pitch: .4, tile: t < .5 ? ROOF_ROW.shingle : ROOF_ROW.slate };
  }
  if (style === 'stone') {
    // Stone farmhouses in grey to warm buff, under slate or stone-flag roofs.
    wall.setHSL(.09, .08 + k * .12, .5 + t * .18);
    roof.setHSL(.6, .05, .22 + t * .08);
    return { kit: 'stone' + shop, wall, roof, plinth: false, balcony: false, hip, chimney, eaves: 1.12, pitch: .62, tile: ROOF_ROW.slate };
  }
  // Rendered houses in cream, white, ochre or pink, under terracotta, slate or brown.
  if (k < .4) wall.setHSL(.1 + t * .04, .18 + t * .14, .7 + t * .12); else if (k < .65) wall.setHSL(.1, .05, .86); else if (k < .85) wall.setHSL(.09, .4, .58 + t * .08); else wall.setHSL(.03, .35, .76);
  roof.setHSL(t < .6 ? .025 + t * .03 : t < .85 ? .6 : .07, t < .6 ? .4 : t < .85 ? .06 : .25, t < .6 ? .27 + t * .08 : .23);
  return { kit: 'render' + shop, wall, roof, plinth: false, balcony: false, hip, chimney, eaves: 1.1, pitch: .55, tile: t < .6 ? ROOF_ROW.tile : t < .85 ? ROOF_ROW.slate : ROOF_ROW.shingle };
}

/**
 * Builds `houses` ({ x, z, base, top, w, d, rot, kind, look }: `w` across the
 * ridge, `d` along it, `rot` the turn about y) as instanced meshes in a group
 * named `name`: walls by kit, plinths, gable and hipped roofs, balconies and
 * chimneys. Each mesh's userData.part names what it is.
 */
export function buildHouses(name, houses, materials = kitMaterials()) {
  const group = new THREE.Group(); group.name = name;
  const looks = houses.map(h => ({ h, look: houseLook(h) })), dummy = new THREE.Object3D();
  const instanced = (part, list, geometry, material, fit, tint, repeats = null) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length), facade = new Float32Array(list.length * 3);
    list.forEach(({ h, look }, i) => {
      dummy.position.set(h.x, h.base, h.z); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(1, 1, 1); fit(h, look, dummy); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tint(look, h));
      const floors = Math.max(1, Math.round((h.top - h.base - 1.5) / 3)), bay = 3.2, f = repeats ? repeats(h, look) : [Math.max(1, Math.round(h.w / bay)), floors, Math.max(1, Math.round(h.d / bay))];
      facade[i * 3] = f[0]; facade[i * 3 + 1] = f[1]; facade[i * 3 + 2] = f[2];
    });
    if (material.map) geometry.setAttribute('facade', new THREE.InstancedBufferAttribute(facade, 3));
    mesh.computeBoundingSphere(); mesh.name = name; mesh.userData.part = part; group.add(mesh);
  };
  for (const kit of ['timber', 'stone', 'render', 'shed', 'timberShop', 'stoneShop', 'renderShop']) {
    instanced('walls', looks.filter(l => l.look.kit === kit), unitBox(), materials[kit], (h, look, d) => { d.scale.set(h.w, h.top - h.base, h.d); }, look => look.wall);
  }
  // A chalet's stone plinth wraps its ground floor; its roof's eaves reach out over the balcony.
  const stone = new THREE.Color(), timber = new THREE.Color();
  instanced('plinth', looks.filter(l => l.look.plinth), unitBox(), materials.plinth, (h, look, d) => { d.scale.set(h.w + .5, Math.min(2.8, (h.top - h.base) * .32), h.d + .5); }, () => stone.setHSL(.1, .06, .62));
  const roofAt = (h, look, d) => { d.position.y = h.top; d.scale.set(h.w * look.eaves, h.w * look.pitch, h.d * look.eaves * .95); };
  // Roofs carry their covering: pantiles, slates or shingles, repeated per 2.4 m of slope and ridge.
  const covering = (h, look) => roofRepeats(1.2 * h.w * look.eaves, .55 * h.w * look.pitch, 1.2 * h.d * look.eaves * .95, look.tile);
  instanced('roof', looks.filter(l => !l.look.hip), roofShape(false), materials.roof, roofAt, look => look.roof, covering);
  instanced('roof', looks.filter(l => l.look.hip), roofShape(true), materials.roof, roofAt, look => look.roof, covering);
  instanced('balcony', looks.filter(l => l.look.balcony), balcony(), materials.wood, (h, look, d) => { d.position.y = h.base + Math.min(2.8, (h.top - h.base) * .32) + .1; d.translateX(h.w / 2 + .1); d.scale.set(1.5, 1, h.d * .82); }, () => timber.setHSL(.07, .4, .22));
  // A chimney stack through the roof, a little off the ridge toward one end.
  instanced('chimney', looks.filter(l => l.look.chimney), unitBox(), materials.chimney, (h, look, d) => {
    const t = hash(Math.floor(h.z * 2) + 3, Math.floor(h.x * 2) + 9);
    d.position.y = h.top + h.w * look.pitch * .55 * (look.hip ? .8 : 1) - .4; d.translateX(h.w * .16 * (t < .5 ? 1 : -1)); d.translateZ(h.d * (t - .5) * .5); d.scale.set(.9, 2.2, .9);
  }, look => look.chimney);
  return group;
}

/** The kit's materials, one set for every group that shares them. */
export function kitMaterials() {
  return {
    timber: facadeMaterial('timber', { roughness: .85 }, true),
    stone: facadeMaterial('stone', { roughness: .95 }, true),
    render: facadeMaterial('punched', { roughness: .92 }, true),
    shed: facadeMaterial('shed', { roughness: .7, metalness: .1 }),
    timberShop: facadeMaterial('timber', { roughness: .85 }, 'shop'),
    stoneShop: facadeMaterial('stone', { roughness: .95 }, 'shop'),
    renderShop: facadeMaterial('punched', { roughness: .92 }, 'shop'),
    plinth: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }),
    roof: roofMaterial({ roughness: .88 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 }),
    chimney: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }),
  };
}
