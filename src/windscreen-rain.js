import * as THREE from 'three';

/**
 * Rain on the windscreen: in the cockpit view under an overcast sky, drops bead on the glass, and at speed the airflow
 * stretches them and drives them up and out across it. Presentation only.
 *
 * One quad hangs in front of the camera, just beyond every cockpit part (DISTANCE), sized to fill the view. It is
 * depth-tested, so the panel, frames and pillars hide the drops behind them and only the view through the glass gets
 * wet. The drops are drawn in the fragment shader: two layers of cells, each with at most one drop that forms, sits or
 * slides, and fades. Hidden outside the cockpit view, in dry weather and on Performance quality.
 */

/** Metres ahead of the eye: past the cockpit geometry, nearer than anything outside. */
export const DISTANCE = 6;
/** Airspeed (m/s) at which the airflow fully stretches and drives the drops. */
export const FULL_FLOW = 70;

/** 0–1: how strongly the airflow moves the drops at `airspeed` m/s. */
export const flowStrength = airspeed => Math.min(1, Math.max(0, (airspeed - 8) / (FULL_FLOW - 8)));

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const fragmentShader = /* glsl */`
  uniform float time, flow, aspect, wetness;
  uniform vec3 tint;
  varying vec2 vUv;
  float rainHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // One layer: returns (drop cover, highlight).
  vec2 rainLayer(vec2 uv, float cells, float seed) {
    // The airflow runs up the glass and spreads out from the nose.
    vec2 dir = normalize(vec2((uv.x - .5) * 1.6, 1.));
    vec2 p = vec2(uv.x * aspect, uv.y) * cells;
    // Moving drops slide along the flow: scroll the cells with them.
    p -= vec2(dir.x * aspect, dir.y) * time * flow * (1.6 + seed);
    vec2 id = floor(p), f = fract(p) - .5;
    float h = rainHash(id + seed), h2 = rainHash(id + seed + 7.31), h3 = rainHash(id + seed + 3.17);
    if (h3 < .45) return vec2(0.);
    // Each drop forms, sits a while and evaporates or is blown off, at its own pace.
    float life = fract(time * (.06 + .1 * h2) * (1. + flow * 3.) + h);
    float fade = smoothstep(0., .12, life) * (1. - smoothstep(.7, 1., life));
    vec2 d = f - (vec2(h, h2) - .5) * .5;
    float along = dot(d, dir), across = dot(d, vec2(-dir.y, dir.x));
    float r = .06 + .08 * h3;
    float stretch = 1. + flow * (1.6 + 2. * h);
    float dist = length(vec2(along / stretch, across));
    float drop = (1. - smoothstep(r * .7, r, dist)) * fade;
    // A bright crescent on the upper side where the drop catches the sky.
    float shine = drop * smoothstep(.2, .9, -across / r * .5 - along / (r * stretch) * .8 + .3);
    return vec2(drop, shine);
  }
  void main() {
    vec2 a = rainLayer(vUv, 7., 0.), b = rainLayer(vUv, 13., 19.7);
    float cover = max(a.x, b.x * .8), shine = max(a.y, b.y * .8);
    float alpha = (cover * .26 + shine * .32) * wetness;
    if (alpha < .003) discard;
    gl_FragColor = vec4(mix(tint * .78, vec3(1.), shine), alpha);
    #include <colorspace_fragment>
  }
`;

export function createWindscreenRain(camera) {
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, flow: { value: 0 }, aspect: { value: 1 }, wetness: { value: 0 }, tint: { value: new THREE.Color(0xc8d2d6) } },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.position.set(0, 0, -DISTANCE); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.visible = false;
  camera.add(mesh);
  return {
    mesh,
    /**
     * Shows the rain when `on` (cockpit view, wet weather, not Performance) and moves it on: `time` in seconds,
     * `airspeed` in m/s, `wetness` 0–1, and the camera's current field of view and aspect.
     */
    update({ on, time, airspeed = 0, wetness = 1 }) {
      mesh.visible = on && wetness > 0;
      if (!mesh.visible) return;
      const height = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 1.02;
      mesh.scale.set(height * camera.aspect, height, 1);
      material.uniforms.aspect.value = camera.aspect;
      material.uniforms.time.value = time;
      material.uniforms.flow.value = flowStrength(airspeed);
      material.uniforms.wetness.value = wetness;
    },
    get active() { return mesh.visible; },
  };
}
