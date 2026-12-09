// The towns' lights. `LIT` is one uniform every lit material shares (0 by
// day, 1 at the golden-hour preset, until a day/night cycle binds it to the
// night): the facade tiles' window panes glow by it (city-scenery.js
// facadeMaterial), and every lamp carries a soft point of light whose opacity
// follows it. Pure three.js, no DOM: the glow is a data texture.
import * as THREE from 'three';

/** Shared by every lit material: 0 by day, 1 when the towns are lit. */
export const LIT = { value: 0 };
export const GLOW = Object.freeze({ color: 0xffd39a, size: 7, lift: 4.3 });

const glows = [];

/** Sets how lit the towns are (0 to 1): the window panes' glow and every lamp's. */
export function setLit(value) {
  LIT.value = value;
  for (const material of glows) { material.opacity = value; material.visible = value > .001; }
}

/** A round glow fading from a white centre, made in memory so it needs no asset. */
export function glowTexture(size = 32) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const r = Math.hypot(i + .5 - size / 2, j + .5 - size / 2) / (size / 2), k = (j * size + i) * 4;
    data[k] = data[k + 1] = data[k + 2] = 255; data[k + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2);
  }
  const texture = new THREE.DataTexture(data, size, size); texture.needsUpdate = true;
  return texture;
}

/**
 * One points draw of soft lights at `places` ([x, y, z] each, the lamp's
 * foot: the light sits GLOW.lift up), additive, sized in metres, whose
 * opacity follows LIT.
 */
export function lampGlow(places, { color = GLOW.color, size = GLOW.size } = {}) {
  const positions = new Float32Array(places.length * 3);
  places.forEach(([x, y, z], i) => { positions[i * 3] = x; positions[i * 3 + 1] = y + GLOW.lift; positions[i * 3 + 2] = z; });
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ map: glowTexture(), color, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: LIT.value, fog: true });
  material.visible = LIT.value > .001;
  glows.push(material);
  const points = new THREE.Points(geometry, material); points.name = 'lamp glow'; points.frustumCulled = false;
  return points;
}

/** The GLSL the facade materials add: a share of the window panes glow warm by `lit`. */
export const WINDOW_GLOW = Object.freeze({ color: [1, .66, .3], strength: .85, share: .55 });
