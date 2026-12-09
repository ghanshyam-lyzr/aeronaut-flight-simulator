// Calmeterre (city.js) as scenery. Every building is an instanced box whose
// facade texture repeats once per window: a per-instance `facade` attribute
// scales the box's unit uvs by the bays along each wall and the floors up it,
// so a 120 m tower and a three-storey terrace share one draw and one 64-pixel
// tile. Gable roofs, flat roof slabs, plant rooms, chimneys and tanks are
// instanced too; the streets are one ribbon mesh; the cathedral, the station
// and the stadium are merged by material. The whole city is about twenty draws.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, hash } from './terrain.js';
import { CITY, cityPlan } from './city.js';

const TILE = 64;

// One window per tile: a punched window in a rendered wall (tinted per
// building), a curtain-wall bay with its spandrel and mullions, or corrugated
// cladding with a clerestory band. The wall is white, so the instance colour is
// the render; the glass stays dark whatever the tint.
function facadeTexture(kind) {
  const data = new Uint8Array(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    let r = 255, g = 255, b = 255;
    if (kind === 'punched') {
      if (x >= 16 && x < 48 && y >= 18 && y < 50) {
        const sky = y >= 43; r = sky ? 128 : 56; g = sky ? 146 : 64; b = sky ? 166 : 78;
        if (x === 31 || x === 32) { r += 70; g += 70; b += 70; }
      } else if (x >= 14 && x < 50 && y >= 16 && y < 52) r = g = b = 206;
      else if (y >= 12 && y < 16 && x >= 12 && x < 52) r = g = b = 188;
    } else if (kind === 'glass') {
      const mullion = x < 2 || x >= 62 || x === 31 || x === 32, transom = y >= 18 && y < 20;
      if (mullion || transom) { r = 222; g = 226; b = 230; }
      else if (y < 18) { r = 150; g = 156; b = 164; }
      else { const t = (y - 20) / 44; r = 112 + t * 50; g = 140 + t * 50; b = 170 + t * 45; }
    } else {
      const light = (x >> 2) & 1; r = g = b = light ? 236 : 212;
      if (y < 6) r = g = b = 118; else if (y >= 44 && y < 54) { r = 96; g = 106; b = 118; }
    }
    const k = (y * TILE + x) * 4; data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, TILE, TILE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** A standard material whose map repeats per window: `facade` = (bays along x, floors, bays along z) for each instance. */
function facadeMaterial(kind, options = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, map: facadeTexture(kind), ...options });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 facade;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        {
          vec3 an = abs(normal);
          vMapUv = an.y > .5 ? vec2(.03) : uv * vec2(an.x > .5 ? facade.z : facade.x, facade.y);
        }`);
  };
  material.customProgramCacheKey = () => `facade-${kind}`;
  return material;
}

/** A unit gable roof, its ridge along z, overhanging a unit box by a tenth each side (the villages' shape). */
function gableGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -.6, 0, -.6, .6, 0, -.6, 0, .55, -.6,
    -.6, 0, .6, 0, .55, .6, .6, 0, .6,
    -.6, 0, -.6, 0, .55, -.6, 0, .55, .6, -.6, 0, -.6, 0, .55, .6, -.6, 0, .6,
    .6, 0, -.6, .6, 0, .6, 0, .55, .6, .6, 0, -.6, 0, .55, .6, 0, .55, -.6,
  ]), 3));
  geometry.computeVertexNormals();
  return geometry;
}
/** A gable roof exactly `width` across, rising `rise`, `length` along z. */
const gable = (width, rise, length) => gableGeometry().scale(width / 1.2, rise / .55, length / 1.2);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);

/** Lowest ground under a disc of `radius` at (x, z). */
function lowest(x, z, radius) {
  let y = groundHeight(x, z);
  for (let a = 0; a < 8; a++) y = Math.min(y, groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  return y;
}

// Wall and roof colours for a building's kind and its own draw.
function wallColour(b, c) {
  const t = hash(Math.floor(b.x * 3), Math.floor(b.z * 3)), k = b.look;
  switch (b.kind) {
    case 'tower': k < .35 ? c.setRGB(.92, .96, 1) : k < .6 ? c.setRGB(.78, .92, .9) : k < .8 ? c.setRGB(.95, .9, .8) : c.setRGB(.7, .74, .84); break;
    case 'office': k < .5 ? c.setHSL(.1 + t * .05, .05 + k * .1, .62 + t * .2) : k < .8 ? c.setHSL(.58, .08, .6 + t * .15) : c.setHSL(.07, .25, .45 + t * .1); break;
    case 'flat': k < .3 ? c.setHSL(.09, .35, .6 + t * .1) : k < .5 ? c.setHSL(.1, .2, .78) : k < .7 ? c.setHSL(.03, .3, .5 + t * .1) : k < .85 ? c.setHSL(.55, .05, .7) : c.setHSL(.12, .3, .7); break;
    case 'terrace': k < .4 ? c.setHSL(.1 + t * .04, .18 + t * .14, .7 + t * .12) : k < .65 ? c.setHSL(.1, .05, .86) : k < .85 ? c.setHSL(.09, .4, .58 + t * .08) : c.setHSL(.25, .08, .7); break;
    case 'house': k < .5 ? c.setHSL(.1 + t * .04, .1 + t * .1, .8 + t * .1) : k < .75 ? c.setHSL(.09, .3, .68) : c.setHSL(.6, .06, .72); break;
    case 'old': k < .3 ? c.setHSL(.09, .5, .6 + t * .1) : k < .5 ? c.setHSL(.02, .35, .7) : k < .7 ? c.setHSL(.13, .45, .72) : k < .85 ? c.setHSL(.1, .15, .82) : c.setHSL(.07, .3, .55); break;
    case 'shed': k < .4 ? c.setRGB(.9, .9, .88) : k < .7 ? c.setRGB(.6, .68, .78) : k < .85 ? c.setRGB(.55, .66, .55) : c.setRGB(.75, .72, .68); break;
    case 'chimney': c.setRGB(.5, .33, .28); break;
    default: c.setRGB(.9, .9, .88);
  }
  return c;
}
function roofColour(b, c) {
  const t = hash(Math.floor(b.z * 3), Math.floor(b.x * 3));
  if (b.roof === 'flat') return b.kind === 'tower' ? c.setRGB(.2, .21, .23) : b.kind === 'shed' ? c.setRGB(.66, .67, .66) : c.setHSL(.08, .08, .3 + t * .1);
  if (b.kind === 'old') return c.setHSL(.03 + t * .03, .5, .32 + t * .1);
  return c.setHSL(t < .6 ? .025 + t * .03 : t < .85 ? .6 : .07, t < .6 ? .4 : t < .85 ? .06 : .25, t < .6 ? .27 + t * .08 : .23);
}

/** Collects parts in world coordinates and merges them by material. */
function batch() {
  const parts = new Map();
  return {
    add(geometry, material, x, y, z, ry = 0) {
      // Parts come indexed and unindexed, with and without uvs: merged plain, as none is textured.
      const part = geometry.index ? geometry.toNonIndexed() : geometry;
      if (part !== geometry) geometry.dispose();
      part.deleteAttribute('uv');
      part.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)));
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(part);
    },
    meshes(name) {
      return [...parts].map(([material, geometries]) => {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material); mesh.name = name;
        geometries.forEach(g => g.dispose());
        return mesh;
      });
    },
  };
}

// A Gothic cathedral: nave and aisles under a slate roof, a transept, an apse,
// two west towers with spires and a flèche over the crossing, its west front on
// the square. The nave runs east-west.
function cathedral(parts, m) {
  const c = CITY.cathedral, g = groundHeight(c.x, c.z), base = lowest(c.x, c.z, 45) - 2, y0 = g - base;
  const at = (geometry, material, lx, ly, lz, ry = 0) => parts.add(geometry, material, c.x + lx, base + ly, c.z + lz, ry);
  at(box(80, y0 + 22, 26), m.stone, 0, 0, 0);
  at(box(80, y0 + 13, 42), m.stone, 0, 0, 0);
  at(gable(27.5, 14, 82), m.slate, 0, y0 + 22, 0, Math.PI / 2);
  for (const s of [-1, 1]) at(gable(9, 3.5, 80), m.slate, 0, y0 + 13, s * 17, Math.PI / 2);
  at(box(22, y0 + 22, 60), m.stone, 10, 0, 0);
  at(gable(23.5, 13, 61), m.slate, 10, y0 + 22, 0);
  at(new THREE.ConeGeometry(3.2, 22, 8).translate(0, 11, 0), m.lead, 10, y0 + 34, 0);
  at(new THREE.CylinderGeometry(13, 13, y0 + 20, 12).translate(0, (y0 + 20) / 2, 0), m.stone, 40, 0, 0);
  at(new THREE.ConeGeometry(14, 9, 12).translate(0, 4.5, 0), m.slate, 40, y0 + 20, 0);
  for (const s of [-1, 1]) {
    at(box(13, y0 + 54, 13), m.stone, -34, 0, s * 14);
    at(new THREE.ConeGeometry(9.2, 18, 4).rotateY(Math.PI / 4).translate(0, 9, 0), m.slate, -34, y0 + 54, s * 14);
  }
  for (let x = -30; x <= 30; x += 10) for (const s of [-1, 1]) at(box(2.4, y0 + 15, 3), m.stone, x, 0, s * 22);
  at(new THREE.CylinderGeometry(5.5, 5.5, .6, 24).rotateZ(Math.PI / 2), m.glass, -40.2, y0 + 29, 0);
  at(new THREE.BoxGeometry(.6, 8, 5), m.glass, -40.2, y0 + 4, 0);
}

// A ring between two ellipses `offIn` and `offOut` beyond the pitch's radii, from height `yIn` to `yOut`.
function ring(rx, rz, offIn, offOut, yIn, yOut, segments = 56) {
  const positions = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    positions.push(c * (rx + offIn), yIn, s * (rz + offIn), c * (rx + offOut), yOut, s * (rz + offOut));
    if (i < segments) { const b = i * 2; indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

// An oval stadium: a bowl of blue seats round the pitch, an outer wall, a
// cantilevered roof ring on columns and four floodlight masts.
function stadium(parts, m) {
  const s = CITY.stadium, g = groundHeight(s.x, s.z), base = lowest(s.x, s.z, s.rx + 50) - 2, y0 = g - base;
  parts.add(new THREE.CircleGeometry(1, 48).scale(s.rx - 6, s.rz - 6, 1).rotateX(-Math.PI / 2), m.grass, s.x, base + y0 + .4, s.z, s.heading);
  parts.add(ring(s.rx, s.rz, 0, 0, y0, y0 + 3), m.concrete, s.x, base, s.z, s.heading);
  parts.add(ring(s.rx, s.rz, 0, 40, y0 + 3, y0 + 24), m.seats, s.x, base, s.z, s.heading);
  parts.add(ring(s.rx, s.rz, 40, 40, 0, y0 + 24), m.concrete, s.x, base, s.z, s.heading);
  parts.add(ring(s.rx, s.rz, 3, 46, y0 + 28, y0 + 31), m.roof, s.x, base, s.z, s.heading);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, geometry = new THREE.CylinderGeometry(.8, .8, 8, 6).translate(Math.cos(a) * (s.rx + 44), y0 + 27, Math.sin(a) * (s.rz + 44));
    parts.add(geometry, m.iron, s.x, base, s.z, s.heading);
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * (s.rx + 58), z = Math.sin(a) * (s.rz + 58);
    parts.add(new THREE.CylinderGeometry(.9, 1.3, y0 + 46, 8).translate(x, (y0 + 46) / 2, z), m.iron, s.x, base, s.z, s.heading);
    parts.add(new THREE.BoxGeometry(8, 3, 1.6).translate(x, y0 + 46, z), m.lamp, s.x, base, s.z, s.heading);
  }
}

// The station: a hall along the first 110 m of track under a glazed barrel
// roof, a clock tower on the square and the square itself.
function station(parts, m, hall) {
  const s = CITY.station, [length, width, wall, rise] = s.hall, g = groundHeight(hall.x, hall.z), base = lowest(hall.x, hall.z, 60) - 2, y0 = g - base;
  parts.add(box(length, y0 + wall, width), m.stone, hall.x, base, hall.z, hall.rot);
  parts.add(new THREE.CylinderGeometry(rise, rise, length, 20, 1, true, 0, Math.PI).scale(1, 1, width / 2 / rise).rotateZ(Math.PI / 2), m.glass, hall.x, base + y0 + wall, hall.z, hall.rot);
  for (const e of [-1, 1]) parts.add(new THREE.CircleGeometry(rise, 20, 0, Math.PI).scale(1, 1, 1).rotateY(Math.PI / 2).scale(1, 1, width / 2 / rise), m.stone, hall.x + Math.cos(hall.rot) * e * length / 2, base + y0 + wall, hall.z - Math.sin(hall.rot) * e * length / 2, hall.rot);
  const [dx, dz] = s.dir, px = -dz, pz = dx, tower = { x: hall.x + px * (width / 2 + 6) + dx * 40, z: hall.z + pz * (width / 2 + 6) + dz * 40 };
  parts.add(box(9, y0 + 28, 9), m.stone, tower.x, base, tower.z, hall.rot);
  parts.add(new THREE.ConeGeometry(6.6, 7, 4).rotateY(Math.PI / 4).translate(0, 3.5, 0), m.slate, tower.x, base + y0 + 28, tower.z, hall.rot);
}

/** Instanced boxes for `list`, each coloured and given its facade repeats. */
function bodies(list, material, name) {
  const geometry = box(1, 1, 1), n = Math.max(1, list.length), mesh = new THREE.InstancedMesh(geometry, material, n);
  const facade = new Float32Array(n * 3), dummy = new THREE.Object3D(), colour = new THREE.Color();
  list.forEach((b, i) => {
    dummy.position.set(b.x, b.base, b.z); dummy.rotation.set(0, b.angle, 0); dummy.scale.set(b.w, b.top - b.base, b.d); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, wallColour(b, colour));
    facade[i * 3] = Math.max(1, Math.round(b.w / b.bay)); facade[i * 3 + 1] = Math.max(1, b.floors); facade[i * 3 + 2] = Math.max(1, Math.round(b.d / b.bay));
  });
  geometry.setAttribute('facade', new THREE.InstancedBufferAttribute(facade, 3));
  mesh.count = list.length; mesh.computeBoundingSphere(); mesh.name = name;
  return mesh;
}

/** Instanced `geometry` placed by `fit(building, dummy)` and coloured by `tint`. */
function tops(list, geometry, material, name, fit, tint) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length)), dummy = new THREE.Object3D(), colour = new THREE.Color();
  list.forEach((b, i) => {
    dummy.position.set(b.x, b.top, b.z); dummy.rotation.set(0, b.angle, 0); fit(b, dummy); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tint(b, colour));
  });
  mesh.count = list.length; mesh.computeBoundingSphere(); mesh.name = name;
  return mesh;
}

/** Paved ribbons along `streets`, `extra` metres wider than each street, `lift` metres over the ground. */
function ribbons(streets, lift, extra = 0) {
  const positions = [], indices = [];
  for (const { points, width } of streets) {
    const half = width / 2 + extra;
    points.forEach(([x, z], k) => {
      const [nx, nz] = points[Math.min(k + 1, points.length - 1)], [px, pz] = points[Math.max(k - 1, 0)], l = Math.hypot(nx - px, nz - pz) || 1;
      const ox = (nz - pz) / l * half, oz = -(nx - px) / l * half, base = positions.length / 3, y = Math.max(groundHeight(x, z) + lift, 13.6);
      for (const sign of [-1, 1]) positions.push(x + ox * sign, y, z + oz * sign);
      if (k < points.length - 1) indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

/**
 * Adds Calmeterre to `scene`. `blocked(x, z)` names ground no building may take;
 * `plant(trees)` turns the park's and boulevards' trees into a forest stand
 * (world.js), when given. Returns the group and the plan it was built from.
 */
export function buildCity(scene, { blocked = () => false, plant = null } = {}) {
  const plan = cityPlan(blocked), group = new THREE.Group();
  group.name = 'city';
  const by = test => plan.buildings.filter(test);
  const walls = {
    punched: facadeMaterial('punched'),
    glass: facadeMaterial('glass', { roughness: .35, metalness: .25 }),
    shed: facadeMaterial('shed', { roughness: .7, metalness: .1 }),
  };
  // Half the towers are curtain-walled glass; the rest rendered stone with punched windows, like the blocks.
  group.add(bodies(by(b => ['office', 'flat', 'terrace', 'house', 'old'].includes(b.kind) || (b.kind === 'tower' && b.look >= .55)), walls.punched, 'city walls'));
  group.add(bodies(by(b => b.kind === 'tower' && b.look < .55), walls.glass, 'city towers'));
  group.add(bodies(by(b => b.kind === 'shed'), walls.shed, 'city sheds'));
  const plain = (options = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, ...options });
  // Gable roofs ride the walls; flat roofs get a slab proud of the walls, towers a plant room on top.
  group.add(tops(by(b => b.roof === 'gable'), gableGeometry(), plain({ side: THREE.DoubleSide }), 'city roofs', (b, d) => d.scale.set(b.w, b.w * .5, b.d), roofColour));
  group.add(tops(by(b => b.roof === 'flat'), box(1, 1, 1), plain(), 'city slabs', (b, d) => { d.position.y = b.top - .3; d.scale.set(b.w + .8, 1, b.d + .8); }, roofColour));
  group.add(tops(by(b => b.kind === 'tower'), box(1, 1, 1), plain(), 'city plant rooms', (b, d) => { d.position.y = b.top + .7; d.scale.set(b.w * .36, 4, b.d * .3); }, (b, c) => c.setRGB(.3, .31, .33)));
  group.add(tops(by(b => b.kind === 'chimney' || b.kind === 'tank'), new THREE.CylinderGeometry(.5, .5, 1, 14).translate(0, .5, 0), plain(), 'city stacks',
    (b, d) => { d.position.y = b.base; d.scale.set(b.w, b.top - b.base, b.d); }, wallColour));
  // Streets: asphalt over a lighter pavement either side; the old town's lanes in worn setts.
  const grid = plan.streets.filter(s => s.kind !== 'lane'), lanes = plan.streets.filter(s => s.kind === 'lane');
  const asphalt = new THREE.Mesh(ribbons(grid, .95), new THREE.MeshStandardMaterial({ color: 0x5f6166, roughness: 1, side: THREE.DoubleSide }));
  const pavement = new THREE.Mesh(ribbons(grid, .8, 3.2), new THREE.MeshStandardMaterial({ color: 0xa9a59b, roughness: 1, side: THREE.DoubleSide }));
  const setts = new THREE.Mesh(ribbons(lanes, .9), new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 1, side: THREE.DoubleSide }));
  asphalt.name = 'city streets'; pavement.name = 'city pavements'; setts.name = 'city lanes';
  group.add(asphalt, pavement, setts);
  // Squares: paved slabs on the ground.
  const squares = new THREE.InstancedMesh(box(1, 1, 1), plain({ color: 0xb3aea2 }), plan.plazas.length), dummy = new THREE.Object3D();
  plan.plazas.forEach((p, i) => {
    dummy.position.set(p.x, lowest(p.x, p.z, Math.max(p.w, p.d) / 2) - .4, p.z); dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.w, groundHeight(p.x, p.z) + .7 - dummy.position.y, p.d); dummy.updateMatrix(); squares.setMatrixAt(i, dummy.matrix);
  });
  squares.name = 'city squares'; group.add(squares);
  // The landmarks, merged by material.
  const m = {
    stone: new THREE.MeshStandardMaterial({ color: 0xd6cdb9, roughness: .95 }),
    slate: new THREE.MeshStandardMaterial({ color: 0x44505a, roughness: .75 }),
    lead: new THREE.MeshStandardMaterial({ color: 0x6b7177, roughness: .5, metalness: .3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x7f99a9, roughness: .3, metalness: .3, side: THREE.DoubleSide }),
    concrete: new THREE.MeshStandardMaterial({ color: 0xb9b7b0, roughness: .95, side: THREE.DoubleSide }),
    seats: new THREE.MeshStandardMaterial({ color: 0x2f58a3, roughness: .9, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ color: 0xe6e8e9, roughness: .5, side: THREE.DoubleSide }),
    grass: new THREE.MeshStandardMaterial({ color: 0x4f8f3a, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: .5, metalness: .4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: .4, emissive: 0x9aa0a8 }),
  };
  const parts = batch();
  cathedral(parts, m); stadium(parts, m); station(parts, m, plan.hall);
  group.add(...parts.meshes('city landmarks'));
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'city trees'; group.add(stand); }
  scene.add(group);
  return { group, plan };
}
