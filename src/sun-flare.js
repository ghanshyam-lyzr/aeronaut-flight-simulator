import * as THREE from 'three';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';

/**
 * Sun glare: a soft glow around the sun and a faint chain of lens ghosts across the view when the sun is on screen.
 * Terrain and the aircraft hide it (the flare tests the depth buffer at the sun), clouds and haze do not. Overcast
 * skies have no visible sun, so no flare; Performance quality skips it.
 *
 * The flare draws only while the sun is inside the view: a few small textured quads and two 16×16 copies.
 */

/** Glare strength by weather; 0 hides it. Golden hour's low, warm sun glares most. */
export const FLARE_STRENGTH = Object.freeze({ clear: 0.8, golden: 1, overcast: 0 });
/** Distance from the camera along the sun's direction, inside the 65 km far plane and behind all terrain. */
export const FLARE_DISTANCE = 60000;

/**
 * The flare's elements: [texture, size in pixels at 800 px of view height, distance along the sun–centre line
 * (0 at the sun, 0.5 at the centre, 1 mirrored), tint]. Ghosts are faint and tinted like coated glass.
 */
export const FLARE_ELEMENTS = Object.freeze([
  ['glow', 620, 0, [1, .93, .8]],
  ['ring', 300, 0, [.09, .08, .07]],
  ['ghost', 70, .62, [.12, .16, .2]],
  ['ghost', 46, .72, [.16, .14, .09]],
  ['ghost', 120, .86, [.08, .12, .1]],
  ['ghost', 34, .98, [.14, .1, .16]],
  ['ghost', 90, 1.12, [.06, .09, .13]],
]);

function texture(draw, size = 128) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size / 2);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; return map;
}
const radial = (c, r, stops) => { const g = c.createRadialGradient(r, r, 0, r, r, r); for (const [at, color] of stops) g.addColorStop(at, color); c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2); };
const MAPS = {
  glow: () => texture((c, r) => radial(c, r, [[0, 'rgba(255,255,255,1)'], [.06, 'rgba(255,250,235,.85)'], [.2, 'rgba(255,236,200,.28)'], [.5, 'rgba(255,220,170,.07)'], [1, 'rgba(255,210,160,0)']]), 256),
  ring: () => texture((c, r) => radial(c, r, [[0, 'rgba(0,0,0,0)'], [.78, 'rgba(0,0,0,0)'], [.86, 'rgba(255,255,255,.9)'], [.94, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0)']])),
  ghost: () => texture((c, r) => {
    // A soft hexagon, like the iris of a lens, brighter at its rim.
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; c[i ? 'lineTo' : 'moveTo'](r + Math.cos(a) * r * .92, r + Math.sin(a) * r * .92); }
    c.closePath(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill();
    c.globalCompositeOperation = 'destination-in'; radial(c, r, [[0, 'rgba(255,255,255,.5)'], [.75, 'rgba(255,255,255,.8)'], [.95, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
  }),
};

export function createSunFlare(scene) {
  const flare = new Lensflare(), maps = {}, elements = [];
  for (const [kind, size, distance, tint] of FLARE_ELEMENTS) {
    maps[kind] ??= MAPS[kind]();
    const element = new LensflareElement(maps[kind], size, distance, new THREE.Color(...tint));
    element.tint = new THREE.Color(...tint); element.baseSize = size;
    flare.addElement(element); elements.push(element);
  }
  scene.add(flare);
  let strength = FLARE_STRENGTH.clear, enabled = true;
  const show = () => { flare.visible = enabled && strength > 0; };
  return {
    flare,
    /** Weather preset and the sun's colour: the glare takes the sun's tint and the weather's strength. */
    setWeather(preset, sunColor) {
      strength = FLARE_STRENGTH[preset] ?? FLARE_STRENGTH.clear;
      for (const element of elements) element.color.copy(element.tint).multiply(sunColor).multiplyScalar(strength);
      show();
    },
    setEnabled(value) { enabled = value; show(); },
    /** Keeps the flare on the sun as seen from `position` (the camera's neighbourhood), sized for a view `height` pixels tall. */
    update(position, sunDirection, height = 800) {
      flare.position.copy(position).addScaledVector(sunDirection, FLARE_DISTANCE);
      for (const element of elements) element.size = element.baseSize * height / 800;
    },
  };
}
