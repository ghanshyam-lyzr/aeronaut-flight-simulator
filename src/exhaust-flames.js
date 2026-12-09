import * as THREE from 'three';
import { haloTexture } from './aircraft-lights.js';

/** How strongly a piston's exhaust flames show: full at idle and low power, gone above about half power, none after a crash. */
export function flameStrength(state = {}, spool = 0) {
  if (state.crashed) return 0;
  return 1 - THREE.MathUtils.smoothstep(spool, 0.25, 0.55);
}

/**
 * Short flickering flames at each exhaust stub outlet: additive halo sprites whose brightness and size jitter, each stub
 * out of step with its neighbours. They show at idle and low power, as a radial or V-12's stubs do, and fade as power builds.
 */
export function createExhaustFlames(group, outlets, size = 0.32) {
  const halo = haloTexture(), flames = outlets.map(([x, y, z]) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#ff8f3a', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sprite.name = 'exhaust flame'; sprite.position.set(x, y, z); sprite.scale.setScalar(size); group.add(sprite); return sprite;
  });
  let time = 0, strength = 0;
  return {
    flames,
    update(dt, state, spool) {
      time += dt; strength = flameStrength(state, spool);
      flames.forEach((flame, i) => {
        const flicker = 0.55 + 0.45 * Math.abs(Math.sin(time * 23 + i * 1.7) * Math.sin(time * 37 + i * 0.6));
        flame.material.opacity = strength * flicker * 0.9;
        flame.scale.setScalar(size * (0.7 + 0.5 * flicker));
      });
    },
    get strength() { return strength; },
  };
}
