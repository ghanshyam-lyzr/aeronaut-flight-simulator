// The built landmarks of landmarks.js as scenery: lighthouses with flashing lamps,
// the Château de Brisa and a church with its spire in every village. Static parts
// are merged by material, and churches are instanced, so the lot costs a dozen
// draws; only the lamps change, one uniform colour per lighthouse each frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { STRUCTURES, CHURCHES, lampLevel } from './landmarks.js';

// Foundations run this far below the lowest ground under a part, so nothing
// floats on a slope.
const FOOTING = 8;

function materials() {
  return {
    white: new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: .8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb23a2c, roughness: .7 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2f3436, roughness: .5, metalness: .4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fb4bb, roughness: .15, metalness: .3, transparent: true, opacity: .4, depthWrite: false }),
    stone: new THREE.MeshStandardMaterial({ color: 0xa49d8c, roughness: .95 }),
    slate: new THREE.MeshStandardMaterial({ color: 0x3f4a50, roughness: .75 }),
    tile: new THREE.MeshStandardMaterial({ color: 0x8a4a35, roughness: .85 }),
  };
}

/** Lowest ground under a disc of `radius` at (x, z). */
function lowest(x, z, radius) {
  let y = groundHeight(x, z);
  for (let a = 0; a < 8; a++) y = Math.min(y, groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  return y;
}

/**
 * Collects parts in world coordinates and merges them by material: `add` places a
 * geometry at (x, y, z) turned `yaw` about a structure's own origin.
 */
function batch() {
  const parts = new Map();
  return {
    add(geometry, material, origin, yaw, x, y, z, rotation) {
      const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(rotation ?? new THREE.Euler()), new THREE.Vector3(1, 1, 1));
      const world = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z).multiply(new THREE.Matrix4().makeRotationY(-yaw)).multiply(local);
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geometry.applyMatrix4(world));
    },
    meshes() {
      return [...parts].map(([material, geometries]) => {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        geometries.forEach(g => g.dispose());
        return mesh;
      });
    },
  };
}

// A tapered tower in red and white bands, a gallery, a glazed lantern under a red
// cap, and the keeper's cottage behind it on the landward side.
function lighthouse(parts, m, s) {
  const base = lowest(s.x, s.z, 6), origin = { x: s.x, y: base, z: s.z }, top = s.height - 8, bands = 4;
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  add(new THREE.CylinderGeometry(5.2, 5.6, FOOTING + 2, 12), m.stone, 0, (2 - FOOTING) / 2, 0);
  for (let i = 0; i < bands; i++) {
    const h = top / bands, r0 = 3.6 - i * h / top * 1.2, r1 = 3.6 - (i + 1) * h / top * 1.2;
    add(new THREE.CylinderGeometry(r1, r0, h, 14), i % 2 ? m.red : m.white, 0, 2 + h * (i + .5), 0);
  }
  const deck = 2 + top;
  add(new THREE.CylinderGeometry(3.4, 2.6, .8, 14), m.iron, 0, deck + .4, 0);
  add(new THREE.CylinderGeometry(3.3, 3.3, 1.1, 14, 1, true), m.iron, 0, deck + 1.3, 0);
  add(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 10), m.glass, 0, deck + 2.4, 0);
  add(new THREE.ConeGeometry(2.4, 2.4, 10), m.red, 0, deck + 5.2, 0);
  add(new THREE.SphereGeometry(.45, 6, 4), m.iron, 0, deck + 6.6, 0);
  // The cottage stands behind (+z is behind a structure facing its heading).
  const cottage = lowest(s.x - 12 * Math.sin(s.heading), s.z + 12 * Math.cos(s.heading), 7) - base;
  add(new THREE.BoxGeometry(8, 4.5 + FOOTING, 11), m.white, 0, cottage + (4.5 - FOOTING) / 2, 12);
  add(new THREE.CylinderGeometry(1, 1, 11.4, 3).rotateX(-Math.PI / 2).scale(9 / Math.sqrt(3), 2.2, 1).translate(0, 1.1, 0), m.tile, 0, cottage + 4.5, 12);
  return { x: s.x, y: base + deck + 2.4, z: s.z };
}

