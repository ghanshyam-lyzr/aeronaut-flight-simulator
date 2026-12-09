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
  jettrainer: [[0, 0.12, 5.8]],
  interceptor: [[-0.6, 0, 8.3], [0.6, 0, 8.3]],
  airliner: [[-4.85, -2.05, -2.6], [4.85, -2.05, -2.6]],
  regional: [[-2.45, 0.65, 10.6], [2.45, 0.65, 10.6]],
  widebody: [[-9, -1.8, -3.5], [9, -1.8, -3.5]],
});

/**
 * Wingtip vapour: in a hard pull the low pressure in each wingtip vortex condenses into a thin white trail that streams
 * from the tip and vanishes within seconds. It needs load (g), speed and moist air; overcast air is the most humid.
 */
export const VAPOUR = Object.freeze({ fromG: 2.4, fullG: 4.2, minSpeed: 45, life: 2.4, width: 0.45, spread: 0.5,
  humidity: Object.freeze({ clear: 0.65, golden: 0.85, overcast: 1 }) });

/** How strongly the wingtips trail vapour at load `g`, airspeed `speed` (m/s) in `weather`. */
export function vapourStrength(g, speed, weather = 'clear') {
  const t = Math.min(1, Math.max(0, (g - VAPOUR.fromG) / (VAPOUR.fullG - VAPOUR.fromG)));
  const fast = Math.min(1, Math.max(0, (speed - VAPOUR.minSpeed) / 25));
  return t * t * (3 - 2 * t) * fast * (VAPOUR.humidity[weather] ?? VAPOUR.humidity.clear);
}

/**
 * The two wingtips of a fixed-wing model, in its own frame: the mesh vertices farthest out on each side. Read once per
 * aircraft, so every model, present and future, trails from its real tips.
 */
export function wingtips(model) {
  const inverse = new THREE.Matrix4(), matrix = new THREE.Matrix4(), v = new THREE.Vector3();
  // Per side: the outermost x so far and the sum of the vertices within 5 cm of it (the tip's middle, not one corner).
  const sides = [{ sign: -1, x: Infinity, sum: new THREE.Vector3(), n: 0 }, { sign: 1, x: Infinity, sum: new THREE.Vector3(), n: 0 }];
  model.updateMatrixWorld(true); inverse.copy(model.matrixWorld).invert();
  model.traverse(object => {
    const positions = object.isMesh && object.visible !== false ? object.geometry?.attributes?.position : null;
    if (!positions) return;
    matrix.multiplyMatrices(inverse, object.matrixWorld);
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      for (const side of sides) {
        const out = -side.sign * v.x; // smaller is farther out
        if (out < side.x - 0.05) { side.x = out; side.sum.copy(v); side.n = 1; }
        else if (out <= side.x + 0.05) { side.sum.add(v); side.n++; if (out < side.x) side.x = out; }
      }
    }
  });
  return sides.every(side => side.n) ? sides.map(side => side.sum.divideScalar(side.n).toArray()) : [];
}

/** How strongly a trail forms at altitude `y` (m) with engine `spool` (0–1): none below the contrail level. */
export function contrailStrength(y, spool = 1) {
  const t = Math.min(1, Math.max(0, (y - CONTRAIL.from) / (CONTRAIL.full - CONTRAIL.from)));
  return t * t * (3 - 2 * t) * (0.35 + 0.65 * Math.min(1, Math.max(0, spool)));
}

// Slots 0–1 are engine contrails, 2–3 wingtip vapour.
const MAX_SAMPLES = Math.ceil(CONTRAIL.life / CONTRAIL.sample) + 1, MAX_TRAILS = 4, VAPOUR_SLOT = 2;

