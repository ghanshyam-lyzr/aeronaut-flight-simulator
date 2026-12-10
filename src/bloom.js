import * as THREE from 'three';
import { createAutoExposure, exposureGlsl } from './exposure.js';

/**
 * Bloom: light that is brighter than the screen can show spills over its edges, as in a camera or an eye. The scene
 * draws into a linear, high-dynamic-range target instead of the screen; whatever is brighter than a threshold — the
 * sun, its glint on the water, runway and town lights at night, landing lights, sunlit snow at its brightest — is
 * blurred down a chain of ever smaller copies and back up, and added over the image before the ACES tone mapping
 * that the renderer would otherwise have done on the screen. The same view is metered for the eye's exposure
 * (exposure.js), which scales the image before the tone mapping too. Balanced and High; Performance draws straight to the
 * screen as before.
 */

export const BLOOM = Object.freeze({
  /**
   * Linear brightness (before exposure) where bloom starts — low at night, so lights glow, high by day, so only the
   * sun and its glints do, never sunlit paint — the knee that softens its onset, and its strength.
   */
  threshold: Object.freeze({ night: .9, day: 3.6 }), knee: .6, strength: .45,
  /** Mip levels of the blur chain (each half the last), and the spread of the upsampling tent (texels). */
  levels: 6, radius: 1,
  /** Multisampling of the HDR target, per quality (the screen's own antialiasing does not apply to a target). */
  samples: Object.freeze({ high: 4, medium: 2 }),
});

/** The share of a colour's brightness `l` that blooms, with a soft knee: 0 below threshold − knee, l − threshold well above. */
export function bloomAmount(l, { threshold = BLOOM.threshold.day, knee = BLOOM.knee } = {}) {
  const soft = Math.min(Math.max(l - threshold + knee, 0), 2 * knee);
  return Math.max(soft * soft / (4 * knee + 1e-5), l - threshold, 0);
}

