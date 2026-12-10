import * as THREE from 'three';

/**
 * What a crash looks like from outside. On land: a fireball, flames licking over the wreck for half a minute, a black
 * smoke column that climbs and leans with the wind, and debris that tumbles out along the impact and comes to rest.
 * On water: a white spray plume and a little steam, debris that settles on the surface. Two point-sprite systems
 * (additive fire, alpha smoke) and one instanced debris mesh: three draws, all reused between crashes.
 * `update(dt, state)` arms itself on the frame state.crashed turns true and clears when a new flight starts.
 */
export const CRASH = Object.freeze({
  smoke: 260, fire: 140, debris: 26,
  burn: 30,          // seconds the wreck burns (fire and fresh smoke taper off over the last third)
  water: 10.2,       // terrain at or below this height is water (src/flight.js)
  gravity: 9.81,
});

const SPRITE = {
  vertexShader: `attribute float size; attribute float alpha; attribute vec3 tint; varying float vAlpha; varying vec3 vTint;
    uniform float scale; void main() { vAlpha = alpha; vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vAlpha; varying vec3 vTint; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p);
    if (r > 1.0) discard; gl_FragColor = vec4(vTint, vAlpha * (1.0 - r) * (1.0 - r)); }`,
};

function particles(count, additive) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['size', 1], ['alpha', 1], ['tint', 3]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
  const material = new THREE.ShaderMaterial({ ...SPRITE, uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const points = new THREE.Points(geometry, material); points.frustumCulled = false; points.visible = false;
  const pool = Array.from({ length: count }, () => ({ live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), age: 0, life: 1, size: 1, grow: 0, color: new THREE.Color() }));
  return { points, pool, next: 0 };
}

