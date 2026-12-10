import * as THREE from 'three';

// Night lighting for the modelled cockpits. After dark the panel, levers and yokes take a warm flood from the
// glareshield's post lights, the instruments' markings and screens dim to a backlit glow instead of daytime
// brightness, and small post-light bulbs along the glareshield come on. Everything is driven by the sky's `night`
// (0 by day, 1 after dusk) that main.js passes in the cockpit hook's extras; nothing adds a scene light, so the
// world's shaders stay as they are.

const clamp = THREE.MathUtils.clamp;
/** The warm flood the post lights throw on the panel, and how far screens and markings dim at night. */
export const NIGHT_LIGHT = Object.freeze({ flood: '#ff9a4a', floodStrength: 0.03, screenDim: 0.45, screenTint: '#ffd9b0', bulb: '#ffd08a' });

/** How bright a screen or marking is at a given night level: full by day, a backlit glow after dark. */
export function screenBrightness(night) { return 1 - clamp(night, 0, 1) * NIGHT_LIGHT.screenDim; }

const skip = o => /lamp|pushbutton/i.test(o.name) || /^(windscreen pane|sun glare|glare ghost|hud screen|hud combiner)$/.test(o.name);
// The cabin's frames, roof and floor are beyond the post lights' throw: only the panel and the controls are flooded.
const cabin = /post|sill|strut|beam|roof|bow|hoop|floor|cushion|door frame|console shell|overhead shell|wing root|visor|side console/i;

/**
 * Collects the deck's materials once and returns `update(extras)`; `posts` are rig-local positions for the bulbs.
 * Panel and lever materials get a warm emissive flood scaled by the night, canvas screens are dimmed and warmed,
 * annunciator lamps, the HUD's additive symbology and the canopy glass are left alone.
 */
export function addCockpitLighting(root, { posts = [] } = {}) {
  const floods = [], screens = [], seen = new Set();
  // Collected on the first update, once the deck has made its canvas screens (decks attach the lighting before them).
  function collect() {
    root.traverse(o => {
      if (!o.isMesh || skip(o)) return;
      for (const m of [o.material].flat().filter(Boolean)) {
        if (seen.has(m)) continue; seen.add(m);
        if (m.isMeshStandardMaterial && m.emissiveIntensity !== undefined && (!m.emissive || m.emissive.getHex() === 0)) { if (!cabin.test(o.name)) floods.push({ material: m, base: m.emissive.clone() }); }
        else if (m.isMeshBasicMaterial && m.map && m.blending === THREE.NormalBlending) screens.push({ material: m, base: m.color.clone() });
      }
    });
  }
  const bulbMaterial = new THREE.MeshStandardMaterial({ color: '#3a3128', emissive: new THREE.Color(NIGHT_LIGHT.bulb), emissiveIntensity: 0, roughness: 0.4 });
  const bulbs = posts.map(([x, y, z]) => { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), bulbMaterial); bulb.name = 'post light'; bulb.frustumCulled = false; bulb.position.set(x, y, z); root.add(bulb); return bulb; });
  const flood = new THREE.Color(NIGHT_LIGHT.flood), tint = new THREE.Color(NIGHT_LIGHT.screenTint), white = new THREE.Color('#ffffff');
  let last = -1, collected = false;
  const lighting = {
    bulbs, floods, screens, night: 0, collect,
    update(extras) {
      if (!collected) { collected = true; collect(); }
      const night = clamp(Number(extras?.sky?.night) || 0, 0, 1);
      if (Math.abs(night - last) < 0.005) return;
      last = night; lighting.night = night;
      for (const f of floods) { f.material.emissive.copy(flood).multiplyScalar(NIGHT_LIGHT.floodStrength * night); f.material.emissiveIntensity = 1; }
      const brightness = screenBrightness(night);
      for (const s of screens) s.material.color.copy(white).lerp(tint, night).multiplyScalar(brightness);
      bulbMaterial.emissiveIntensity = night;
    },
  };
  root.userData.lighting = lighting;
  return lighting;
}