const quadVertex = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
// The first step down: only what is bright enough, with the soft knee (bloomAmount), and a 4-tap box.
const prefilterFragment = /* glsl */`
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold, knee;
  varying vec2 vUv;
  vec3 bright(vec3 c) {
    float l = max(c.r, max(c.g, c.b));
    float soft = clamp(l - threshold + knee, 0., 2. * knee);
    float amount = max(soft * soft / (4. * knee + 1e-5), l - threshold);
    return c * max(amount, 0.) / max(l, 1e-4);
  }
  void main() {
    vec3 c = bright(texture2D(source, vUv + texel * vec2(-.5, -.5)).rgb) + bright(texture2D(source, vUv + texel * vec2(.5, -.5)).rgb)
      + bright(texture2D(source, vUv + texel * vec2(-.5, .5)).rgb) + bright(texture2D(source, vUv + texel * vec2(.5, .5)).rgb);
    // Fireflies (a single sun pixel) are kept from swamping the chain.
    gl_FragColor = vec4(min(c * .25, vec3(64.)), 1.);
  }
`;
const downFragment = /* glsl */`
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(source, vUv + texel * vec2(-1., -1.)).rgb + texture2D(source, vUv + texel * vec2(1., -1.)).rgb
      + texture2D(source, vUv + texel * vec2(-1., 1.)).rgb + texture2D(source, vUv + texel * vec2(1., 1.)).rgb;
    gl_FragColor = vec4(c * .25 * .5 + texture2D(source, vUv).rgb * .5, 1.);
  }
`;
// Back up: a 9-tap tent of the smaller level, added onto the larger one (additive blending).
const upFragment = /* glsl */`
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float radius;
  varying vec2 vUv;
  void main() {
    vec2 d = texel * radius;
    vec3 c = texture2D(source, vUv).rgb * 4.
      + (texture2D(source, vUv + vec2(d.x, 0.)).rgb + texture2D(source, vUv - vec2(d.x, 0.)).rgb + texture2D(source, vUv + vec2(0., d.y)).rgb + texture2D(source, vUv - vec2(0., d.y)).rgb) * 2.
      + texture2D(source, vUv + d).rgb + texture2D(source, vUv - d).rgb + texture2D(source, vUv + vec2(d.x, -d.y)).rgb + texture2D(source, vUv + vec2(-d.x, d.y)).rgb;
    gl_FragColor = vec4(c / 16., 1.);
  }
`;
// Onto the screen: the scene plus its bloom, then the renderer's tone mapping and output colour space.
// Onto the screen, scaled by the adapted eye (exposure.js) before the tone mapping.
const compositeFragment = /* glsl */`
  uniform sampler2D scene, bloom;
  uniform float strength;
  varying vec2 vUv;
  ${exposureGlsl}
  void main() {
    gl_FragColor = vec4((texture2D(scene, vUv).rgb + texture2D(bloom, vUv).rgb * strength) * exposureFactor(), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBloom(renderer) {
  const hdrOptions = { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false };
  const hdr = new THREE.WebGLRenderTarget(1, 1, { ...hdrOptions, samples: BLOOM.samples.high });
  hdr.texture.generateMipmaps = false;
  // The main view, not a side pass (the water's mirror): volumetric-clouds.js tells them apart by this.
  hdr.mainView = true;
  const mips = Array.from({ length: BLOOM.levels }, () => {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    t.texture.generateMipmaps = false; t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    return t;
  });
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const prefilter = pass(prefilterFragment, { source: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: BLOOM.threshold.day }, knee: { value: BLOOM.knee } });
  const down = pass(downFragment, { source: { value: null }, texel: { value: new THREE.Vector2() } });
  const up = pass(upFragment, { source: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: BLOOM.radius } }, { blending: THREE.AdditiveBlending, transparent: true });
  const exposure = createAutoExposure(renderer);
  const composite = pass(compositeFragment, { scene: { value: hdr.texture }, bloom: { value: mips[0].texture }, strength: { value: BLOOM.strength }, ...exposure.uniforms }, { toneMapped: true });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), composite), quadScene = new THREE.Scene(), quadCamera = new THREE.Camera();
  quad.frustumCulled = false; quadScene.add(quad);
  const size = new THREE.Vector2();
  let enabled = true, quality = 'high';

  function blit(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCamera);
  }
  function fit() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, Math.floor(size.x)), h = Math.max(1, Math.floor(size.y));
    if (hdr.width !== w || hdr.height !== h) hdr.setSize(w, h);
    mips.forEach((t, i) => { const s = 2 ** (i + 1), mw = Math.max(1, Math.floor(w / s)), mh = Math.max(1, Math.floor(h / s)); if (t.width !== mw || t.height !== mh) t.setSize(mw, mh); });
  }

  return {
    /** Draws `scene` from `camera` to the screen: through the bloom when it is on, straight otherwise. */
    render(scene, camera, dt = 0) {
      if (!enabled) { exposure.disable(); renderer.render(scene, camera); return; }
      fit();
      const autoClear = renderer.autoClear;
      renderer.setRenderTarget(hdr);
      renderer.render(scene, camera);
      renderer.autoClear = true;
      // The eye meters this frame and adapts by `dt` seconds.
      exposure.measure(hdr.texture, dt);
      prefilter.uniforms.source.value = hdr.texture; prefilter.uniforms.texel.value.set(1 / hdr.width, 1 / hdr.height);
      blit(prefilter, mips[0]);
      for (let i = 1; i < mips.length; i++) {
        down.uniforms.source.value = mips[i - 1].texture; down.uniforms.texel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
        blit(down, mips[i]);
      }
      renderer.autoClear = false;
      for (let i = mips.length - 2; i >= 0; i--) {
        up.uniforms.source.value = mips[i + 1].texture; up.uniforms.texel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height);
        blit(up, mips[i]);
      }
      renderer.autoClear = true;
      blit(composite, null);
      renderer.autoClear = autoClear;
    },
    /** Balanced and High bloom (High with more multisampling); Performance draws straight to the screen. */
    setQuality(value) {
      quality = value; enabled = value in BLOOM.samples;
      if (enabled && hdr.samples !== BLOOM.samples[value]) { hdr.samples = BLOOM.samples[value]; hdr.dispose(); }
    },
    /** How much daylight there is (time-of-day.js `day`, 0–1): sets where the bloom starts. */
    setDaylight(day) { prefilter.uniforms.threshold.value = THREE.MathUtils.lerp(BLOOM.threshold.night, BLOOM.threshold.day, Math.min(1, Math.max(0, day))); },
    /** Where the bloom starts now (linear brightness). */
    get threshold() { return prefilter.uniforms.threshold.value; },
    get enabled() { return enabled; },
    /** The eye's adapted average brightness and exposure factor (read back from the GPU: tools and tests only). */
    get exposure() { return enabled ? exposure.read() : { average: null, factor: 1 }; },
    /** Lets the eye measure afresh on the next frame (after a jump in time or place). */
    resetExposure() { exposure.reset(); },
    get quality() { return quality; },
    dispose() { hdr.dispose(); mips.forEach(t => t.dispose()); },
  };
}
