import * as THREE from 'three';

/**
 * The night sky over the Alps: a deep blue dome that the day's sky fades into after sunset, a field of stars with the
 * Milky Way across it, and the full moon with its seas and its halo. All three hang just inside the camera's far plane
 * and follow the eye, so the mountains stand in front of them, and fade with the hour (time-of-day.js's `night`).
 * Stars fade towards the horizon, where the air is thick, and twinkle a little.
 */

export const STARS = Object.freeze({ count: 5200, band: .32 });
/** The night dome's colours (linear): the zenith and the horizon. */
export const NIGHT_SKY = Object.freeze({ zenith: [.004, .008, .022], horizon: [.018, .03, .055] });
/** The moon's apparent size (radians across, drawn larger than life as sims do) and its light. */
export const MOON = Object.freeze({ size: .045, color: 0x9fb6d9 });

function random(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// The galactic plane: a great circle tilted across the sky.
const GALAXY = new THREE.Vector3(.35, .62, -.7).normalize();

/** Star directions (unit vectors), brightness 0–1 and colour temperature 0–1; deterministic. */
export function starField(count = STARS.count, seed = 2718) {
  const rand = random(seed), dirs = new Float32Array(count * 3), light = new Float32Array(count * 2), d = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // A share of the stars crowds into the Milky Way's band; the rest are spread over the sphere.
    d.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    while (d.lengthSq() > 1 || d.lengthSq() < 1e-4) d.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    d.normalize();
    if (rand() < STARS.band) d.addScaledVector(GALAXY, -d.dot(GALAXY) * (.85 + rand() * .15)).normalize();
    dirs.set([d.x, d.y, d.z], i * 3);
    // Few bright stars, many faint ones.
    light[i * 2] = Math.pow(rand(), 3.2) * .8 + .2;
    light[i * 2 + 1] = rand();
  }
  return { dirs, light };
}

const domeVertex = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec3 world = cameraPosition + position * skyRadius;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;
const domeFragment = /* glsl */`
  uniform float night;
  uniform vec3 zenith, horizon, galaxy;
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    float up = max(vDir.y, 0.);
    vec3 colour = mix(horizon, zenith, pow(up, .45));
    // The Milky Way: a faint, mottled glow along the galactic plane.
    float band = exp(-pow(dot(vDir, galaxy) / .16, 2.));
    float mottled = noise(vDir * 9.) * .6 + noise(vDir * 23.) * .4;
    colour += vec3(.03, .033, .045) * band * smoothstep(.3, .8, mottled) * smoothstep(0., .25, up);
    gl_FragColor = vec4(colour, night);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const starVertex = /* glsl */`
  attribute vec2 light;
  uniform float night, time, pixelRatio;
  varying float vLight;
  varying vec3 vTint;
  void main() {
    vec3 dir = position;
    vec3 world = cameraPosition + dir * skyRadius;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
    // Thick air near the horizon dims them; a slow flicker makes them twinkle.
    float air = smoothstep(-.02, .25, dir.y);
    float twinkle = .8 + .2 * sin(time * (1.3 + light.y * 3.) + light.y * 40.);
    vLight = light.x * air * night * twinkle;
    vTint = mix(vec3(1., .82, .66), vec3(.74, .84, 1.), light.y);
    gl_PointSize = (1.4 + light.x * 3.) * pixelRatio;
    if (vLight < .01) gl_Position = vec4(2., 2., 2., 1.);
  }
`;
const starFragment = /* glsl */`
  varying float vLight;
  varying vec3 vTint;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float a = (1. - smoothstep(.2, 1., r)) * vLight;
    if (a < .004) discard;
    gl_FragColor = vec4(vTint * 2.2, min(1., a * 1.5));
    #include <colorspace_fragment>
  }
`;

const moonVertex = /* glsl */`
  uniform vec3 moonDirection;
  uniform float moonSize;
  varying vec2 vUv;
  void main() {
    vUv = position.xy;
    vec3 d = normalize(moonDirection);
    vec3 right = normalize(cross(abs(d.y) > .99 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), d)), up = cross(d, right);
    // The quad holds the disc and its halo.
    vec3 world = cameraPosition + (d + (right * position.x + up * position.y) * moonSize * 3.) * skyRadius;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;
