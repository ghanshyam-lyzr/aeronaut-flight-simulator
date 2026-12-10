// Sea stacks and arches: pillars of rock standing in the shallows off the cliffs of the
// Îles de Kervenn and the Mer d'Aurin, where the sea has cut the headlands back and left
// their hardest rock behind, and here and there the arch that still joins one to its cliff. Too narrow for the terrain's 85 m mesh, so each is a mesh of its
// own: a tapered, uneven column banded with strata, dark where the sea wets its foot,
// green where turf holds on its top. All of them are one draw.
import * as THREE from 'three';
import { groundHeight, hash } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { AIRPORTS, localCoordinates } from './airports.js';

/**
 * Where stacks may stand (rectangles [minX, minZ, maxX, maxZ]), the grid they are sought on (m), the water
 * depth they stand in, how near a cliff (a steep rise of `rise` m or more) they must be, and how many at most.
 */
export const STACKS = Object.freeze({
  areas: Object.freeze([[-68000, 46000, -27000, 66000], [-30000, 44000, 36000, 64000]]),
  cell: 130, depth: Object.freeze([2, 38]), near: Object.freeze([60, 230]), rise: 22, max: 170, share: .45,
  radius: Object.freeze([20, 46]), height: Object.freeze([34, 84]),
});

/** True near a runway or under its approach, 5 km out either way: stacks keep out of the way. */
function inApproach(x, z) {
  return AIRPORTS.some(a => {
    const { along, cross } = localCoordinates(a, x, z);
    return along > -5000 && along < a.runwayLength + 5000 && Math.abs(cross) < 600;
  });
}

/**
 * The stacks: { x, z, base (ground under it), r (its radius at the foot), h (height over the water),
 * seed } each, the same on every run.
 */
export function seaStackSpots(ground = groundHeight) {
  const found = [];
  for (const [x0, z0, x1, z1] of STACKS.areas) for (let z = z0; z < z1; z += STACKS.cell) for (let x = x0; x < x1; x += STACKS.cell) {
    const i = Math.round(x / STACKS.cell), j = Math.round(z / STACKS.cell), pick = hash(i * 7 + 3, j * 11 + 5);
    if (pick > STACKS.share) continue;
    const px = x + (hash(i + 17, j + 23) - .5) * STACKS.cell * .8, pz = z + (hash(i + 29, j + 31) - .5) * STACKS.cell * .8, base = ground(px, pz);
    if (base > WATER_LEVEL - STACKS.depth[0] || base < WATER_LEVEL - STACKS.depth[1]) continue;
    // A cliff close by: within the band, ground standing well above the sea and rising steeply from it.
    let cliff = false;
    for (let k = 0; k < 8 && !cliff; k++) {
      const a = k * Math.PI / 4;
      for (const r of [STACKS.near[0], (STACKS.near[0] + STACKS.near[1]) / 2, STACKS.near[1]]) {
        const cx = px + Math.cos(a) * r, cz = pz + Math.sin(a) * r, h = ground(cx, cz);
        if (h > WATER_LEVEL + STACKS.rise && h - ground(cx - Math.cos(a) * 40, cz - Math.sin(a) * 40) > STACKS.rise * .8) { cliff = true; break; }
      }
    }
    if (!cliff || inApproach(px, pz)) continue;
    const seed = hash(i + 41, j + 43);
    found.push({ x: px, z: pz, base, seed, r: STACKS.radius[0] + seed * (STACKS.radius[1] - STACKS.radius[0]), h: STACKS.height[0] + hash(i + 47, j + 53) * (STACKS.height[1] - STACKS.height[0]), pick });
  }
  // Keep them apart (no two within the larger one's width), and no more than STACKS.max.
  const kept = [];
  for (const s of found.sort((a, b) => a.pick - b.pick)) {
    if (kept.length >= STACKS.max) break;
    if (kept.every(k => Math.hypot(k.x - s.x, k.z - s.z) > (k.r + s.r) * 1.6)) kept.push(s);
  }
  return kept;
}

/** Sea arches: how many at most, and the gap they span between a stack and its cliff (m). */
export const ARCHES = Object.freeze({ max: 12, span: Object.freeze([60, 140]), tube: Object.freeze([9, 15]) });

/**
 * The arches: for some stacks close under a cliff, the rock that still joins them to it, a span from the stack's
 * foot to the cliff's: { x, z (the middle), yaw (along the span), half (half the span), tube, seed } each.
 */
