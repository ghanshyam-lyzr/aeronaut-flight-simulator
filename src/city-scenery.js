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
import { cityFurniture } from './city-furniture.js';
import { roofShape, roofMaterial, roofRepeats, ROOF_ROW } from './roof-kit.js';
import { instanced, lampGeometry, benchShape, shelterShape, fountain } from './village-scenery.js';
import { LIT, lampGlow, WINDOW_GLOW } from './lighting.js';

const TILE = 64;

// One window per tile: a punched window in a rendered wall (tinted per
// building), a curtain-wall bay with its spandrel and mullions, or corrugated
// cladding with a clerestory band. The wall is white, so the instance colour is
// the render; the glass stays dark whatever the tint.
function facadeTexture(kind, ground = false) {
  // With `ground`, the tile is two high: a ground floor with a door (or, for 'shop', a shop window under
  // an awning) below the upper floors' tile, which carries shutters either side of its window (the
  // fragment shader picks the row).
  const rows = ground ? 2 : 1, data = new Uint8Array(TILE * TILE * rows * 4);
  for (let y = 0; y < TILE * rows; y++) for (let x = 0; x < TILE; x++) {
    const floor = ground && y < TILE ? 'ground' : 'upper', yy = y % TILE, xx = floor === 'ground' ? (x >= 28 ? x - 12 : -100) : x;
    let r = 255, g = 255, b = 255, a = 255;
    const door = ground !== 'shop' && floor === 'ground' && x >= 6 && x < 22 && yy >= 2 && yy < 38, shop = ground === 'shop' && floor === 'ground';
    const shutters = floor === 'upper' && (kind === 'punched' || kind === 'timber') && ((x >= 9 && x < 15) || (x >= 49 && x < 55));
    if (kind === 'punched') {
      if (xx >= 16 && xx < 48 && yy >= 18 && yy < 50) {
        const sky = yy >= 43; r = sky ? 128 : 56; g = sky ? 146 : 64; b = sky ? 166 : 78; a = 0;
        if (xx === 31 || xx === 32) { r += 70; g += 70; b += 70; a = 255; }
      } else if (xx >= 14 && xx < 50 && yy >= 16 && yy < 52) r = g = b = 206;
      else if (yy >= 12 && yy < 16 && xx >= 12 && xx < 52) r = g = b = 188;
      if (shutters && yy >= 18 && yy < 50) { r = 70; g = 96; b = 66; }
    } else if (kind === 'glass') {
      const mullion = x < 2 || x >= 62 || x === 31 || x === 32, transom = yy >= 18 && yy < 20;
      if (mullion || transom) { r = 222; g = 226; b = 230; }
      else if (yy < 18) { r = 150; g = 156; b = 164; }
      else { const t = (yy - 20) / 44; r = 112 + t * 50; g = 140 + t * 50; b = 170 + t * 45; a = 0; }
    } else if (kind === 'timber') {
      // Horizontal planks (the tint is the wood), a small window with a white frame and a dark pane.
      const plank = (yy >> 3) & 1, edge = (yy & 7) === 0; r = g = b = edge ? 150 : plank ? 255 : 228;
      if (xx >= 20 && xx < 44 && yy >= 22 && yy < 46) { if (xx < 23 || xx >= 41 || yy < 25 || yy >= 43 || xx === 31 || xx === 32) { r = g = b = 250; } else { r = 48; g = 52; b = 60; a = 0; } }
      if (shutters && yy >= 22 && yy < 46) { r = g = b = 92; }
    } else if (kind === 'stone') {
      // Coursed stone blocks with dark mortar, a window with a stone surround.
      const course = yy >> 3, shift = (course & 1) * 8, mortar = ((x + shift) & 15) === 0 || (yy & 7) === 0;
      const block = 232 + (((x + shift) >> 4) * 37 + course * 53) % 23; r = g = b = mortar ? 150 : block;
      if (xx >= 18 && xx < 46 && yy >= 20 && yy < 48) { if (xx < 21 || xx >= 43 || yy < 23 || yy >= 45 || xx === 31 || xx === 32) { r = g = b = 245; } else { r = 52; g = 58; b = 68; a = 0; } }
    } else {
      const light = (x >> 2) & 1; r = g = b = light ? 236 : 212;
      if (yy < 6) r = g = b = 118; else if (yy >= 44 && yy < 54) { r = 96; g = 106; b = 118; }
    }
    // A shopfront: plate glass with a door in the middle under a striped awning and a fascia.
    if (shop) {
      a = 255;
      if (yy >= 40 && yy < 50) { const stripe = ((x + 2) >> 2) & 1, warm = kind === 'timber'; r = stripe ? 238 : warm ? 150 : 180; g = stripe ? 232 : warm ? 55 : 45; b = stripe ? 220 : warm ? 40 : 40; }
      else if (yy >= 50 && yy < 54) { r = g = b = 90; }
      else if (x >= 4 && x < 60 && yy >= 4 && yy < 40) {
        if (x >= 27 && x < 37) { r = 70; g = 52; b = 40; if (yy > 20 && yy < 36 && x > 28 && x < 36) { r = 40; g = 46; b = 56; } }
        else if (x < 6 || x >= 58 || x === 20 || x === 44 || yy < 6 || yy >= 38) { r = g = b = 60; }
        else { const sky = yy >= 30; r = sky ? 120 : 44; g = sky ? 140 : 52; b = sky ? 160 : 64; a = 0; }
      }
    }
    // A plank door in a pale frame, with a step below it.
    if (door) { a = 255; if (x < 8 || x >= 20 || yy >= 36) { r = g = b = 205; } else if (yy < 4) { r = g = b = 120; } else { const grain = (x & 3) === 0; r = grain ? 96 : 76; g = grain ? 66 : 50; b = grain ? 44 : 32; } }
    const k = (y * TILE + x) * 4; data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = a;
  }
  const texture = new THREE.DataTexture(data, TILE, TILE * rows);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A standard material whose map repeats per window: `facade` = (bays along x,
 * floors, bays along z) for each instance. With `ground`, the map's lower half
 * is the ground floor (a door) and its upper half every floor above.
 */
export function facadeMaterial(kind, options = {}, ground = false) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, map: facadeTexture(kind, ground), ...options });
  // Walls with window panes: what night-lights.js lights from afar.
  material.userData.windows = true;
  material.onBeforeCompile = shader => {
    shader.uniforms.lit = LIT;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 facade;\nvarying float vLitSeed;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        {
          vec3 an = abs(normal);
          vMapUv = an.y > .5 ? vec2(.03) : uv * vec2(an.x > .5 ? facade.z : facade.x, facade.y);
          #ifdef USE_INSTANCING
            vLitSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
          #else
            vLitSeed = .5;
          #endif
        }`);
    // The tile's alpha marks the window panes: by night (lit) a share of them glow warm, each window its own.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float lit;\nvarying float vLitSeed;')
      .replace('#include <map_fragment>', `
      float pane = 0.;
      #ifdef USE_MAP
      {
        vec2 fuv = vMapUv;${ground ? ' fuv.y = fuv.y < 1. ? fuv.y * .5 : .5 + fract(fuv.y) * .5;' : ''}
        vec4 s = texture2D( map, fuv );
        diffuseColor.rgb *= s.rgb;
        float win = fract(sin(dot(floor(vMapUv) + vLitSeed * 100., vec2(27.17, 91.3))) * 4371.7);
        pane = (1. - s.a) * step(${1 - WINDOW_GLOW.share}, win) * lit;
      }
      #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(${WINDOW_GLOW.color.join(', ')}) * pane * ${WINDOW_GLOW.strength};`);
  };
  material.customProgramCacheKey = () => `facade-${kind}-${ground === 'shop' ? 'shop' : ground ? 'ground' : 'plain'}`;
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