const moonFragment = /* glsl */`
  uniform float moonLight, moonAir;
  uniform vec3 moonColor;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
  void main() {
    vec2 p = vUv * 3.;            // the disc has radius 1
    float r = length(p);
    float disc = 1. - smoothstep(.96, 1.02, r);
    // The maria: darker seas, and a little limb darkening.
    float seas = smoothstep(.45, .75, noise(p * 2.3 + 4.) * .65 + noise(p * 5.1) * .35);
    vec3 surface = vec3(1.05, 1.03, .98) * (1. - .32 * seas) * (1. - .25 * r * r);
    float halo = exp(-max(r - 1., 0.) * 2.2) * .22 * (1. - disc);
    vec3 colour = surface * disc + moonColor * halo;
    float alpha = max(disc, halo) * moonLight * moonAir;
    if (alpha < .003) discard;
    gl_FragColor = vec4(colour * 1.4, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The night sky, added to `scene`. Call `update(state, time, pixelRatio)` with time-of-day.js's state each frame. */
export function createNightSky(scene) {
  const group = new THREE.Group(); group.name = 'night-sky';
  const radius = { value: 50000 };
  // Every part sits at the far plane's 90% around the eye, whatever the camera.
  const define = shader => { shader.vertexShader = 'uniform float skyRadius;\n' + shader.vertexShader; };
  const common = { transparent: true, depthWrite: false, fog: false };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    ...common, side: THREE.BackSide, vertexShader: domeVertex, fragmentShader: domeFragment,
    uniforms: { skyRadius: radius, night: { value: 0 }, zenith: { value: new THREE.Color().setRGB(...NIGHT_SKY.zenith) }, horizon: { value: new THREE.Color().setRGB(...NIGHT_SKY.horizon) }, galaxy: { value: GALAXY } },
  }));
  dome.material.onBeforeCompile = define;

  const { dirs, light } = starField(), starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(dirs, 3)); starGeometry.setAttribute('light', new THREE.BufferAttribute(light, 2));
  const stars = new THREE.Points(starGeometry, new THREE.ShaderMaterial({
    ...common, blending: THREE.AdditiveBlending, vertexShader: starVertex, fragmentShader: starFragment,
    uniforms: { skyRadius: radius, night: { value: 0 }, time: { value: 0 }, pixelRatio: { value: 1 } },
  }));
  stars.material.onBeforeCompile = define;

  const moon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...common, vertexShader: moonVertex, fragmentShader: moonFragment,
    uniforms: { skyRadius: radius, moonDirection: { value: new THREE.Vector3(0, 1, 0) }, moonSize: { value: MOON.size }, moonLight: { value: 0 }, moonAir: { value: 1 }, moonColor: { value: new THREE.Color(MOON.color) } },
  }));
  moon.material.onBeforeCompile = define;

  // Behind everything else in the sky: the dome first, then the stars, then the moon, then the clouds.
  dome.renderOrder = -12; stars.renderOrder = -11; moon.renderOrder = -10;
  for (const part of [dome, stars, moon]) { part.frustumCulled = false; group.add(part); }
  dome.onBeforeRender = (_renderer, _scene, camera) => { radius.value = camera.far * .9; };
  group.visible = false;
  scene.add(group);

  return {
    group,
    update(state, time = 0, pixelRatio = 1) {
      const night = state.night;
      group.visible = night > .002 || state.moonElevation > -2;
      dome.material.uniforms.night.value = night;
      dome.visible = stars.visible = night > .002;
      stars.material.uniforms.night.value = night; stars.material.uniforms.time.value = time; stars.material.uniforms.pixelRatio.value = pixelRatio;
      moon.material.uniforms.moonDirection.value.copy(state.moon);
      // A pale disc by day, bright at night; it sinks into the haze at the horizon.
      moon.material.uniforms.moonLight.value = .18 + .82 * night;
      moon.material.uniforms.moonAir.value = THREE.MathUtils.smoothstep(state.moonElevation, -1, 6);
      moon.visible = state.moonElevation > -2;
    },
    get visible() { return group.visible; },
  };
}