const vertexShader = /* glsl */`
  attribute vec3 trailTangent;
  attribute vec4 trailPoint; // birth time, strength, side (-1 or 1), kind (0 contrail, 1 wingtip vapour)
  uniform float now, life, width, spread, vapourLife, vapourWidth, vapourSpread;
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
    bool vapour = trailPoint.w > .5;
    centre += across * trailPoint.z * (vapour ? vapourWidth + vapourSpread * age : width + spread * age) * .5;
    vec4 mvPosition = viewMatrix * vec4(centre, 1.);
    gl_Position = projectionMatrix * mvPosition;
    // Condensation needs a moment behind the engine; then the trail thins out over its life.
    float t = age / (vapour ? vapourLife : life);
    vAlpha = trailPoint.y * smoothstep(0., vapour ? .02 : .06, age) * pow(max(1. - t, 0.), vapour ? 2. : 1.6);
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
  const positions = new Float32Array(vertices * 3), tangents = new Float32Array(vertices * 3), samples = new Float32Array(vertices * 4);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const tangent = new THREE.BufferAttribute(tangents, 3).setUsage(THREE.DynamicDrawUsage);
  const sample = new THREE.BufferAttribute(samples, 4).setUsage(THREE.DynamicDrawUsage);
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
      vapourLife: { value: VAPOUR.life }, vapourWidth: { value: VAPOUR.width }, vapourSpread: { value: VAPOUR.spread },
      wind: { value: new THREE.Vector3() }, trailColor: { value: new THREE.Color(0xf4f6f8) },
    }]),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  scene.add(mesh);

  // Newest first: each trail's points as { p: Vector3, time, strength }.
  let trails = [], lastSample = -Infinity, lastTime = 0, enabled = true, typeId = null, tips = [], weather = 'clear', vapour = 0;
  const point = new THREE.Vector3(), dir = new THREE.Vector3();

  function rebuild() {
    const used = trails.length;
    for (let t = 0; t < used; t++) {
      const trail = trails[t];
      // An unused slot below a used one draws nothing.
      if (!trail?.length) { samples.fill(0, t * MAX_SAMPLES * 2 * 4, (t + 1) * MAX_SAMPLES * 2 * 4); continue; }
      for (let i = 0; i < MAX_SAMPLES; i++) write(t, i);
    }
    for (const a of [position, tangent, sample]) { a.clearUpdateRanges(); a.needsUpdate = true; }
    geometry.setDrawRange(0, used * (MAX_SAMPLES - 1) * 6);
  }

  /** Writes point `i` of trail `t` (both ribbon edges). */
  function write(t, i) {
    const trail = trails[t], s = trail[Math.min(i, trail.length - 1)];
    // Tangent along the trail; past its end the last point repeats and the segment collapses.
    const a = trail[Math.max(0, Math.min(i - 1, trail.length - 1))].p, b = trail[Math.min(i + 1, trail.length - 1)].p;
    dir.subVectors(a, b); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    for (const side of [-1, 1]) {
      const v = ((t * MAX_SAMPLES + i) * 2 + (side > 0 ? 1 : 0)) * 3;
      positions[v] = s.p.x; positions[v + 1] = s.p.y; positions[v + 2] = s.p.z;
      tangents[v] = dir.x; tangents[v + 1] = dir.y; tangents[v + 2] = dir.z;
      const w = ((t * MAX_SAMPLES + i) * 2 + (side > 0 ? 1 : 0)) * 4;
      samples[w] = s.time; samples[w + 1] = i < trail.length ? s.strength : 0; samples[w + 2] = side; samples[w + 3] = t >= VAPOUR_SLOT ? 1 : 0;
    }
  }

  /** Between samples the newest point of each forming trail rides on its engine or wingtip, so no trail lags behind. */
  function follow(t, p, now) {
    const trail = trails[t];
    if (!trail?.length || trail[0].strength <= 0.005) return;
    trail[0].p.copy(p); trail[0].time = now;
    write(t, 0); if (trail.length > 1) write(t, 1);
    const first = t * MAX_SAMPLES * 2, count = Math.min(2, trail.length) * 2;
    position.addUpdateRange(first * 3, count * 3); tangent.addUpdateRange(first * 3, count * 3); sample.addUpdateRange(first * 4, count * 4);
    position.needsUpdate = tangent.needsUpdate = sample.needsUpdate = true;
  }

  function clear() { trails = []; lastSample = -Infinity; vapour = 0; geometry.setDrawRange(0, 0); mesh.visible = false; }

  /** Adds a point to trail `slot`; a trail that stopped forming starts again without a streak back to where it stopped. */
  function extend(slot, p, now, strength) {
    const trail = trails[slot] ??= [];
    if (trail[0] && now - trail[0].time > CONTRAIL.sample * 1.5) trail.unshift({ p: p.clone(), time: now, strength: 0 });
    trail.unshift({ p: p.clone(), time: now, strength });
    if (trail.length > MAX_SAMPLES) trail.length = MAX_SAMPLES;
  }

  /**
   * Adds a sample when due and ages the trails. `state` is the flight state, `type` its fleet type, `model` the posed
   * aircraft group and `active` whether the flight is running (paused flights neither sample nor age).
   */
  function update(state, type, model, active = true) {
    const now = state.flightTime;
    if (now < lastTime || type.id !== typeId) { clear(); tips = type.flight.rotorcraft ? [] : wingtips(model); }
    lastTime = now; typeId = type.id;
    material.uniforms.now.value = now;
    if (state.windVelocity) material.uniforms.wind.value.copy(state.windVelocity);
    const exhausts = EXHAUSTS[type.id] ?? [];
    if (enabled && active && !state.crashed && now - lastSample >= CONTRAIL.sample) {
      lastSample = now;
      const strength = state.grounded || !exhausts.length ? 0 : contrailStrength(state.position.y, state.spool ?? state.throttle);
      vapour = state.grounded || !tips.length ? 0 : vapourStrength(state.gForce ?? 1, state.airspeed ?? state.speed ?? 0, weather);
      const live = slot => trails[slot]?.[0]?.strength > 0.005;
      const trailing = strength > 0.005 || live(0) || live(1), steaming = vapour > 0.005 || live(VAPOUR_SLOT) || live(VAPOUR_SLOT + 1);
      if (trailing || steaming) {
        model.updateMatrixWorld();
        if (trailing) exhausts.forEach((exhaust, i) => extend(i, point.fromArray(exhaust).applyMatrix4(model.matrixWorld), now, strength));
        if (steaming) tips.forEach((tip, i) => extend(VAPOUR_SLOT + i, point.fromArray(tip).applyMatrix4(model.matrixWorld), now, vapour));
        rebuild();
      }
    } else if (enabled && active && !state.crashed && trails.some(trail => trail?.[0]?.strength > 0.005)) {
      model.updateMatrixWorld();
      exhausts.forEach((exhaust, i) => follow(i, point.fromArray(exhaust).applyMatrix4(model.matrixWorld), now));
      tips.forEach((tip, i) => follow(VAPOUR_SLOT + i, point.fromArray(tip).applyMatrix4(model.matrixWorld), now));
    }
    // Visible while any point is young enough to show.
    mesh.visible = enabled && trails.some((trail, t) => trail?.some(s => s.strength > 0.005 && now - s.time < (t >= VAPOUR_SLOT ? VAPOUR.life : CONTRAIL.life)));
  }

  function setEnabled(value) { enabled = value; if (!value) clear(); }
  /** The weather preset: humid air trails wingtip vapour more readily. */
  function setWeather(value) { weather = value; }
  return { mesh, update, clear, setEnabled, setWeather, get active() { return mesh.visible; }, get vapour() { return vapour; } };
}