export function createCrashEffects(scene, heightAt = () => 0) {
  const smoke = particles(CRASH.smoke, false), fire = particles(CRASH.fire, true);
  const debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 'hsl(210, 8%, 30%)', roughness: 0.7, metalness: 0.4 }), CRASH.debris);
  debrisMesh.name = 'crash debris'; debrisMesh.visible = false; debrisMesh.castShadow = true; debrisMesh.frustumCulled = false;
  smoke.points.name = 'crash smoke'; fire.points.name = 'crash fire';
  scene.add(smoke.points, fire.points, debrisMesh);
  const debris = Array.from({ length: CRASH.debris }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), spin: new THREE.Vector3(), size: new THREE.Vector3(), rest: false }));
  const wreck = new THREE.Vector3(), wind = new THREE.Vector3(), matrix = new THREE.Matrix4(), q = new THREE.Quaternion();
  let active = false, time = 0, onWater = false, scale = 1, smokeDebt = 0, fireDebt = 0, random = Math.random;

  const groundAt = (x, z) => Math.max(CRASH.water - 0.2, heightAt(x, z) ?? 0);
  function emit(system, set) {
    const item = system.pool[system.next]; system.next = (system.next + 1) % system.pool.length;
    item.live = true; item.age = 0; set(item); return item;
  }
  function puff(at, burst = false) {
    return emit(smoke, s => {
      s.p.copy(at).add(new THREE.Vector3((random() - 0.5) * 4 * scale, random() * scale, (random() - 0.5) * 4 * scale));
      s.v.set((random() - 0.5) * 2, (burst ? 6 : 4) + random() * 3, (random() - 0.5) * 2);
      s.life = 9 + random() * 7; s.size = (onWater ? 5 : 3.5) * scale; s.grow = (onWater ? 1.6 : 2.4) * scale;
      const shade = onWater ? 0.85 + random() * 0.1 : 0.07 + random() * 0.08; s.color.setRGB(shade, shade, shade * (onWater ? 1.03 : 1));
    });
  }
  function flame(at, burst = false) {
    return emit(fire, f => {
      const spread = burst ? 1 : 0.5;
      f.p.copy(at).add(new THREE.Vector3((random() - 0.5) * 5 * scale * spread, random() * 0.6, (random() - 0.5) * 7 * scale * spread));
      f.v.set((random() - 0.5) * (burst ? 14 : 1.5), (burst ? 6 : 2.5) + random() * 3, (random() - 0.5) * (burst ? 14 : 1.5));
      f.life = burst ? 0.9 + random() * 0.6 : 0.5 + random() * 0.7; f.size = (burst ? 9 : 3.6) * scale * (0.6 + random() * 0.6); f.grow = -f.size * 0.6;
      f.color.setHSL(0.06 + random() * 0.05, 1, 0.55);
    });
  }

  /** Starts the effects for an aircraft that has just crashed at `state.position`, moving at `state.velocity`. */
  function trigger(state, size = 1) {
    clear(); active = true; time = 0; scale = THREE.MathUtils.clamp(size, 0.6, 4);
    wreck.copy(state.position); wreck.y = groundAt(wreck.x, wreck.z);
    onWater = (heightAt(wreck.x, wreck.z) ?? 0) <= CRASH.water;
    smoke.points.visible = fire.points.visible = debrisMesh.visible = true;
    const velocity = state.velocity ?? new THREE.Vector3();
    for (let i = 0; i < (onWater ? 60 : 36); i++) puff(wreck, true);
    if (!onWater) for (let i = 0; i < 60; i++) flame(wreck, true);
    debris.forEach((d, i) => {
      d.p.copy(wreck).add(new THREE.Vector3((random() - 0.5) * 3 * scale, 0.5 + random(), (random() - 0.5) * 3 * scale));
      d.v.copy(velocity).multiplyScalar(0.25 + random() * 0.25).add(new THREE.Vector3((random() - 0.5) * 16, 6 + random() * 12, (random() - 0.5) * 16));
      d.r.set(random() * 6, random() * 6, random() * 6); d.spin.set((random() - 0.5) * 12, (random() - 0.5) * 12, (random() - 0.5) * 12);
      const s = (0.25 + random() * (i < 4 ? 1.6 : 0.7)) * scale; d.size.set(s, s * (0.1 + random() * 0.3), s * (0.4 + random()));
      d.rest = false;
    });
  }
  function clear() {
    active = false;
    for (const system of [smoke, fire]) { system.pool.forEach(p => { p.live = false; }); system.points.visible = false; }
    debrisMesh.visible = false;
  }
  function draw(system) {
    const g = system.points.geometry, pos = g.attributes.position.array, size = g.attributes.size.array, alpha = g.attributes.alpha.array, tint = g.attributes.tint.array;
    system.pool.forEach((p, i) => {
      const k = p.live ? p.age / p.life : 1, fade = p.live ? Math.min(1, p.age * 4) * (1 - k) : 0;
      pos.set([p.p.x, p.p.y, p.p.z], i * 3); size[i] = p.live ? Math.max(0, p.size + p.grow * p.age) : 0;
      alpha[i] = system === fire ? fade : fade * (onWater ? 0.55 : 0.8); tint.set([p.color.r, p.color.g, p.color.b], i * 3);
    });
    for (const name of ['position', 'size', 'alpha', 'tint']) g.attributes[name].needsUpdate = true;
  }

  return {
    get active() { return active; },
    get onWater() { return onWater; },
    smoke: smoke.points, fire: fire.points, debris: debrisMesh,
    /** Live particle counts and how many debris pieces have come to rest, for tests and probes. */
    get counts() { return { smoke: smoke.pool.filter(p => p.live).length, fire: fire.pool.filter(p => p.live).length, resting: debris.filter(d => d.rest).length }; },
    debrisPositions() { return debris.map(d => d.p.clone()); },
    trigger, clear,
    /** Moves the burning wreck (the fire and fresh smoke) to where the main wreckage slid to (src/airframe-breakup.js). */
    follow(position) { if (active && position) { wreck.x = position.x; wreck.z = position.z; wreck.y = groundAt(wreck.x, wreck.z); } },
    /** Pixels per metre at unit distance (viewport height / (2 tan(fov / 2))), so particle sizes are in metres. */
    setScale(value) { smoke.points.material.uniforms.scale.value = fire.points.material.uniforms.scale.value = value; },
    /** Advances the effects; arms on a fresh crash and clears for a new flight. `size` scales them to the airframe. */
    update(dt, state = {}, { size = 1, seed } = {}) {
      if (seed) random = seed;
      if (state.crashed && !active && time === 0) trigger(state, size);
      if (!state.crashed && (active || time > 0)) { clear(); time = 0; return; }
      if (!active || !(dt > 0)) return;
      time += dt;
      wind.set(state.windVelocity?.x ?? 0, 0, state.windVelocity?.z ?? 0);
      const burning = time < CRASH.burn ? 1 - THREE.MathUtils.smoothstep(time, CRASH.burn * 0.66, CRASH.burn) : 0;
      smokeDebt += dt * (onWater ? (time < 4 ? 6 : 0) : 16 * burning + 2);
      fireDebt += dt * (onWater ? 0 : 70 * burning);
      for (; smokeDebt >= 1; smokeDebt--) puff(wreck);
      for (; fireDebt >= 1; fireDebt--) flame(wreck);
      for (const system of [smoke, fire]) for (const p of system.pool) if (p.live) {
        p.age += dt; if (p.age >= p.life) { p.live = false; continue; }
        // Smoke rises, slows and drifts downwind; flames rise fast and die young.
        p.v.y *= Math.exp(-(system === smoke ? 0.18 : 0.6) * dt);
        p.v.x += (wind.x - p.v.x) * Math.min(1, dt * 0.4); p.v.z += (wind.z - p.v.z) * Math.min(1, dt * 0.4);
        p.p.addScaledVector(p.v, dt);
      }
      draw(smoke); draw(fire);
      debris.forEach((d, i) => {
        if (!d.rest) {
          d.v.y -= CRASH.gravity * dt; d.p.addScaledVector(d.v, dt);
          d.r.x += d.spin.x * dt; d.r.y += d.spin.y * dt; d.r.z += d.spin.z * dt;
          const floor = groundAt(d.p.x, d.p.z) + d.size.y / 2;
          if (d.p.y <= floor) {
            d.p.y = floor;
            // Bounce with heavy losses; on water the pieces stop where they splash.
            if (onWater || Math.abs(d.v.y) < 2.5) { d.rest = true; d.v.set(0, 0, 0); d.r.x = d.r.z = 0; }
            else { d.v.y *= -0.3; d.v.x *= 0.5; d.v.z *= 0.5; d.spin.multiplyScalar(0.5); }
          }
        }
        matrix.compose(d.p, q.setFromEuler(d.r), d.size); debrisMesh.setMatrixAt(i, matrix);
      });
      debrisMesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(smoke.points, fire.points, debrisMesh);
      for (const o of [smoke.points, fire.points, debrisMesh]) { o.geometry.dispose(); o.material.dispose(); }
    },
  };
}
