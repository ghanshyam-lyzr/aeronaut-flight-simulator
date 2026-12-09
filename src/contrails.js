import * as THREE from 'three';

/**
 * Contrails: high up, the jets draw long white trails from their engines. A trail forms a few metres behind the
 * exhaust, widens and softens as it ages, drifts with the wind and fades out. Below the contrail level nothing forms,
 * so an approach or a valley flight never trails. Presentation only: it reads the flight and never changes it.
 *
 * Each engine's trail is a camera-facing ribbon through points sampled every SAMPLE seconds of flight time. All trails
 * share one draw; the ribbon geometry is rewritten only when a sample is added (ten times a second), and ageing,
 * widening, drift and fading happen in the vertex shader. Performance quality draws none.
 */

/** Altitude band (m) where trails begin to form and where they are full, life (s) and sampling interval (s). */
export const CONTRAIL = Object.freeze({ from: 3000, full: 3900, life: 36, sample: 0.1, width: 2.4, spread: 0.75 });
/** Engine exhausts in each jet's model frame (metres; x right, y up, z aft). Other aircraft draw no contrails. */
export const EXHAUSTS = Object.freeze({
  jet: [[-1.62, 0.66, 5.4], [1.62, 0.66, 5.4]],
  fighter: [[0, 0.1, 7.6]],
  interceptor: [[-0.6, 0, 8.3], [0.6, 0, 8.3]],
  airliner: [[-4.85, -2.05, -2.6], [4.85, -2.05, -2.6]],
  regional: [[-2.45, 0.65, 10.6], [2.45, 0.65, 10.6]],
  widebody: [[-9, -1.8, -3.5], [9, -1.8, -3.5]],
});

/** How strongly a trail forms at altitude `y` (m) with engine `spool` (0–1): none below the contrail level. */
export function contrailStrength(y, spool = 1) {
  const t = Math.min(1, Math.max(0, (y - CONTRAIL.from) / (CONTRAIL.full - CONTRAIL.from)));
  return t * t * (3 - 2 * t) * (0.35 + 0.65 * Math.min(1, Math.max(0, spool)));
}

const MAX_SAMPLES = Math.ceil(CONTRAIL.life / CONTRAIL.sample) + 1, MAX_TRAILS = 2;