// The Pont de la Calme: a concrete deck over the gorge with a kerb and parapet
// either side and a dark carriageway, hung in fans of stays from two H-shaped
// pylons standing on the gorge's slopes. Returns the stays' points for one lines draw.
function bridge(parts, m, plan) {
  const b = CITY.bridge, [dx, dz] = b.dir, yaw = Math.atan2(-dz, dx), length = b.to - b.from, mid = (b.from + b.to) / 2;
  const at = (geometry, material, t, y, side = 0) => parts.add(geometry, material, b.x + dx * t - dz * side, y, b.z + dz * t + dx * side, yaw);
  at(new THREE.BoxGeometry(length, 2.6, b.width).translate(0, -1.3, 0), m.concrete, mid, b.deck);
  at(new THREE.BoxGeometry(length, .25, b.width - 5).translate(0, .12, 0), m.asphalt, mid, b.deck);
  for (const s of [-1, 1]) at(new THREE.BoxGeometry(length, 1.3, .4).translate(0, .65, 0), m.concrete, mid, b.deck, s * (b.width / 2 - .3));
  // Abutments where the deck meets each bank.
  for (const t of [b.from, b.to]) { const g = groundHeight(b.x + dx * t, b.z + dz * t); at(box(10, b.deck - g + 2, b.width + 1), m.concrete, t, g - 2); }
  const stays = [], top = b.deck + b.rise;
  for (const p of plan.bridge.pylons) {
    const base = p.ground - 6, legs = [-1, 1].map(s => s * (b.width / 2 + 2.5));
    for (const side of legs) at(box(4, top - base + 3, 4), m.concrete, p.t, base, side);
    at(new THREE.BoxGeometry(4, 3, b.width + 9).translate(0, 1.5, 0), m.concrete, p.t, top, 0);
    at(new THREE.BoxGeometry(4, 2.6, b.width + 9).translate(0, -1.3, 0), m.concrete, p.t, b.deck - 2.6, 0);
    // Stays fan from each leg's top to the deck edge, every `every` metres out to `count` either side.
    for (const side of legs) for (let k = 1; k <= b.stays.count; k++) for (const dir of [-1, 1]) {
      const t = p.t + dir * k * b.stays.every, edge = Math.sign(side) * (b.width / 2 - .6);
      stays.push(b.x + dx * p.t - dz * side, top + 2, b.z + dz * p.t + dx * side, b.x + dx * t - dz * edge, b.deck + .6, b.z + dz * t + dx * edge);
    }
  }
  return stays;
}

