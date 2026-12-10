// Aircraft lights for the traffic: on each moving aircraft a red light on the left
// wingtip and a green on the right, a white one on the tail, white strobes that double-
// flash from the wingtips and a red anti-collision beacon on top, as halos of the
// runway-glow.js material (one points draw for a whole fleet), placed every frame from
// each aircraft's pose. By day they are faint; after dusk they are what you see of it.
import * as THREE from 'three';
import { glowPoints } from './runway-glow.js';

/**
 * Where each light sits on an aircraft `size` (span x, height y, length z) long, nose toward -z, standing on
 * y = 0: [x, y, z] as fractions of the size, its colour, and its flash (phase, rate) or none.
 */
export const AIRCRAFT_LIGHTS = Object.freeze([
  { at: [-.5, .3, .05], color: 'navRed' },
  { at: [.5, .3, .05], color: 'navGreen' },
  { at: [0, .75, .5], color: 'navWhite' },
  { at: [-.5, .3, .05], color: 'strobe', flash: 0, rate: 1.1 },
  { at: [.5, .3, .05], color: 'strobe', flash: .08, rate: 1.1 },
  { at: [0, .62, -.05], color: 'beaconRed', flash: .5, rate: .8 },
]);
const AWAY = -1e6;

/**
 * Lights for `count` aircraft of `size` (a THREE.Vector3) in `material` (createGlowMaterial()). Returns
 * { points, place(i, matrix, shown), commit() }: place sets aircraft i's lights from its pose matrix (in the
 * points' parent frame), commit uploads them.
 */
export function aircraftLights(size, material, count) {
  const lights = [];
  for (let i = 0; i < count; i++) for (const l of AIRCRAFT_LIGHTS) lights.push({ position: [0, AWAY, 0], color: l.color, flash: l.flash ?? -1, rate: l.rate });
  const points = glowPoints(lights, material);
  points.frustumCulled = false; points.name = 'aircraft lights';
  const position = points.geometry.attributes.position, local = AIRCRAFT_LIGHTS.map(l => new THREE.Vector3(l.at[0] * size.x, l.at[1] * size.y, l.at[2] * size.z)), v = new THREE.Vector3();
  return {
    points,
    place(i, matrix, shown = true) {
      local.forEach((p, k) => {
        if (shown) v.copy(p).applyMatrix4(matrix); else v.set(0, AWAY, 0);
        position.setXYZ(i * local.length + k, v.x, v.y, v.z);
      });
    },
    commit() { position.needsUpdate = true; },
  };
}
