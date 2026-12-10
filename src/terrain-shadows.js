import * as THREE from 'three';

/**
 * Mountains cast shadows. Once per sun position the GPU works out, for every texel of a world-sized map, whether the
 * sun can be seen from the ground there: it marches the terrain's height map (the one the clouds stop at,
 * volumetric-clouds.js) towards the sun and keeps the closest the ray came to the ridges, which gives a soft penumbra.
 * The lit materials (terrain, forest, lake; world.js cloudShade) dim their direct sunlight by it, so the sky light
 * still fills the shade: whole valleys and north faces fall into shadow, long across the valley floor at golden hour.
 * Recomputed only when the sun moves; Balanced and High only.
 */

export const TERRAIN_SHADOW = Object.freeze({
  /**
   * Texels a side of the shadow map; the march's steps, its first step (m), how each grows and the longest it gets
   * (about a texel of the height map, so no ridge is stepped over): 96 steps look about 21 km towards the sun.
   */
  resolution: 1024, steps: 96, first: 40, growth: 1.08, longest: 260,
  /** How much of the direct light a full shadow takes, and the penumbra's softness (larger is sharper). */
  strength: .9, sharpness: 14,
  /** The sky's light in a mountain's shadow, as a share per channel: dimmer and cooler. */
  shade: Object.freeze([.66, .74, .92]),
  /** Recompute once the sun has moved by more than this (radians). */
  moved: THREE.MathUtils.degToRad(.6),
});

/** How far the march looks (m): the sum of its steps. */
export function marchReach({ steps, first, growth, longest } = TERRAIN_SHADOW) {
  let t = 0, stride = first;
  for (let i = 0; i < steps; i++) { t += stride; stride = Math.min(stride * growth, longest); }
  return t;
}

/**
 * The same test on the CPU, for one point: 1 lit, 0 in full shadow. `heightAt(x, z)` gives the ground, `sun` is the
 * unit vector towards the sun. Used by the tests; the GPU pass below does exactly this for every texel.
 */
export function sunVisibility(heightAt, x, z, sun, { steps = TERRAIN_SHADOW.steps, first = TERRAIN_SHADOW.first, growth = TERRAIN_SHADOW.growth, longest = TERRAIN_SHADOW.longest, sharpness = TERRAIN_SHADOW.sharpness } = {}) {
  const flat = Math.hypot(sun.x, sun.z);
  if (sun.y <= 0) return 0;
  if (flat < 1e-4) return 1;
  const dx = sun.x / flat, dz = sun.z / flat, rise = sun.y / flat, start = heightAt(x, z) + 2;
  let t = first, step = first, light = 1;
  for (let i = 0; i < steps; i++) {
    const clearance = start + t * rise - heightAt(x + dx * t, z + dz * t);
    light = Math.min(light, sharpness * clearance / t);
    if (light <= 0) return 0;
    step = Math.min(step * growth, longest); t += step;
  }
  return Math.max(0, Math.min(1, light));
}

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
const fragmentShader = /* glsl */`
  uniform sampler2D ground;
  uniform vec4 frame;        // world min x, min z, size, 0
  uniform vec3 sun;
  varying vec2 vUv;
  float heightAt(vec2 xz) { return texture2D(ground, (xz - frame.xy) / frame.z).r; }
  void main() {
    vec2 p = frame.xy + vUv * frame.z;
    float across = length(sun.xz);
    float light = 1.;
    if (sun.y <= 0.) light = 0.;
    else if (across > 1e-4) {
      vec2 dir = sun.xz / across;
      float rise = sun.y / across, start = heightAt(p) + 2., t = ${TERRAIN_SHADOW.first}., stride = t;
      for (int i = 0; i < ${TERRAIN_SHADOW.steps}; i++) {
        float clearance = start + t * rise - heightAt(p + dir * t);
        light = min(light, ${TERRAIN_SHADOW.sharpness}. * clearance / t);
        if (light <= 0.) break;
        stride = min(stride * ${TERRAIN_SHADOW.growth}, ${TERRAIN_SHADOW.longest}.); t += stride;
      }
    }
    gl_FragColor = vec4(clamp(light, 0., 1.), 0., 0., 1.);
  }
`;

/** The shadow map and its pass; `uniforms` are what the lit materials sample (terrainShadowMap, terrainShadowFrame). */
export function createTerrainShadows(renderer, { resolution = TERRAIN_SHADOW.resolution } = {}) {
  const target = new THREE.WebGLRenderTarget(resolution, resolution, { depthBuffer: false, type: THREE.UnsignedByteType });
  target.texture.generateMipmaps = false; target.texture.minFilter = target.texture.magFilter = THREE.LinearFilter;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    uniforms: { ground: { value: null }, frame: { value: new THREE.Vector4() }, sun: { value: new THREE.Vector3(0, 1, 0) } },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), camera = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const uniforms = { terrainShadowMap: { value: target.texture }, terrainShadowFrame: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const last = new THREE.Vector3(0, -1, 0);
  let enabled = true;

  return {
    uniforms,
    /**
     * Works the shadows out again when the sun (`sun`, a unit vector) has moved enough, or the ground (`ground`, the
     * height texture over `bounds`) is new. Returns true when it drew. Off: the materials see no shadow.
     */
    update(sun, ground, bounds) {
      if (!enabled || !ground || !bounds) { uniforms.terrainShadowFrame.value.w = 0; return false; }
      if (material.uniforms.ground.value === ground && last.angleTo(sun) < TERRAIN_SHADOW.moved) return false;
      material.uniforms.ground.value = ground;
      material.uniforms.frame.value.set(bounds.minX, bounds.minZ, bounds.size, 0);
      material.uniforms.sun.value.copy(sun); last.copy(sun);
      const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear;
      renderer.setRenderTarget(target); renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous); renderer.autoClear = autoClear;
      uniforms.terrainShadowFrame.value.set(bounds.minX, bounds.minZ, 1 / bounds.size, 1);
      return true;
    },
    setEnabled(value) { enabled = value; if (!value) uniforms.terrainShadowFrame.value.w = 0; else last.set(0, -1, 0); },
    get active() { return uniforms.terrainShadowFrame.value.w > 0; },
    /** The map's texels (R: 0 shadow, 255 lit), read back: for tests and tools, not every frame. */
    read() { const data = new Uint8Array(resolution * resolution * 4); renderer.readRenderTargetPixels(target, 0, 0, resolution, resolution, data); return data; },
    dispose() { target.dispose(); material.dispose(); },
  };
}