// The Château de Brisa: a curtain wall with battlements round a courtyard, round
// towers at its corners under conical slate roofs, and a square keep.
function castle(parts, m, s) {
  const half = 32, base = lowest(s.x, s.z, half * 1.45), origin = { x: s.x, y: base, z: s.z };
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  const wall = 13, thick = 3;
  for (const [x, z, w, d] of [[0, -half, half * 2, thick], [0, half, half * 2, thick], [-half, 0, thick, half * 2], [half, 0, thick, half * 2]]) {
    add(new THREE.BoxGeometry(w, wall + FOOTING, d), m.stone, x, (wall - FOOTING) / 2, z);
    const along = w > d, n = Math.floor((along ? w : d) / 4);
    for (let i = 0; i < n; i += 2) {
      const t = -half + 4 * i + 2;
      add(new THREE.BoxGeometry(along ? 2 : thick, 1.8, along ? thick : 2), m.stone, along ? t : x, wall + .9, along ? z : t);
    }
  }
  for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]]) {
    add(new THREE.CylinderGeometry(5.5, 6, 20 + FOOTING, 14), m.stone, x, (20 - FOOTING) / 2, z);
    add(new THREE.ConeGeometry(6.6, 9, 14), m.slate, x, 24.5, z);
  }
  // A gatehouse in the front wall and the keep toward the back of the courtyard.
  add(new THREE.BoxGeometry(14, 17 + FOOTING, 8), m.stone, 0, (17 - FOOTING) / 2, -half);
  add(new THREE.BoxGeometry(6, 7, 8.4), m.iron, 0, 3.5, -half);
  add(new THREE.BoxGeometry(18, 26 + FOOTING, 18), m.stone, 4, (26 - FOOTING) / 2, 10);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(3, 2, 3), m.stone, 4 + x * 7.5, 27, 10 + z * 7.5);
  add(new THREE.CylinderGeometry(3, 3.2, 34, 12), m.stone, 13, 17, 19);
  add(new THREE.ConeGeometry(3.8, 7, 12), m.slate, 13, 37.5, 19);
  // A hall along the west wall of the courtyard.
  add(new THREE.BoxGeometry(12, 10, 34), m.stone, -half + 9, 5, 4);
  add(new THREE.CylinderGeometry(1, 1, 34.4, 3).rotateX(-Math.PI / 2).scale(13 / Math.sqrt(3), 4, 1).translate(0, 2, 0), m.slate, -half + 9, 10, 4);
}

// Churches as five instanced parts: nave, its roof, tower, belfry and spire, in
// each church's own frame (the tower at its west end, -z).
function churches(m) {
  const count = CHURCHES.length;
  const nave = new THREE.BoxGeometry(16, 1, 34).translate(0, .5, 0);
  const roof = new THREE.CylinderGeometry(1, 1, 34.8, 3).rotateX(-Math.PI / 2).scale(18 / Math.sqrt(3), 8 / 1.5, 1).translate(0, 4, 0);
  const tower = new THREE.BoxGeometry(8.6, 1, 8.6).translate(0, .5, 0);
  const belfry = new THREE.BoxGeometry(7.6, 3.6, 7.6).translate(0, 1.8, 0);
  const spire = new THREE.ConeGeometry(5.8, 15, 4).rotateY(Math.PI / 4).translate(0, 7.5, 0);
  const walls = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 });
  const meshes = [[nave, walls], [roof, m.slate], [tower, walls], [belfry, m.slate], [spire, m.slate]].map(([g, mat]) => new THREE.InstancedMesh(g, mat, count));
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  CHURCHES.forEach((c, i) => {
    const base = lowest(c.x, c.z, 20) - FOOTING, eaves = c.y + 13, belfryAt = c.y + 28;
    const place = (mesh, x, y, z, height = 1) => {
      dummy.position.set(c.x, y, c.z); dummy.rotation.set(0, -c.heading, 0); dummy.translateX(x); dummy.translateZ(z);
      dummy.scale.set(1, height, 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    };
    place(meshes[0], 0, base, 5, eaves - base);
    place(meshes[1], 0, eaves, 5);
    place(meshes[2], 0, base, -16, belfryAt - base);
    place(meshes[3], 0, belfryAt, -16);
    place(meshes[4], 0, belfryAt + 3.6, -16);
    // Limewash in the valleys, grey stone beyond the Divide.
    color.setHSL(.11, c.outer ? .06 : .16, c.outer ? .66 : .84);
    meshes[0].setColorAt(i, color); meshes[2].setColorAt(i, color);
  });
  return meshes;
}

// A round glow fading from a white centre, made in memory so it needs no asset.
function glowTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const r = Math.hypot(i + .5 - size / 2, j + .5 - size / 2) / (size / 2), k = (j * size + i) * 4;
    data[k] = data[k + 1] = data[k + 2] = 255; data[k + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2.2);
  }
  const texture = new THREE.DataTexture(data, size, size); texture.needsUpdate = true;
  return texture;
}

/**
 * Adds every landmark to `scene`. Returns `update(time)`, which flashes the
 * lighthouse lamps, and `lamps`, their world positions.
 */
export function buildLandmarks(scene) {
  const m = materials(), parts = batch(), lamps = [];
  for (const s of STRUCTURES) {
    if (s.type === 'lighthouse') lamps.push(lighthouse(parts, m, s));
    else if (s.type === 'castle') castle(parts, m, s);
  }
  const group = new THREE.Group(); group.name = 'landmarks';
  group.add(...parts.meshes(), ...churches(m));
  // Each lamp: a bright core and a soft glow that swells with every flash.
  const lampGeometry = new THREE.SphereGeometry(1, 10, 8), glow = glowTexture();
  const lights = lamps.map(p => {
    const core = new THREE.Mesh(lampGeometry, new THREE.MeshBasicMaterial({ color: 0xfff4d6 }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe7a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    core.position.set(p.x, p.y, p.z); halo.position.copy(core.position); core.scale.setScalar(1.1);
    group.add(core, halo);
    return { core, halo };
  });
  scene.add(group);
  const dim = new THREE.Color(0x8a7f62), bright = new THREE.Color(0xfffbef);
  function update(time) {
    lights.forEach(({ core, halo }, i) => {
      const level = lampLevel(time, i * 1.37);
      core.material.color.copy(dim).lerp(bright, level);
      halo.material.opacity = level * .9; halo.scale.setScalar(4 + level * 22); halo.visible = level > 0;
    });
  }
  update(0);
  return { group, lamps, update };
}