// A lattice television mast: three legs leaning in to a platform, braced with
// lines, a slimmer upper mast in red and white bands, dishes on the platform
// and a beacon at the top. Returns the bracing's points and the beacon's position.
function mast(parts, m, plan) {
  const s = CITY.mast, g = plan.mast.ground, base = lowest(s.x, s.z, s.foot + 2) - 3, body = s.height * .62, upper = s.height - body;
  const legAt = (k, r) => [s.x + Math.cos(k / s.legs * Math.PI * 2) * r, s.z + Math.sin(k / s.legs * Math.PI * 2) * r], bracing = [];
  for (let k = 0; k < s.legs; k++) {
    const [fx, fz] = legAt(k, s.foot), [tx, tz] = legAt(k, 2.2), leg = new THREE.CylinderGeometry(.5, 1, 1, 6).translate(0, .5, 0);
    const h = g + body - base, lean = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(tx - fx, h, tz - fz), new THREE.Vector3(0, 0, 1));
    leg.applyMatrix4(lean);
    parts.add(leg, m.iron, fx, base, fz);
    for (let i = 0; i < 12; i++) {
      const a = i / 12, c = (i + 1) / 12, ra = s.foot + (2.2 - s.foot) * a, rc = s.foot + (2.2 - s.foot) * c;
      const [ax, az] = legAt(k, ra), [bx, bz] = legAt(k + 1, rc), [cx, cz] = legAt(k + 1, ra), [ex, ez] = legAt(k, rc);
      bracing.push(ax, base + (h + 3) * a, az, bx, base + (h + 3) * c, bz, cx, base + (h + 3) * a, cz, ex, base + (h + 3) * c, ez, ax, base + (h + 3) * a, az, cx, base + (h + 3) * a, cz);
    }
  }
  parts.add(new THREE.CylinderGeometry(7, 7, 2, 12).translate(0, 1, 0), m.concrete, s.x, g + body, s.z);
  for (let k = 0; k < 3; k++) parts.add(new THREE.CylinderGeometry(2.4, 2.4, .6, 12).rotateX(Math.PI / 2).rotateY(k * 2.1).translate(Math.cos(k * 2.1) * 6.5, 3.5, Math.sin(k * 2.1) * 6.5), m.roof, s.x, g + body, s.z);
  const bands = 6, bandHeight = upper / bands;
  for (let i = 0; i < bands; i++) parts.add(new THREE.CylinderGeometry(1.1 - i * .1, 1.3 - i * .1, bandHeight, 8).translate(0, bandHeight / 2, 0), i % 2 ? m.white : m.red, s.x, g + body + 2 + i * bandHeight, s.z);
  parts.add(new THREE.CylinderGeometry(.25, .25, 10, 6).translate(0, 5, 0), m.iron, s.x, g + s.height + 2, s.z);
  return { bracing, beacon: [s.x, g + s.height + 12.5, s.z] };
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
function tops(list, geometry, material, name, fit, tint, repeats = null) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length)), dummy = new THREE.Object3D(), colour = new THREE.Color(), facade = repeats ? new Float32Array(Math.max(1, list.length) * 3) : null;
  list.forEach((b, i) => {
    dummy.position.set(b.x, b.top, b.z); dummy.rotation.set(0, b.angle, 0); fit(b, dummy); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, tint(b, colour));
    if (facade) facade.set(repeats(b), i * 3);
  });
  if (facade) geometry.setAttribute('facade', new THREE.InstancedBufferAttribute(facade, 3));
  mesh.count = list.length; mesh.computeBoundingSphere(); mesh.name = name;
  return mesh;
}

