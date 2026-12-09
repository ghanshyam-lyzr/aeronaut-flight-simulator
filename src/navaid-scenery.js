// The radio stations of navaids.js on the ground: each VOR a Doppler VOR's
// counterpoise (a broad disc on legs ringed by antennas, over its equipment hut),
// each NDB a wire strung between two banded masts, and at every ILS runway the
// localizer's array of aerials beyond the far end and the glide-slope mast beside
// the touchdown zone. Everything is merged by material: a few draws for all of them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { VORS, NDBS, ILS_APPROACHES } from './navaids.js';

/** A station's sizes in metres. */
export const STATION = Object.freeze({
  vor: { disc: 15, deck: 4.2, ring: 13.5, aerials: 24, legs: 8 },
  ndb: { mast: 28, apart: 70 },
  localizer: { aerials: 14, spacing: 3.6, height: 2.6 },
  glideslope: { mast: 16 },
});

/** The lowest ground within `radius` of (x, z), where a station's footing starts. */
function lowest(x, z, radius) {
  let y = groundHeight(x, z);
  for (let a = 0; a < 8; a++) y = Math.min(y, groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  return y;
}

/** The highest ground within `radius` of (x, z). */
function highest(x, z, radius) {
  let y = groundHeight(x, z);
  for (let a = 0; a < 8; a++) y = Math.max(y, groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  return y;
}

let materials = null;
const kit = () => materials ??= {
  white: new THREE.MeshStandardMaterial({ color: 0xeceae3, roughness: .6, metalness: .1 }),
  grey: new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: .5, metalness: .4 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc23a2c, roughness: .6 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: .8 }),
};

/** The station parts as [{ material, geometry }] in world coordinates, before merging. */
export function stationParts() {
  const m = kit(), parts = [];
  // A geometry at (x, y, z), turned `yaw` (radians clockwise from north) about the vertical.
  const put = (geometry, material, x, y, z, yaw = 0) => parts.push({ material, geometry: geometry.rotateY(-yaw).translate(x, y, z) });
  const hut = (x, y, z, yaw) => { put(new THREE.BoxGeometry(4, 3.2, 3), m.white, x, y + 1.1, z, yaw); put(new THREE.BoxGeometry(4.4, .3, 3.4), m.dark, x, y + 2.8, z, yaw); };

  for (const v of VORS) {
    // The disc clears the highest ground under it by its deck height less a metre; its legs reach down to the lowest.
    const { disc, deck, ring, aerials, legs } = STATION.vor, base = lowest(v.x, v.z, disc) - .5, top = highest(v.x, v.z, disc) + deck - 1;
    put(new THREE.CylinderGeometry(disc, disc, .45, 40), m.grey, v.x, top, v.z);
    for (let i = 0; i < legs; i++) { const a = i / legs * Math.PI * 2; put(new THREE.BoxGeometry(.45, top - base, .45), m.grey, v.x + Math.cos(a) * disc * .8, (top + base) / 2, v.z + Math.sin(a) * disc * .8); }
    for (let i = 0; i < aerials; i++) { const a = i / aerials * Math.PI * 2; put(new THREE.CylinderGeometry(.16, .16, 2.4, 6), m.white, v.x + Math.cos(a) * ring, top + 1.4, v.z + Math.sin(a) * ring); }
    // The carrier antenna in the middle, under its white radome, over the equipment hut.
    put(new THREE.CylinderGeometry(1.1, 1.4, 2.6, 16), m.white, v.x, top + 1.5, v.z);
    put(new THREE.ConeGeometry(1.2, 1.6, 16), m.white, v.x, top + 3.6, v.z);
    const floor = lowest(v.x, v.z, 4) - .5;
    put(new THREE.BoxGeometry(7, top - floor - .3, 5), m.white, v.x, (top - .3 + floor) / 2, v.z);
  }

  for (const n of NDBS) {
    const { mast, apart } = STATION.ndb, yaw = n.ident.charCodeAt(0) * .37, ends = [-1, 1].map(k => [n.x + Math.sin(yaw) * apart / 2 * k, n.z - Math.cos(yaw) * apart / 2 * k]);
    for (const [x, z] of ends) {
      const base = lowest(x, z, 2) - .5;
      for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(.22, .28, mast / 4, 8), i % 2 ? m.white : m.red, x, base + mast / 8 + i * mast / 4, z);
    }
    // The wire between the mast heads, and the hut under its middle.
    const top = Math.max(...ends.map(([x, z]) => lowest(x, z, 2))) + mast - 1.2;
    put(new THREE.BoxGeometry(.08, .08, apart), m.dark, n.x, top, n.z, yaw);
    put(new THREE.BoxGeometry(.05, top - groundHeight(n.x, n.z) - 3, .05), m.dark, n.x, (top + groundHeight(n.x, n.z) + 3) / 2, n.z);
    hut(n.x + 6, lowest(n.x + 6, n.z, 3), n.z, yaw);
  }

  for (const ils of ILS_APPROACHES) {
    // The localizer: a row of aerials across the course, beyond the far end, each a mast with a dipole bar.
    const { aerials, spacing, height } = STATION.localizer, c = Math.cos(ils.course), s = Math.sin(ils.course), lx = ils.localizer.x, lz = ils.localizer.z;
    for (let i = 0; i < aerials; i++) {
      const off = (i - (aerials - 1) / 2) * spacing, x = lx + c * off, z = lz + s * off, y = groundHeight(x, z);
      put(new THREE.CylinderGeometry(.09, .09, height, 5), m.grey, x, y + height / 2, z);
      put(new THREE.BoxGeometry(.12, .12, 1.8), m.white, x, y + height, z, ils.course);
    }
    put(new THREE.BoxGeometry(aerials * spacing, .15, .15), m.grey, lx, groundHeight(lx, lz) + height * .6, lz, ils.course + Math.PI / 2);
    hut(lx + c * (aerials * spacing / 2 + 12), groundHeight(lx + c * (aerials * spacing / 2 + 12), lz + s * (aerials * spacing / 2 + 12)), lz + s * (aerials * spacing / 2 + 12), ils.course);
    // The glide slope: a mast with its three aerials facing the approach.
    const gx = ils.glideslope.x, gz = ils.glideslope.z, gy = groundHeight(gx, gz), { mast } = STATION.glideslope;
    put(new THREE.CylinderGeometry(.25, .3, mast, 8), m.white, gx, gy + mast / 2, gz);
    put(new THREE.CylinderGeometry(.27, .27, 1.6, 8), m.red, gx, gy + mast - .8, gz);
    for (const h of [5, 9.5, 14]) put(new THREE.BoxGeometry(1.4, .9, .3), m.grey, gx - s * .4, gy + h, gz + c * .4, ils.course);
    hut(gx - c * 8, gy, gz - s * 8, ils.course);
  }
  return parts;
}

/** Adds every station to `scene` as a few merged meshes; returns the group. */
export function buildNavaids(scene) {
  const byMaterial = new Map();
  for (const { material, geometry } of stationParts()) {
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    byMaterial.get(material).push(flat);
  }
  const group = new THREE.Group(); group.name = 'navaids';
  for (const [material, list] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    list.forEach(g => g.dispose());
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}