const vertexShader = /* glsl */`
  attribute vec3 trailTangent;
  attribute vec3 trailPoint; // birth time, strength, side (-1 or 1)
  uniform float now, life, width, spread;
  uniform vec3 wind;
  varying float vAlpha;
  varying float vAcross;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    float age = max(now - trailPoint.x, 0.);
    vec3 centre = position + wind * age;
    vec3 toEye = normalize(cameraPosition - centre);
    vec3 across = cross(trailTangent, toEye);
    across = length(across) > 1e-4 ? normalize(across) : vec3(1., 0., 0.);
    centre += across * trailPoint.z * (width + spread * age) * .5;
    vec4 mvPosition = viewMatrix * vec4(centre, 1.);
    gl_Position = projectionMatrix * mvPosition;
    // Condensation needs a moment behind the engine; then the trail thins out over its life.
    float t = age / life;
    vAlpha = trailPoint.y * smoothstep(0., .06, age) * pow(max(1. - t, 0.), 1.6);
    vAcross = trailPoint.z;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */`
  uniform vec3 trailColor;
  varying float vAlpha;
  varying float vAcross;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float edge = 1. - vAcross * vAcross;
    gl_FragColor = vec4(trailColor, vAlpha * edge * .9);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function createContrails(scene) {
  const vertices = MAX_TRAILS * MAX_SAMPLES * 2;
  const positions = new Float32Array(vertices * 3), tangents = new Float32Array(vertices * 3), samples = new Float32Array(vertices * 3);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const tangent = new THREE.BufferAttribute(tangents, 3).setUsage(THREE.DynamicDrawUsage);
  const sample = new THREE.BufferAttribute(samples, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position); geometry.setAttribute('trailTangent', tangent); geometry.setAttribute('trailPoint', sample);
  // Two triangles between each pair of consecutive samples of a trail.
  const index = [];
  for (let trail = 0; trail < MAX_TRAILS; trail++) for (let i = 0; i < MAX_SAMPLES - 1; i++) {
    const a = (trail * MAX_SAMPLES + i) * 2, b = a + 2;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      now: { value: 0 }, life: { value: CONTRAIL.life }, width: { value: CONTRAIL.width }, spread: { value: CONTRAIL.spread },
      wind: { value: new THREE.Vector3() }, trailColor: { value: new THREE.Color(0xf4f6f8) },
    }]),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  scene.add(mesh);

  // Newest first: each trail's points as { p: Vector3, time, strength }.
  let trails = [], lastSample = -Infinity, lastTime = 0, enabled = true, typeId = null;
  const point = new THREE.Vector3(), dir = new THREE.Vector3();

  function rebuild() {
    let used = 0;
    trails.forEach((trail, t) => {
      for (let i = 0; i < MAX_SAMPLES; i++) {
        const s = trail[Math.min(i, trail.length - 1)];
        // Tangent along the trail; past its end the last point repeats and the segment collapses.
        const a = trail[Math.max(0, Math.min(i - 1, trail.length - 1))].p, b = trail[Math.min(i + 1, trail.length - 1)].p;
        dir.subVectors(a, b); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
        for (const side of [-1, 1]) {
          const v = ((t * MAX_SAMPLES + i) * 2 + (side > 0 ? 1 : 0)) * 3;
          positions[v] = s.p.x; positions[v + 1] = s.p.y; positions[v + 2] = s.p.z;
          tangents[v] = dir.x; tangents[v + 1] = dir.y; tangents[v + 2] = dir.z;
          samples[v] = s.time; samples[v + 1] = i < trail.length ? s.strength : 0; samples[v + 2] = side;
        }
      }
      used = Math.max(used, t + 1);
    });
    position.needsUpdate = tangent.needsUpdate = sample.needsUpdate = true;
    geometry.setDrawRange(0, used * (MAX_SAMPLES - 1) * 6);
  }

  function clear() { trails = []; lastSample = -Infinity; geometry.setDrawRange(0, 0); mesh.visible = false; }

  /**
   * Adds a sample when due and ages the trails. `state` is the flight state, `type` its fleet type, `model` the posed
   * aircraft group and `active` whether the flight is running (paused flights neither sample nor age).
   */
  function update(state, type, model, active = true) {
    const now = state.flightTime;
    if (now < lastTime || type.id !== typeId) clear();
    lastTime = now; typeId = type.id;
    material.uniforms.now.value = now;
    if (state.windVelocity) material.uniforms.wind.value.copy(state.windVelocity);
    const exhausts = EXHAUSTS[type.id];
    if (enabled && exhausts && active && !state.crashed && now - lastSample >= CONTRAIL.sample) {
      lastSample = now;
      const strength = state.grounded ? 0 : contrailStrength(state.position.y, state.spool ?? state.throttle);
      const forming = strength > 0.005 || trails.some(trail => trail[0]?.strength > 0.005);
      if (forming) {
        model.updateMatrixWorld();
        exhausts.forEach((exhaust, i) => {
          point.fromArray(exhaust).applyMatrix4(model.matrixWorld);
          const trail = trails[i] ??= [];
          trail.unshift({ p: point.clone(), time: now, strength });
          if (trail.length > MAX_SAMPLES) trail.length = MAX_SAMPLES;
        });
        rebuild();
      }
    }
    // Visible while any point is young enough to show.
    mesh.visible = enabled && trails.some(trail => trail.some(s => s.strength > 0.005 && now - s.time < CONTRAIL.life));
  }

  function setEnabled(value) { enabled = value; if (!value) clear(); }
  return { mesh, update, clear, setEnabled, get active() { return mesh.visible; } };
}
