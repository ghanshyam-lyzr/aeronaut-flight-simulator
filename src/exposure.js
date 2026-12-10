import * as THREE from 'three';

/**
 * Eyes that adapt. Each frame the HDR view (bloom.js) is metered on the GPU — the average of its log brightness,
 * weighted towards the middle of the view as a camera meters — and the measure eases towards it over a second or
 * two, as eyes do. The composite then scales the image by how far that measure is from a daylight scene's, part of
 * the way only: night stays night but the moonlit valley, the towns and the instruments' world become readable;
 * flying into cloud or over sunlit snow the view steps down instead of washing out; walking out of a dark valley
 * into the sun, it glares a moment before settling. All on the GPU, nothing read back.
 */

export const EXPOSURE = Object.freeze({
  /** The average brightness of a typical clear afternoon view (linear), which keeps the exposure it had. */
  reference: .26,
  /** How much of the difference is made up (1 would make every scene equally bright) and the limits of the factor. */
  strength: .6, min: .55, max: 5,
  /** How fast the eye adapts, per second: brightening (to a darker scene) and darkening (to a brighter one). */
  toDark: .9, toLight: 2.2,
  /** The meter's grid, and how strongly it favours the middle of the view. */
  meter: 64, centre: 1.6,
});

/** The exposure factor for an adapted average brightness `average` (linear). */
export function exposureFor(average, { reference = EXPOSURE.reference, strength = EXPOSURE.strength, min = EXPOSURE.min, max = EXPOSURE.max } = {}) {
  return Math.min(max, Math.max(min, Math.pow(reference / Math.max(average, 1e-5), strength)));
}

/** One step of adaptation: the log average `from` easing towards `to` over `dt` seconds. */
export function adapt(from, to, dt, { toDark = EXPOSURE.toDark, toLight = EXPOSURE.toLight } = {}) {
  const rate = to < from ? toDark : toLight;
  return from + (to - from) * (1 - Math.exp(-Math.max(0, dt) * rate));
}

/** A number as a GLSL float literal (5 → 5.0). */
const f = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));

const quadVertex = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;
// The meter: log brightness, weighted towards the middle (the weight rides in green so the average can divide by it).
const meterFragment = /* glsl */`
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  float logLum(vec2 uv) { vec3 c = texture2D(source, uv).rgb; return log(max(dot(c, vec3(.2126, .7152, .0722)), 1e-4)); }
  void main() {
    float l = (logLum(vUv + texel * vec2(-.25, -.25)) + logLum(vUv + texel * vec2(.25, -.25)) + logLum(vUv + texel * vec2(-.25, .25)) + logLum(vUv + texel * vec2(.25, .25))) * .25;
    float w = 1. + ${f(EXPOSURE.centre)} * (1. - smoothstep(.15, .75, length(vUv - .5) * 1.6));
    gl_FragColor = vec4(l * w, w, 0., 1.);
  }
`;
// Four by four into one: sums of weighted log brightness and of weights.
const reduceFragment = /* glsl */`
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec2 sum = vec2(0.);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) sum += texture2D(source, vUv + (vec2(float(i), float(j)) - 1.5) * texel).rg;
    gl_FragColor = vec4(sum / 16., 0., 1.);
  }
`;
// The eye: the last adapted log average eased towards this frame's.
const adaptFragment = /* glsl */`
  uniform sampler2D measured, previous;
  uniform float dt, fresh;
  void main() {
    vec2 m = texture2D(measured, vec2(.5)).rg;
    float now = m.r / max(m.g, 1e-4), before = texture2D(previous, vec2(.5)).r;
    float rate = now < before ? ${f(EXPOSURE.toDark)} : ${f(EXPOSURE.toLight)};
    float eased = fresh > .5 ? now : before + (now - before) * (1. - exp(-dt * rate));
    gl_FragColor = vec4(eased, 0., 0., 1.);
  }
`;
/** GLSL for the composite: the factor to scale the HDR colour by, from the adapted log average. */
export const exposureGlsl = /* glsl */`
  uniform sampler2D adaptedLuminance;
  uniform float autoExposure;
  float exposureFactor() {
    if (autoExposure < .5) return 1.;
    float average = exp(texture2D(adaptedLuminance, vec2(.5)).r);
    return clamp(pow(${f(EXPOSURE.reference)} / max(average, 1e-5), ${f(EXPOSURE.strength)}), ${f(EXPOSURE.min)}, ${f(EXPOSURE.max)});
  }
`;

export function createAutoExposure(renderer) {
  const target = size => { const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.generateMipmaps = false; t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; return t; };
  const levels = [target(EXPOSURE.meter), target(16), target(4), target(1)];
  levels[0].texture.minFilter = levels[0].texture.magFilter = THREE.LinearFilter;
  const eyes = [target(1), target(1)];
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const meter = pass(meterFragment, { source: { value: null }, texel: { value: new THREE.Vector2() } });
  const reduce = pass(reduceFragment, { source: { value: null }, texel: { value: new THREE.Vector2() } });
  const adaptPass = pass(adaptFragment, { measured: { value: levels[3].texture }, previous: { value: null }, dt: { value: 0 }, fresh: { value: 1 } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), meter), scene = new THREE.Scene(), camera = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const uniforms = { adaptedLuminance: { value: eyes[0].texture }, autoExposure: { value: 0 } };
  let current = 0, fresh = true, last = null;
  function blit(material, to) { quad.material = material; renderer.setRenderTarget(to); renderer.render(scene, camera); }

  return {
    uniforms,
    /** Meters `hdr` (the HDR view's texture) and lets the eye adapt by `dt` seconds. Leaves the render target unset. */
    measure(hdr, dt) {
      meter.uniforms.source.value = hdr; meter.uniforms.texel.value.set(1 / EXPOSURE.meter, 1 / EXPOSURE.meter);
      blit(meter, levels[0]);
      for (let i = 1; i < levels.length; i++) {
        reduce.uniforms.source.value = levels[i - 1].texture; reduce.uniforms.texel.value.set(1 / levels[i - 1].width, 1 / levels[i - 1].height);
        blit(reduce, levels[i]);
      }
      const into = eyes[1 - current];
      adaptPass.uniforms.previous.value = eyes[current].texture; adaptPass.uniforms.dt.value = dt; adaptPass.uniforms.fresh.value = fresh ? 1 : 0;
      blit(adaptPass, into);
      current = 1 - current; fresh = false;
      uniforms.adaptedLuminance.value = into.texture; uniforms.autoExposure.value = 1;
    },
    /** Measures again from scratch next frame (a jump: a new flight, a new time of day). */
    reset() { fresh = true; },
    /** Exposure off: the composite shows the scene as it is. */
    disable() { uniforms.autoExposure.value = 0; fresh = true; },
    /** The adapted average brightness and the factor it gives, read back from the GPU: for tools and tests only. */
    read() {
      const data = new Uint16Array(4);
      renderer.readRenderTargetPixels(eyes[current], 0, 0, 1, 1, data);
      const average = Math.exp(THREE.DataUtils.fromHalfFloat(data[0]));
      last = { average, factor: exposureFor(average) };
      return last;
    },
  };
}
