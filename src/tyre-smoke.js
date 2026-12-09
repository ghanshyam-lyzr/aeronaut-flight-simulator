import * as THREE from 'three';
import { touchdownClass } from './touchdown.js';
import { AIRPORTS, localCoordinates } from './airports.js';
import { groundHeight } from './terrain.js';
import { WATER_LEVEL } from './regions.js';

/**
 * Tyre smoke and skid dust at touchdown. Presentation only: it reads a touchdown record (src/touchdown.js) and the
 * aircraft's pose, and never changes the flight. Each touchdown releases a burst of soft puffs from the main gear,
 * more and bigger the faster and firmer the contact; they are carried a little way along, slow, rise, grow and fade.
 *
 * All puffs share one instanced draw of camera-facing quads, moved entirely in the vertex shader on the flight clock,
 * so a burst costs no per-frame JavaScript and freezes with the flight. The mesh is hidden whenever no puff is alive.
 */

export const SMOKE = Object.freeze({
  pool: 112,
  /** Puffs per touchdown, from a gentle slow contact to a firm fast one; Performance quality releases fewer. */
  puffs: Object.freeze({ min: 6, max: 26, low: 0.4 }),
  /** Seconds a puff lives, shortest to longest. */
  life: Object.freeze({ min: 1.3, max: 2.6 }),
  /** Ground speed (m/s) at which the tyre spin-up smoke is fullest. */
  fullSpeed: 55,
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * What the wheels or skids meet at (x, z): 'paved' on a hard runway (with its overrun and shoulders) or a paved field's
 * apron, 'water' below the lake level, otherwise 'soft' (grass, dirt and grass strips).
 */
export function contactSurface(x, z) {
  for (const airport of AIRPORTS) {
    if (airport.surface === 'grass' || Math.abs(x - airport.x) > airport.runwayLength || Math.abs(z - airport.z) > airport.runwayLength) continue;
    const { along, cross } = localCoordinates(airport, x, z), a = airport.apron;
    if (along > -60 && along < airport.runwayLength + 60 && Math.abs(cross) < airport.runwayWidth / 2 + 3) return 'paved';
    if (along > a.along[0] && along < a.along[1] && cross > a.cross[0] && cross < a.cross[1]) return 'paved';
  }
  return groundHeight(x, z) < WATER_LEVEL ? 'water' : 'soft';
}

/** Deterministic 0–1 sequence from a seed. */
function sequence(seed) {
  let s = (Math.floor(seed * 1e3) + 1) * 2654435761 >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * The burst for one touchdown: puffs in aircraft-local metres (x right, z aft) with their size, life, rise and the
 * share of ground speed they carry. Deterministic for the same record, type, quality and surface. Tyres smoke on
 * pavement; on grass and dirt the wheels throw up low, broad tan dust that hangs back; skids raise grey grit from
 * pavement and dust elsewhere; water takes spray.
 */
export function smokeBurst(touchdown, type, quality = 'high', surface = 'paved') {
  const kind = touchdownClass(type), skids = kind === 'skids';
  const maxSink = type.flight.maxTouchdownSink || 3;
  const severity = clamp((Number(touchdown?.sink) || 0) / maxSink, 0, 1);
  const speed = Math.max(0, Number(touchdown?.speed) || 0);
  const scale = clamp(type.cameraScale ?? 1, 0.5, 3);
  // Tyres smoke as they spin up, so speed matters most; skids raise dust from the impact alone.
  const strength = skids ? 0.25 + 0.75 * severity : clamp(0.15 + 0.6 * speed / SMOKE.fullSpeed + 0.35 * severity, 0, 1);
  let count = Math.round(SMOKE.puffs.min + (SMOKE.puffs.max - SMOKE.puffs.min) * strength);
  if (quality === 'low') count = Math.max(3, Math.round(count * SMOKE.puffs.low));
  const next = sequence((Number(touchdown?.time) || 0) + speed * 7 + severity * 13), track = 1.25 * scale, puffs = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    puffs.push({
      x: side * track * (0.8 + next() * 0.4) + (next() - 0.5) * 0.6 * scale,
      z: (0.3 + next() * 0.6) * scale,
      size: (1.2 + next() * 1.4) * scale * (0.7 + 0.5 * strength),
      grow: (2.2 + next() * 2.2) * scale * (0.6 + 0.6 * strength),
      life: SMOKE.life.min + (SMOKE.life.max - SMOKE.life.min) * (0.4 * next() + 0.6 * strength),
      rise: (0.5 + next() * 0.9) * (skids ? 0.6 : 1),
      carry: skids ? 0.05 : 0.3 + next() * 0.2,
      spread: (next() - 0.5) * 2.4,
      delay: next() * (skids ? 0.05 : 0.16),
      seed: next(),
    });
  }
  const look = surface === 'water' ? 'spray' : surface === 'soft' ? 'dust' : skids ? 'grit' : 'smoke';
  // Soft ground: the wheels throw dust low and wide rather than smoke rising off hot rubber, and it is not dragged along.
  if (look === 'dust' && !skids) for (const p of puffs) { p.size *= 1.15; p.grow *= 1.35; p.rise *= .45; p.carry *= .4; p.spread *= 1.5; }
  if (look === 'spray') for (const p of puffs) { p.rise *= .3; p.carry *= .6; }
  return { kind: skids || look !== 'smoke' ? 'dust' : 'smoke', look, surface, strength, puffs };
}

/**
 * Rotor downwash: a helicopter low over the ground blows a ring of dust (spray over water, grit off pavement) outward
 * from beneath its rotor, as long as it hovers there. Strongest within a rotor radius of the surface and gone by
 * `reach` radii; it scales with the lift the rotor is making. Released every `interval` seconds of flight time.
 */
export const DOWNWASH = Object.freeze({ interval: 0.12, reach: 4, full: 1.5, radius: 5.5, puffs: 8 });

/** Rotor radius (m) of a rotorcraft type, from its size. */
export const rotorRadius = type => DOWNWASH.radius * (type.cameraScale ?? 1);

/** 0–1: how hard the downwash strikes the surface `agl` metres below a rotor of `radius` making `power` (1 = hover). */
export function downwashStrength(agl, radius, power) {
  const t = clamp((agl - DOWNWASH.full * radius) / ((DOWNWASH.reach - DOWNWASH.full) * radius), 0, 1);
  return (1 - t * t * (3 - 2 * t)) * clamp(power, 0, 1.2) / 1.2;
}

/**
 * One release of downwash puffs around the point under the rotor: offsets (m, world x/z) from that point, outward
 * speed (m/s) and the usual size, growth, life and rise. Deterministic for the same inputs.
 */
export function downwashPuffs({ strength, radius, surface = 'soft', quality = 'high', time = 0 }) {
  let count = Math.round(DOWNWASH.puffs * strength);
  if (quality === 'low') count = Math.round(count * SMOKE.puffs.low);
  const next = sequence(time * 13.7 + radius), puffs = [], look = surface === 'water' ? 'spray' : surface === 'paved' ? 'grit' : 'dust';
  for (let i = 0; i < count; i++) {
    const angle = next() * Math.PI * 2, out = radius * (0.45 + next() * 0.6), speed = (16 + next() * 14) * (0.6 + 0.4 * strength);
    puffs.push({
      x: Math.cos(angle) * out, z: Math.sin(angle) * out, dx: Math.cos(angle) * speed, dz: Math.sin(angle) * speed,
      size: radius * (0.35 + next() * 0.25), grow: radius * (0.6 + next() * 0.6) * (0.6 + 0.4 * strength),
      life: 1 + next() * 0.9, rise: (look === 'spray' ? 0.6 : 0.35) + next() * 0.5, delay: next() * DOWNWASH.interval, seed: next(),
    });
  }
  return { look, strength, puffs };
}

/**
 * Skimming spray: a fixed-wing aircraft flying a few metres over the water whips a trail of white spray off the
 * surface behind it, thrown out to either side. Full within 1.5 m × its size of the water, gone by 6 m × its size, and
 * only at flying speed. Released every `interval` seconds of flight time.
 */
export const SKIM = Object.freeze({ interval: 0.1, full: 1.5, reach: 6, puffs: 6, slow: 15, fast: 40 });

/** 0–1: how much spray a fixed-wing type of size `scale` throws `agl` metres over the water at `speed` m/s. */
export function skimStrength(agl, scale, speed) {
  const t = clamp((agl - SKIM.full * scale) / ((SKIM.reach - SKIM.full) * scale), 0, 1);
  const s = clamp((speed - SKIM.slow) / (SKIM.fast - SKIM.slow), 0, 1);
  return (1 - t * t * (3 - 2 * t)) * s * s * (3 - 2 * s);
}

/**
 * One release of spray behind a skimming aircraft: offsets (m) `back` along its track and `side` across it, the
 * sideways throw (m/s) and the usual size, growth, life and rise. Deterministic for the same inputs.
 */
export function skimPuffs({ strength, scale, quality = 'high', time = 0 }) {
  let count = Math.round(SKIM.puffs * strength);
  if (quality === 'low') count = Math.round(count * SMOKE.puffs.low);
  const next = sequence(time * 11.3 + scale), puffs = [];
  for (let i = 0; i < count; i++) {
    const side = (i % 2 ? 1 : -1) * (0.2 + next() * 0.9) * 4 * scale;
    puffs.push({
      back: (1 + next() * 5) * scale, side, throw: Math.sign(side) * (3 + next() * 6) * (0.5 + 0.5 * strength),
      size: (1.2 + next() * 1.2) * scale, grow: (2.5 + next() * 2.5) * scale * (0.6 + 0.4 * strength),
      life: 0.9 + next() * 0.8, rise: 0.8 + next() * 0.8, carry: 0.1 + next() * 0.1, delay: next() * SKIM.interval, seed: next(),
    });
  }
  return { look: 'spray', strength, puffs };
}

const vertexShader = /* glsl */`
  attribute vec3 origin;
  attribute vec3 drift;
  attribute vec4 shape; // born, life, size, grow
  attribute vec2 extra; // rise, seed
  uniform float now;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vSeed;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    float age = now - shape.x, t = age / shape.y;
    // Outside its life a puff collapses to nothing and is clipped.
    float alive = step(0., age) * step(t, 1.);
    // Carried along, slowed by the air (1 - e^-3t over 3), rising and spreading.
    vec3 centre = origin + drift * (1. - exp(-3. * age)) / 3. + vec3(0., extra.x * age, 0.);
    float size = (shape.z + shape.w * sqrt(max(t, 0.))) * alive;
    vec4 mvPosition = modelViewMatrix * vec4(centre, 1.);
    mvPosition.xy += position.xy * size;
    gl_Position = projectionMatrix * mvPosition;
    vUv = position.xy;
    vSeed = extra.y;
    vAlpha = smoothstep(0., .03, t) * (1. - smoothstep(.25, 1., t)) * alive;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */`
  uniform vec3 smokeColor;
  uniform float opacity;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vSeed;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float r = length(vUv) * 2.;
    if (r > 1.) discard;
    // A lumpy edge, different for each puff, so the burst never looks like stamped discs.
    float a = atan(vUv.y, vUv.x);
    float edge = .78 + .14 * sin(a * 3. + vSeed * 40.) + .08 * sin(a * 7. - vSeed * 25.);
    float body = 1. - smoothstep(.25 * edge, edge, r);
    gl_FragColor = vec4(smokeColor * (.92 + .1 * vUv.y), body * vAlpha * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** Puff colour and opacity by look: tyre smoke, tan dust, grey grit off pavement, white spray. */
export const SMOKE_LOOK = Object.freeze({
  smoke: Object.freeze({ color: 0xd9d8d4, opacity: .7 }),
  dust: Object.freeze({ color: 0xb29d7c, opacity: .6 }),
  grit: Object.freeze({ color: 0xbdbab3, opacity: .5 }),
  spray: Object.freeze({ color: 0xf2f5f5, opacity: .6 }),
});
const SMOKE_COLOR = Object.fromEntries(Object.entries(SMOKE_LOOK).map(([look, { color }]) => [look, new THREE.Color(color)]));

export function createTyreSmoke(scene) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attribute = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE.pool * size), size);
    a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a;
  };
  const origin = attribute('origin', 3), drift = attribute('drift', 3), shape = attribute('shape', 4), extra = attribute('extra', 2);
  // Every puff starts long dead.
  for (let i = 0; i < SMOKE.pool; i++) shape.setXYZW(i, -1e6, 1, 0, 0);
  geometry.instanceCount = SMOKE.pool;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { now: { value: 0 }, smokeColor: { value: SMOKE_COLOR.smoke.clone() }, opacity: { value: .7 } }]),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  scene.add(mesh);
  let cursor = 0, until = -Infinity, last = 0, look = null, lastWash = -Infinity, wash = 0, lastSkim = -Infinity, skimming = 0;
  const track = new THREE.Vector3(), across = new THREE.Vector3();
  const right = new THREE.Vector3(), back = new THREE.Vector3(), point = new THREE.Vector3();

  /**
   * Releases the burst for one touchdown. `state` is the flight state at contact, `heightAt` the ground height and
   * `velocity` the ground velocity (m/s) the puffs are carried along with.
   */
  function emit(touchdown, type, state, heightAt, velocity, quality) {
    const burst = smokeBurst(touchdown, type, quality, contactSurface(state.position.x, state.position.z)), now = state.flightTime;
    look = burst.look;
    right.set(1, 0, 0).applyQuaternion(state.quaternion); right.y = 0; right.normalize();
    back.set(0, 0, 1).applyQuaternion(state.quaternion); back.y = 0; back.normalize();
    material.uniforms.smokeColor.value.copy(SMOKE_COLOR[burst.look]);
    material.uniforms.opacity.value = SMOKE_LOOK[burst.look].opacity;
    for (const p of burst.puffs) {
      const i = cursor; cursor = (cursor + 1) % SMOKE.pool;
      point.copy(state.position).addScaledVector(right, p.x).addScaledVector(back, p.z);
      // Runway decks stand ~0.7 m above the terrain height: keep puffs clear of the pavement there.
      point.y = heightAt(point.x, point.z) + p.size * .45 + (burst.surface === 'paved' ? .8 : .1);
      origin.setXYZ(i, point.x, point.y, point.z);
      drift.setXYZ(i, velocity.x * p.carry + right.x * p.spread, 0, velocity.z * p.carry + right.z * p.spread);
      shape.setXYZW(i, now + p.delay, p.life, p.size, p.grow);
      extra.setXY(i, p.rise, p.seed);
      until = Math.max(until, now + p.delay + p.life);
    }
    for (const a of [origin, drift, shape, extra]) a.needsUpdate = true;
    mesh.visible = true;
    return burst;
  }
  /**
   * Keeps a low-hovering rotorcraft's downwash going: call every frame the flight runs. Returns the current strength
   * (0 when none: a fixed-wing type, too high, or the rotor not lifting).
   */
  function downwash(state, type, heightAt, quality) {
    const now = state.flightTime;
    if (!type.flight.rotorcraft || state.crashed) return wash = 0;
    if (now - lastWash < DOWNWASH.interval && now >= lastWash) return wash;
    lastWash = now;
    const { x, z } = state.position, ground = heightAt(x, z), radius = rotorRadius(type);
    const agl = state.position.y - (type.groundClearance ?? type.flight.groundClearance ?? 1.6) - ground;
    const power = (state.rotorSpeed ?? 1) ** 2 * (state.spool ?? state.throttle ?? 0) / (type.flight.hoverCollective || 0.58);
    wash = downwashStrength(agl, radius, power);
    if (wash < 0.05) return wash;
    const release = downwashPuffs({ strength: wash, radius, surface: contactSurface(x, z), quality, time: now });
    look = release.look;
    material.uniforms.smokeColor.value.copy(SMOKE_COLOR[release.look]);
    material.uniforms.opacity.value = SMOKE_LOOK[release.look].opacity * (0.5 + 0.5 * wash);
    for (const p of release.puffs) {
      const i = cursor; cursor = (cursor + 1) % SMOKE.pool;
      // Clear of a runway deck (raised ~0.7 m above the terrain) so no puff is cut flat by the pavement.
      origin.setXYZ(i, x + p.x, ground + p.size * .5 + .8, z + p.z);
      drift.setXYZ(i, p.dx, 0, p.dz);
      shape.setXYZW(i, now + p.delay, p.life, p.size, p.grow);
      extra.setXY(i, p.rise, p.seed);
      until = Math.max(until, now + p.delay + p.life);
    }
    for (const a of [origin, drift, shape, extra]) a.needsUpdate = true;
    mesh.visible = true;
    return wash;
  }
  /**
   * Keeps spray coming off the water under a fixed-wing aircraft skimming low over it: call every frame the flight
   * runs. Returns the current strength (0 when none: a rotorcraft, over land, too high or too slow).
   */
  function skim(state, type, heightAt, quality) {
    const now = state.flightTime;
    if (type.flight.rotorcraft || state.crashed || state.grounded) return skimming = 0;
    if (now - lastSkim < SKIM.interval && now >= lastSkim) return skimming;
    lastSkim = now;
    const { x, z } = state.position, scale = clamp(type.cameraScale ?? 1, 0.5, 3);
    if (contactSurface(x, z) !== 'water') return skimming = 0;
    const water = heightAt(x, z), v = state.velocity;
    const speed = Math.hypot(v?.x ?? 0, v?.z ?? 0);
    const agl = state.position.y - (type.groundClearance ?? type.flight.groundClearance ?? 1.6) - water;
    skimming = skimStrength(agl, scale, speed);
    if (skimming < 0.05 || speed < 1) return skimming;
    track.set(v.x / speed, 0, v.z / speed); across.set(-track.z, 0, track.x);
    const release = skimPuffs({ strength: skimming, scale, quality, time: now });
    look = release.look;
    material.uniforms.smokeColor.value.copy(SMOKE_COLOR.spray);
    material.uniforms.opacity.value = SMOKE_LOOK.spray.opacity * (0.55 + 0.45 * skimming);
    for (const p of release.puffs) {
      const i = cursor; cursor = (cursor + 1) % SMOKE.pool;
      origin.setXYZ(i, x - track.x * p.back + across.x * p.side, water + p.size * .4, z - track.z * p.back + across.z * p.side);
      drift.setXYZ(i, v.x * p.carry + across.x * p.throw, 0, v.z * p.carry + across.z * p.throw);
      shape.setXYZW(i, now + p.delay, p.life, p.size, p.grow);
      extra.setXY(i, p.rise, p.seed);
      until = Math.max(until, now + p.delay + p.life);
    }
    for (const a of [origin, drift, shape, extra]) a.needsUpdate = true;
    mesh.visible = true;
    return skimming;
  }
  /** Advances the puffs to flight time `now`; hides the draw once the last one has gone. */
  function update(now) {
    // The flight clock only runs backwards when a new flight starts.
    if (now < last) clear();
    last = now; material.uniforms.now.value = now;
    mesh.visible = now < until;
  }
  /** Clears every puff (a reset, a new aircraft or a runway start). */
  function clear() {
    for (let i = 0; i < SMOKE.pool; i++) shape.setXYZW(i, -1e6, 1, 0, 0);
    shape.needsUpdate = true; until = -Infinity; mesh.visible = false; lastWash = -Infinity; wash = 0; lastSkim = -Infinity; skimming = 0;
  }
  return { mesh, emit, downwash, update, clear, get active() { return mesh.visible; }, get look() { return look; }, get downwashStrength() { return wash; }, skim, get skimStrength() { return skimming; } };
}
