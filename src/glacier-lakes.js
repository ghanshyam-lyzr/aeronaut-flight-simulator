// The meltwater lakes at La Calotte's southern snouts (regions.js SHAPES.icecap.lakes,
// their basins and moraines cut by terrain.js). Their water stands high above the
// sea, so it is a surface of its own at each lake's level, not the shared lake: the
// opaque, milky turquoise of glacial flour, with icebergs calved from the ice front
// drifting on it. Lakes and bergs are two draws.
import * as THREE from 'three';
import { groundHeight, hash } from './terrain.js';
import { SHAPES } from './regions.js';

/** The water's colour, how many bergs at most each lake holds, and their size: width and height over the water (m). */
export const GLACIER_LAKES = Object.freeze({ water: 0x3c8389, bergs: 46, width: Object.freeze([5, 26]), height: Object.freeze([1.5, 9]) });

/** The bergs on each lake: { x, z, y (the water), width, height, turn, lake }, the same every run, none aground or under the ice. */
export function bergSpots(ground = groundHeight) {
  const spots = [];
  SHAPES.icecap.lakes.forEach((lake, n) => {
    if (lake.bergs === false) return;
    for (let k = 0, placed = 0; k < 400 && placed < GLACIER_LAKES.bergs; k++) {
      const a = hash(n * 131 + k, 7) * Math.PI * 2, r = Math.sqrt(hash(n * 131 + k, 11)) * .75;
      const x = lake.x + Math.cos(a) * r * lake.rx, z = lake.z + Math.sin(a) * r * lake.rz;
      // Open water a few metres deep: not on the shore, not under the glacier's front.
      if (ground(x, z) > lake.level - 4) continue;
      // More, and bigger, near the ice front they calved from (the glacier lies north of each lake).
      const near = THREE.MathUtils.smoothstep(lake.z - z, -lake.rz * .3, lake.rz * .6);
      if (hash(n * 131 + k, 13) > .25 + near * .75) continue;
      const size = hash(n * 131 + k, 17) * (.4 + near * .6);
      spots.push({ x, z, y: lake.level, width: GLACIER_LAKES.width[0] + size * (GLACIER_LAKES.width[1] - GLACIER_LAKES.width[0]),
        height: GLACIER_LAKES.height[0] + size * (GLACIER_LAKES.height[1] - GLACIER_LAKES.height[0]), turn: a * 3, lake: n });
      placed++;
    }
  });
  return spots;
}

/** One berg: a rough, flattened lump of ice, white above and blue where the water has worn it. */
function bergGeometry(b) {
  const g = new THREE.IcosahedronGeometry(1, 1), pos = g.attributes.position, colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), bump = .75 + hash(Math.round(x * 5 + b.x), Math.round(z * 5 + y * 3 + b.z)) * .5;
    // Flat-topped above the water, deeper and narrower below it.
    const top = y > 0 ? Math.min(y * 1.6, .7 + y * .4) : y * 1.8;
    pos.setXYZ(k, x * b.width / 2 * bump, top * b.height * bump, z * b.width / 2 * bump * .8);
    c.setRGB(.72, .86, .93).lerp(new THREE.Color(.93, .97, 1), THREE.MathUtils.smoothstep(y, -.1, .5));
    colors.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g.rotateY(b.turn).translate(b.x, b.y, b.z);
}

/** Adds the lakes' water and their bergs to `scene`; returns the group. */
export function buildGlacierLakes(scene, spots = bergSpots()) {
  const group = new THREE.Group();
  group.name = 'glacier lakes';
  const discs = SHAPES.icecap.lakes.map(lake => new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2).scale(lake.rx, 1, lake.rz).translate(lake.x, lake.level, lake.z));
  const water = new THREE.Mesh(merge(discs), new THREE.MeshStandardMaterial({ color: GLACIER_LAKES.water, roughness: .1, metalness: .1 }));
  water.name = 'glacier lake water'; water.receiveShadow = true;
  group.add(water);
  if (spots.length) {
    const bergs = new THREE.Mesh(merge(spots.map(bergGeometry)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, flatShading: true }));
    bergs.geometry.computeVertexNormals();
    bergs.name = 'icebergs'; bergs.castShadow = true; bergs.receiveShadow = true;
    group.add(bergs);
  }
  scene.add(group);
  return group;
}

function merge(parts) {
  const flat = parts.map(p => p.index ? p.toNonIndexed() : p), count = flat.reduce((n, p) => n + p.attributes.position.count, 0);
  const position = new Float32Array(count * 3), color = flat[0].attributes.color ? new Float32Array(count * 3) : null;
  let at = 0;
  for (const p of flat) {
    position.set(p.attributes.position.array, at * 3);
    if (color) color.set(p.attributes.color.array, at * 3);
    at += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  if (color) g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}