export function seaArchSpots(stacks = seaStackSpots(), ground = groundHeight) {
  const arches = [];
  for (const s of stacks) {
    if (arches.length >= ARCHES.max) break;
    if (s.seed > .35) continue;
    // The nearest dry ground on 16 bearings, within the span band.
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      for (let r = ARCHES.span[0]; r <= ARCHES.span[1]; r += 10) {
        if (ground(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r) > WATER_LEVEL + 12) { if (!best || r < best.r) best = { a, r }; break; }
      }
    }
    if (!best) continue;
    const half = best.r / 2, x = s.x + Math.cos(best.a) * half, z = s.z + Math.sin(best.a) * half;
    if (inApproach(x, z)) continue;
    arches.push({ x, z, yaw: best.a, half, tube: ARCHES.tube[0] + s.seed / .35 * (ARCHES.tube[1] - ARCHES.tube[0]), seed: s.seed });
  }
  return arches;
}

/** One arch's geometry: half a ring of rough rock standing on the water, its ends in the stack and the cliff. */
function archGeometry(a) {
  const g = new THREE.TorusGeometry(a.half, a.tube, 7, 14, Math.PI);
  const pos = g.attributes.position, colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), bump = 1 + (hash(Math.round(x * .4 + a.seed * 90), Math.round(y * .4 + z * .3)) - .5) * .22;
    pos.setXYZ(k, x * bump, y * bump, z * bump);
    const strata = Math.sin(y * .35 + a.seed * 9) * .5 + .5;
    c.setRGB(.3 + strata * .08, .28 + strata * .07, .25 + strata * .06).multiplyScalar(y < 4 ? .6 : 1);
    colors.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // The ring stands upright across x; turn it to run along the span and set its feet just below the water.
  g.rotateY(-a.yaw).translate(a.x, WATER_LEVEL - 3, a.z);
  return g.toNonIndexed();
}

/** One stack's geometry in world coordinates: an uneven, tapering column from below its foot to its top. */
function stackGeometry(s) {
  const sides = 9, rings = 7, foot = s.base - 3, top = WATER_LEVEL + s.h, height = top - foot;
  const g = new THREE.CylinderGeometry(s.r * (.55 + s.seed * .25), s.r, height, sides, rings, false);
  const pos = g.attributes.position, colors = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), a = Math.atan2(z, x), u = (y + height / 2) / height;
    // Bulges and notches round the column and up it, so it reads as weathered rock, not a pipe.
    const bump = 1 + (hash(Math.round(a * 3 + s.seed * 50), Math.round(u * rings * 2)) - .5) * .38;
    const lean = (u * u) * s.r * .25 * (s.seed - .5);
    pos.setXYZ(k, x * bump + lean, y, z * bump);
    // Grey-brown rock banded by strata, dark and wet at the foot, a cap of turf on the top.
    const wy = y + foot + height / 2, strata = Math.sin(u * height * .35 + s.seed * 9) * .5 + .5, wet = 1 - THREE.MathUtils.smoothstep(wy, WATER_LEVEL + 1, WATER_LEVEL + 5);
    c.setRGB(.3 + strata * .08, .28 + strata * .07, .25 + strata * .06).multiplyScalar(1 - wet * .45);
    if (u > .97 && s.h > 35) c.setRGB(.28, .36, .18);
    colors.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.translate(s.x, foot + height / 2, s.z);
  return g.toNonIndexed();
}

/** Adds every stack to `scene` as one flat-shaded mesh; returns it (null when there are none). */
export function buildSeaStacks(scene, spots = seaStackSpots(), arches = seaArchSpots(spots)) {
  if (!spots.length) return null;
  const parts = [...spots.map(stackGeometry), ...arches.map(archGeometry)];
  const geometry = parts.length > 1 ? mergeAll(parts) : parts[0];
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }));
  mesh.name = 'sea stacks'; mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function mergeAll(parts) {
  let count = 0;
  for (const p of parts) count += p.attributes.position.count;
  const position = new Float32Array(count * 3), color = new Float32Array(count * 3);
  let at = 0;
  for (const p of parts) { position.set(p.attributes.position.array, at * 3); color.set(p.attributes.color.array, at * 3); at += p.attributes.position.count; p.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return g;
}
