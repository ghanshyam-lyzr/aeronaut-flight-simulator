import * as THREE from 'three';

/**
 * How much of the sky each place sees. Valley floors, gullies, cirques and the foot of every slope see only a band
 * of sky between the ridges, so the sky's light there is weaker than on a crest or an open plain. Once, when the
 * terrain's height map is there (volumetric-clouds.js), the GPU looks out from every texel of a world-sized map in
 * a ring of directions, finds how high the terrain rises against the sky in each, and keeps the share of the sky
 * left open. The lit materials (world.js cloudShade: terrain, forest, buildings) dim their sky light by it: under
 * flat overcast light the mountains get back their shape, and every valley reads deep. Balanced and High only.
 */

export const TERRAIN_OCCLUSION = Object.freeze({
  /** Texels a side; directions looked along; steps out along each, the first (m) and how each grows. */
  resolution: 1024, directions: 12, steps: 14, first: 60, growth: 1.35,
  /** The sky light left where the sky is fully hidden (0) and how strongly occlusion bites (1 linear). */
  floor: .2, contrast: 2.6,
});

/** How far each ring of steps reaches (m). */
export function occlusionReach({ steps, first, growth } = TERRAIN_OCCLUSION) {
  let t = 0, stride = first;
  for (let i = 0; i < steps; i++) { t += stride; stride *= growth; }
  return t;
}

/**
 * The open share of the sky at (x, z), 0–1, on the CPU (the tests use it; the GPU pass does the same for every
 * texel): for each direction the steepest rise of the terrain seen from just above the ground, and the share of
 * that direction's sky above it (1 − sin of the horizon's elevation), averaged.
 */
export function skyOpenness(heightAt, x, z, { directions = TERRAIN_OCCLUSION.directions, steps = TERRAIN_OCCLUSION.steps, first = TERRAIN_OCCLUSION.first, growth = TERRAIN_OCCLUSION.growth } = {}) {
  const h0 = heightAt(x, z) + 1;
  let open = 0;
  for (let d = 0; d < directions; d++) {
    const a = (d + .5) / directions * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let t = 0, stride = first, horizon = 0;
    for (let i = 0; i < steps; i++) {
      t += stride; stride *= growth;
      horizon = Math.max(horizon, (heightAt(x + dx * t, z + dz * t) - h0) / t);
    }
    open += 1 - horizon / Math.sqrt(1 + horizon * horizon);
  }
  return open / directions;
}

/** The sky light kept for an open share of the sky `open` (0–1). */
export function skyLightFor(open, { floor = TERRAIN_OCCLUSION.floor, contrast = TERRAIN_OCCLUSION.contrast } = {}) {
  return floor + (1 - floor) * Math.pow(Math.min(1, Math.max(0, open)), contrast);
}

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
const fragmentShader = /* glsl */`
  uniform sampler2D ground;
  uniform vec4 frame; // world min x, min z, size
  varying vec2 vUv;
  float heightAt(vec2 xz) { return texture2D(ground, (xz - frame.xy) / frame.z).r; }
  void main() {
    vec2 p = frame.xy + vUv * frame.z;
    float h0 = heightAt(p) + 1., open = 0.;
    for (int d = 0; d < ${TERRAIN_OCCLUSION.directions}; d++) {
      float a = (float(d) + .5) / ${TERRAIN_OCCLUSION.directions}. * 6.2831853;
      vec2 dir = vec2(cos(a), sin(a));
      float t = 0., stride = ${TERRAIN_OCCLUSION.first}., horizon = 0.;
      for (int i = 0; i < ${TERRAIN_OCCLUSION.steps}; i++) {
        t += stride; stride *= ${TERRAIN_OCCLUSION.growth};
        horizon = max(horizon, (heightAt(p + dir * t) - h0) / t);
      }
      open += 1. - horizon * inversesqrt(1. + horizon * horizon);
    }
    gl_FragColor = vec4(open / ${TERRAIN_OCCLUSION.directions}., 0., 0., 1.);
  }
`;

/** The occlusion map and its one pass; `uniforms` are what the lit materials sample. */
export function createTerrainOcclusion(renderer, { resolution = TERRAIN_OCCLUSION.resolution } = {}) {
  const target = new THREE.WebGLRenderTarget(resolution, resolution, { depthBuffer: false, type: THREE.UnsignedByteType });
  target.texture.generateMipmaps = false; target.texture.minFilter = target.texture.magFilter = THREE.LinearFilter;
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, depthTest: false, depthWrite: false, uniforms: { ground: { value: null }, frame: { value: new THREE.Vector4() } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), camera = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const uniforms = { terrainOcclusionMap: { value: target.texture }, terrainOcclusionFrame: { value: new THREE.Vector4(0, 0, 1, 0) } };
  let enabled = true, drawnFor = null;

  return {
    uniforms,
    /** Works the map out once the ground's height texture (over `bounds`) is there. Returns true when it drew. */
    update(ground, bounds) {
      if (!enabled || !ground || !bounds) { uniforms.terrainOcclusionFrame.value.w = 0; return false; }
      if (drawnFor === ground) { uniforms.terrainOcclusionFrame.value.w = 1; return false; }
      material.uniforms.ground.value = ground; material.uniforms.frame.value.set(bounds.minX, bounds.minZ, bounds.size, 0);
      const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear;
      renderer.setRenderTarget(target); renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous); renderer.autoClear = autoClear;
      uniforms.terrainOcclusionFrame.value.set(bounds.minX, bounds.minZ, 1 / bounds.size, 1);
      drawnFor = ground;
      return true;
    },
    setEnabled(value) { enabled = value; if (!value) uniforms.terrainOcclusionFrame.value.w = 0; },
    get active() { return uniforms.terrainOcclusionFrame.value.w > 0; },
    /** The map's texels (R: the open share of the sky, 0–255): for tools and checks. */
    read() { const data = new Uint8Array(resolution * resolution * 4); renderer.readRenderTargetPixels(target, 0, 0, resolution, resolution, data); return data; },
  };
}
