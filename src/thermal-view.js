// Seeing the air (src/atmosphere.js): raptors circle in every thermal, as they do over sunny slopes, and in a sailplane
// (or with T) each thermal shows as a faint shimmering column of rising air from the ground to its cloud's base, the
// "thermal helper" of gliding simulators. Its own scene group; the atmosphere and the flight model are only read.
import * as THREE from 'three';

/** How far thermals are drawn (m), how many at most, and the raptors circling in each. */
export const THERMAL_VIEW = Object.freeze({ range: 11000, max: 6, birds: 3, birdSpan: 4.5, birdSpeed: 13 });
/** Types that show the columns by default: those that live on thermals. */
export const SOARING_TYPES = Object.freeze(['glider', 'motorglider']);

const COLUMN_VERTEX = `
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz; vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const COLUMN_FRAGMENT = `
  uniform float uTime; uniform float uStrength; uniform float uOpacity;
  varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
  void main() {
    // Thin vertical streaks drifting upwards, broken into rising puffs, fading at the ground and the cloud base.
    float streak = pow(0.5 + 0.5 * sin(vUv.x * 160.0 + sin(vUv.y * 9.0 - uTime * 0.7) * 2.4), 5.0);
    float puffs = 0.45 + 0.55 * (0.5 + 0.5 * sin(vUv.y * 26.0 - uTime * (0.6 + uStrength * 0.25) + vUv.x * 50.0));
    float ends = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
    vec3 view = normalize(cameraPosition - vWorld);
    float edge = 0.25 + 0.75 * (1.0 - abs(dot(vNormal, view)));
    float dist = length(cameraPosition.xz - vWorld.xz);
    float far = 1.0 - smoothstep(5000.0, 11000.0, dist);
    float alpha = uOpacity * (0.045 + 0.36 * streak) * puffs * ends * edge * far * clamp(uStrength / 3.0, 0.4, 1.3);
    gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.92), vec3(0.85, 0.95, 0.7), 0.25), alpha);
  }`;

function birdGeometry(span) {
  // A soaring raptor: two swept, slightly raised wings and a tail, drawn from both sides.
  const h = span / 2, g = new THREE.BufferGeometry();
  const v = [
    0, 0, -0.35, -h, 0.35, 0.25, 0, 0, 0.35,
    0, 0, -0.35, 0, 0, 0.35, h, 0.35, 0.25,
    0, 0, 0.2, -0.35, 0, 1.0, 0.35, 0, 1.0,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

export function createThermalView(scene, { atmosphere, groundAt = () => 0 }) {
  const group = new THREE.Group();
  group.name = 'thermals';
  scene.add(group);
  const columns = [], material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: 2.6 }, uOpacity: { value: 1 } },
    vertexShader: COLUMN_VERTEX, fragmentShader: COLUMN_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.NormalBlending, fog: false,
  });
  const cylinder = new THREE.CylinderGeometry(1, 1.25, 1, 56, 1, true).translate(0, 0.5, 0);
  for (let i = 0; i < THERMAL_VIEW.max; i++) {
    const mesh = new THREE.Mesh(cylinder, material.clone());
    mesh.visible = false; mesh.renderOrder = 2; mesh.frustumCulled = false;
    group.add(mesh); columns.push(mesh);
  }
  const birds = new THREE.InstancedMesh(birdGeometry(THERMAL_VIEW.birdSpan), new THREE.MeshBasicMaterial({ color: 0x2a2520, side: THREE.DoubleSide }), THERMAL_VIEW.max * THERMAL_VIEW.birds);
  birds.count = 0; birds.frustumCulled = false;
  group.add(birds);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let time = 0;
  const view = { helpers: null, shown: 0, birds: 0, nearest: null };

  /** Shows (true), hides (false) or returns to automatic (null: shown in sailplanes) the thermal columns. */
  function setHelpers(on) { view.helpers = on; return view.helpers; }

  function update(dt, camera, type) {
    time += dt;
    const helpers = view.helpers ?? SOARING_TYPES.includes(type?.id);
    const marks = atmosphere.enabled ? atmosphere.thermalMarks() : [];
    const near = marks.map(t => ({ ...t, d: Math.hypot(t.x - camera.position.x, t.z - camera.position.z) }))
      .filter(t => t.d < THERMAL_VIEW.range).sort((a, b) => a.d - b.d).slice(0, THERMAL_VIEW.max);
    let b = 0;
    columns.forEach((mesh, i) => {
      const t = near[i];
      mesh.visible = !!t && helpers;
      if (!t) return;
      const ground = groundAt(t.x, t.z), top = t.base ?? ground + 2000;
      if (mesh.visible) {
        mesh.position.set(t.x, ground, t.z);
        mesh.scale.set(t.radius, Math.max(50, top - ground), t.radius);
        mesh.material.uniforms.uTime.value = time + i * 7.3;
        mesh.material.uniforms.uStrength.value = t.strength;
      }
      // Raptors circle in the core at staggered heights, banked into the turn.
      for (let k = 0; k < THERMAL_VIEW.birds; k++, b++) {
        const r = t.radius * (0.3 + 0.18 * k), w = THERMAL_VIEW.birdSpeed / r, a = time * w + k * 2.1 + i;
        const y = Math.min(top - 80, ground + 260 + (k * 170 + i * 53) % 520 + 60 * Math.sin(time * 0.05 + k));
        p.set(t.x + Math.cos(a) * r, y, t.z + Math.sin(a) * r);
        e.set(0.05, -a - Math.PI, -0.45); q.setFromEuler(e);
        m.compose(p, q, one); birds.setMatrixAt(b, m);
      }
    });
    birds.count = b; birds.instanceMatrix.needsUpdate = true;
    view.shown = columns.filter(c => c.visible).length; view.birds = b; view.nearest = near[0] ? { x: near[0].x, z: near[0].z, distance: near[0].d } : null;
  }

  return { group, update, setHelpers, snapshot: () => ({ helpers: view.helpers, shown: view.shown, birds: view.birds, nearest: view.nearest }) };
}