/** Paved ribbons along `streets`, `extra` metres wider than each street, `lift` metres over the ground (a point's own height, [x, z, y], wins). */
export function ribbons(streets, lift, extra = 0) {
  const positions = [], indices = [];
  for (const { points, width } of streets) {
    const half = width / 2 + extra;
    points.forEach(([x, z, own], k) => {
      const [nx, nz] = points[Math.min(k + 1, points.length - 1)], [px, pz] = points[Math.max(k - 1, 0)], l = Math.hypot(nx - px, nz - pz) || 1;
      const ox = (nz - pz) / l * half, oz = -(nx - px) / l * half, base = positions.length / 3, y = own ?? Math.max(groundHeight(x, z) + lift, 13.6);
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
  // Gable roofs carry pantiles, slates or shingles to match their colour (roof-kit.js).
  const covering = b => { const t = hash(Math.floor(b.z * 3), Math.floor(b.x * 3)); return roofRepeats(1.2 * b.w, .55 * b.w * .5, 1.2 * b.d, b.kind === 'old' ? (t < .5 ? ROOF_ROW.tile : t < .85 ? ROOF_ROW.slate : ROOF_ROW.shingle) : t < .6 ? ROOF_ROW.tile : t < .85 ? ROOF_ROW.slate : ROOF_ROW.shingle); };
  group.add(tops(by(b => b.roof === 'gable'), roofShape(false), roofMaterial({ roughness: .9 }), 'city roofs', (b, d) => d.scale.set(b.w, b.w * .5, b.d), roofColour, covering));
  group.add(tops(by(b => b.roof === 'flat'), box(1, 1, 1), plain(), 'city slabs', (b, d) => { d.position.y = b.top - .3; d.scale.set(b.w + .8, 1, b.d + .8); }, roofColour));
  group.add(tops(by(b => b.kind === 'tower'), box(1, 1, 1), plain(), 'city plant rooms', (b, d) => { d.position.y = b.top + .7; d.scale.set(b.w * .36, 4, b.d * .3); }, (b, c) => c.setRGB(.3, .31, .33)));
  group.add(tops(by(b => b.kind === 'chimney' || b.kind === 'tank'), new THREE.CylinderGeometry(.5, .5, 1, 14).translate(0, .5, 0), plain(), 'city stacks',
    (b, d) => { d.position.y = b.base; d.scale.set(b.w, b.top - b.base, b.d); }, wallColour));
  // Streets: asphalt over a lighter pavement either side; the old town's lanes in
  // worn setts; the bridge's ramps at their own heights; the promenade's paving in pale stone.
  const grid = plan.streets.filter(s => s.kind !== 'lane' && s.kind !== 'ramp'), lanes = plan.streets.filter(s => s.kind === 'lane'), ramps = plan.streets.filter(s => s.kind === 'ramp');
  const asphalt = new THREE.Mesh(ribbons([...grid, ...ramps], .95), new THREE.MeshStandardMaterial({ color: 0x5f6166, roughness: 1, side: THREE.DoubleSide }));
  const pavement = new THREE.Mesh(ribbons(grid, .8, 3.2), new THREE.MeshStandardMaterial({ color: 0xa9a59b, roughness: 1, side: THREE.DoubleSide }));
  const setts = new THREE.Mesh(ribbons(lanes, .9), new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 1, side: THREE.DoubleSide }));
  const paving = new THREE.Mesh(ribbons([plan.promenade], .9), new THREE.MeshStandardMaterial({ color: 0xcfc6b2, roughness: 1, side: THREE.DoubleSide }));
  asphalt.name = 'city streets'; pavement.name = 'city pavements'; setts.name = 'city lanes'; paving.name = 'city promenade';
  group.add(asphalt, pavement, setts, paving);
  // The promenade's balustrade: a run of low stone wall along the gorge side.
  const balustrade = new THREE.InstancedMesh(box(1, 1, 1), plain({ color: 0xd8d0bc }), Math.max(1, plan.promenade.posts.length)), post = new THREE.Object3D();
  plan.promenade.posts.forEach(([x, z, angle, l], i) => {
    post.position.set(x, groundHeight(x, z) + .2, z); post.rotation.set(0, angle, 0); post.scale.set(.5, 1.15, l + .3); post.updateMatrix(); balustrade.setMatrixAt(i, post.matrix);
  });
  balustrade.count = plan.promenade.posts.length; balustrade.name = 'city balustrade'; group.add(balustrade);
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
    asphalt: new THREE.MeshStandardMaterial({ color: 0x55575b, roughness: 1 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: .6 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc8352a, roughness: .6 }),
  };
  const parts = batch();
  cathedral(parts, m); stadium(parts, m); station(parts, m, plan.hall);
  const stays = bridge(parts, m, plan), { bracing, beacon } = mast(parts, m, plan);
  group.add(...parts.meshes('city landmarks'));
  // The bridge's stays and the mast's bracing: one lines draw.
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...stays, ...bracing], 3)), new THREE.LineBasicMaterial({ color: 0x2c2f33 }));
  lines.name = 'city cables'; group.add(lines);
  // The mast's beacon: a red glow that pulses once a second.
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b2f, transparent: true, opacity: 1, depthWrite: false, fog: false }));
  glow.position.set(...beacon); glow.scale.setScalar(6); glow.name = 'city beacon'; group.add(glow);
  // The city's furniture (city-furniture.js), in the villages' kit: lamps, benches, bus shelters, a kiosk and the fountain.
  const furniture = cityFurniture(plan);
  group.add(instanced('city lamps', furniture.lamps, lampGeometry(), plain({ color: 0x2f3a30, roughness: .6, metalness: .3 }), (p, d) => { d.position.y = p.y; }));
  group.add(lampGlow(furniture.lamps.map(l => [l.x, l.y, l.z])));
  group.add(instanced('city benches', furniture.benches, benchShape(), plain({ color: 0x5a4630, roughness: .8 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  group.add(instanced('city shelters', furniture.shelters, shelterShape(), plain({ color: 0x7f9398, roughness: .4, metalness: .4 }), (p, d) => { d.position.y = p.y; d.rotation.y = p.rot; }));
  const kiosk = mergeGeometries([new THREE.CylinderGeometry(2.2, 2.2, 2.8, 8).translate(0, 1.4, 0), new THREE.ConeGeometry(2.9, 1.4, 8).translate(0, 3.5, 0), new THREE.CylinderGeometry(.18, .18, .8, 6).translate(0, 4.5, 0)].map(g => g.toNonIndexed().deleteAttribute('uv')));
  group.add(instanced('city kiosks', furniture.kiosks, kiosk, plain({ color: 0x3f6b4f, roughness: .7 }), (p, d) => { d.position.y = p.y; }));
  const square = batch();
  fountain(square, { stone: m.stone, water: new THREE.MeshStandardMaterial({ color: 0x3c8f9e, roughness: .2, metalness: .3 }) }, furniture.fountain);
  group.add(...square.meshes('city fountain'));
  plan.trees.push(...furniture.trees);
  if (plant && plan.trees.length) { const stand = plant(plan.trees); stand.name = 'city trees'; group.add(stand); }
  scene.add(group);
  const update = time => { const pulse = Math.max(0, Math.sin(time * Math.PI * 2)) ** 3; glow.material.opacity = .25 + pulse * .75; glow.scale.setScalar(5 + pulse * 5); };
  return { group, plan, update };
}
