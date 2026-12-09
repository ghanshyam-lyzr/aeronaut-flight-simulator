import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const NAV = { left: '#ff4534', right: '#56ff8a', tail: '#fff6df' }, STROBE = '#f4fbff', BEACON = '#ff3a2a';

// One soft radial halo shared by every light sprite of an airframe: generated pixels, so it also exists outside a browser.
export function haloTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2), i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * clamp(1 - r, 0, 1) ** 2.2);
  }
  const texture = new THREE.DataTexture(data, size, size); texture.needsUpdate = true; return texture;
}

/** Anti-collision cycle: white wingtip strobes double-flash, the red beacons blink between them. Returns 0..1. */
export function lightPulse(kind, time) {
  if (kind === 'strobe') { const p = time % 1.2; return p < 0.06 || (p > 0.14 && p < 0.2) ? 1 : 0; }
  if (kind === 'beacon') { const p = (time + 0.5) % 1; return p < 0.12 ? 1 : 0; }
  return 1;
}

/**
 * Exterior lights for one airframe: glowing halo sprites that steady position lights hold and strobes and beacons flash.
 * `span` sizes the halos. Every light owns its material (opacity is per light); all share one halo texture.
 */
export function createLightRig(group, span) {
  const halo = haloTexture(), glow = clamp(span * 0.035, 0.42, 1.8), list = [];
  let time = 0;
  function light(kind, color, x, y, z, scale = 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, opacity: kind === 'nav' ? 0.85 : 0 }));
    sprite.name = `${kind} light`; sprite.position.set(x, y, z); sprite.scale.setScalar(glow * scale); sprite.castShadow = false;
    group.add(sprite); list.push({ kind, sprite }); return sprite;
  }
  return {
    light,
    /**
     * Lights an airframe's existing coloured bulbs: a wingtip bulb glows in its colour with a white strobe just aft of it,
     * a red bulb on the centreline becomes a flashing beacon, any other centreline bulb a steady white tail light.
     */
    fromBulbs(bulbs, { strobes = true } = {}) {
      for (const bulb of bulbs) {
        const { x, y, z } = bulb.position, red = bulb.material.color.r > bulb.material.color.g * 2;
        if (Math.abs(x) > 0.5) {
          light('nav', x < 0 ? NAV.left : NAV.right, x, y, z);
          if (strobes) light('strobe', STROBE, x, y, z + 0.15, 2.2);
        } else if (red) light('beacon', BEACON, x, y + Math.sign(y || 1) * 0.03, z, 1.5);
        else light('nav', NAV.tail, x, y, z + 0.03, 0.8);
      }
    },
    update(dt, state = {}) {
      time += dt;
      for (const { kind, sprite } of list) sprite.material.opacity = state.crashed ? 0 : kind === 'nav' ? 0.85 : lightPulse(kind, time);
    },
    get lights() { return list.map(({ kind, sprite }) => ({ kind, opacity: sprite.material.opacity })); },
    /** Seconds the rig has run: lets an airframe blink a bulb in step with its beacon halos. */
    get time() { return time; },
  };
}
