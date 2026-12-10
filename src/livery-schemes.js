import * as THREE from 'three';

/**
 * Airline-style paint schemes painted straight onto an airframe's body paint: a coloured belly, a cheatline that sweeps
 * up towards the tail, a pinstripe beside it, a painted fin, wingtips and an anti-glare nose. No textures or UVs: every
 * vertex of the body paint carries where it sits on the airframe (`livery` attribute: u along the fuselage from nose 0
 * to tail 1, h its height from the fuselage centreline, -1 at the belly and +1 at the roof, r its distance from the
 * centreline in fuselage half-widths, s in wing semispans), baked once from the fuselage profile a builder leaves in
 * `userData.fuselage` ({ z0, z1, at(z) → { y, top, bottom, w } }). A few lines of fragment shader turn those into
 * crisp, antialiased bands. Colours follow the paint roles: slot 1 is the accent paint, slot 2 the stripe paint, slot 3
 * a fixed dark ink, so the hangar's themes repaint the scheme too.
 */
export const LIVERY_INK = '#18222c';
const OFF = 99;

/**
 * Each band: `color` slot (1 accent, 2 stripe, 3 ink). belly: below `level` (+ `rise` at the tail), from `from` aft.
 * cheat: a band `half` wide around `level`, rising `rise` and widening by `grow` towards the tail; line: a pinstripe
 * `offset` from the cheatline's centre. tail: above `above` and aft of `from`. tips: outboard of `from` semispans.
 * nose: forward of `to` and above `above` (the anti-glare panel).
 */
export const LIVERY_SCHEMES = Object.freeze({
  // Long-haul flag carrier: deep belly, a cheatline that sweeps up into a fully painted tail.
  sweep: { belly: { color: 1, level: -0.18, rise: 1.15, from: 0.05 }, cheat: { color: 2, level: -0.1, half: 0.045, rise: 1.15, grow: 0.6 },
    line: { color: 2, offset: 0.13, half: 0.02 }, tail: { color: 1, above: 0.3, from: 0.86 }, tips: { color: 1, from: 0.9 }, nose: { color: 3, to: 0.03, above: 0.25 } },
  // Regional: a broad window-line band and a painted tail with a stripe; light belly.
  band: { cheat: { color: 1, level: 0.08, half: 0.2, rise: 0.25, grow: 0.5 }, line: { color: 2, offset: -0.3, half: 0.035 },
    tail: { color: 1, above: 0.7, from: 0.8 }, tips: { color: 2, from: 0.92 }, nose: { color: 3, to: 0.03, above: 0.3 } },
  // Business jet: a dark lower fuselage that kicks up aft, with a contrasting pinstripe along its edge.
  executive: { belly: { color: 1, level: -0.08, rise: 0.5, from: 0.03 }, cheat: { color: 2, level: 0.0, half: 0.035, rise: 0.5, grow: 0 },
    tail: { color: 1, above: 0.85, from: 0.82 }, tips: { color: 1, from: 0.93 }, nose: { color: 3, to: 0.03, above: 0.35 } },
  // Light aircraft: twin speed stripes along the side and coloured tips.
  sport: { cheat: { color: 1, level: -0.05, half: 0.1, rise: 0.4, grow: 0.8 }, line: { color: 2, offset: 0.2, half: 0.04 },
    tail: { color: 1, above: 0.9, from: 0.84 }, tips: { color: 1, from: 0.86 } },
  // Utility and cargo: high-visibility belly and tail, nothing fancy.
  workhorse: { belly: { color: 1, level: -0.45, rise: 0.15, from: 0.04 }, cheat: { color: 2, level: -0.3, half: 0.04, rise: 0.15, grow: 0 },
    tail: { color: 1, above: 0.75, from: 0.8 }, tips: { color: 1, from: 0.88 }, nose: { color: 3, to: 0.04, above: 0.3 } },
});

/** The scheme each type wears from the factory; types without a fuselage profile keep plain paint. */
export const FACTORY_LIVERIES = Object.freeze({
  airliner: 'sweep', widebody: 'sweep', regional: 'band', commuter: 'band', cargo: 'workhorse', jet: 'executive',
  twin: 'sport', trainer: 'sport', bush: 'workhorse', aerobatic: 'sport', warbird: 'sport', jettrainer: 'sport',
  amphibian: 'workhorse', glider: 'sport', tiltrotor: 'band',
  cityliner: 'sweep', canard: 'sport', utility: 'workhorse', transport: 'band', racer: 'sport', pushpull: 'sport',
  tandem: 'workhorse', motorglider: 'sport', biplane: 'sport',
});

/** A rival's scheme, the same for a callsign every race, so the field looks like aircraft from different operators. */
export function rivalScheme(callsign = '') {
  const ids = Object.keys(LIVERY_SCHEMES);
  let hash = 2166136261; for (const c of String(callsign)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  return ids[(Math.imul(hash, 2654435761) >>> 16) % ids.length];
}

const BANDS = ['belly', 'cheat', 'line', 'tail', 'tips', 'nose'];

/** The scheme as six vec4 uniforms (slot 0 switches a band off). */
export function liveryUniformValues(scheme = {}) {
  const b = scheme.belly, c = scheme.cheat, l = scheme.line, t = scheme.tail, w = scheme.tips, n = scheme.nose;
  return {
    belly: new THREE.Vector4(b?.color ?? 0, b?.level ?? 0, b?.rise ?? 0, b?.from ?? 0),
    cheat: new THREE.Vector4(c?.color ?? 0, c?.level ?? 0, c?.half ?? 0, c?.rise ?? 0),
    line: new THREE.Vector4(l?.color ?? 0, l?.offset ?? 0, l?.half ?? 0, c?.grow ?? 0),
    tail: new THREE.Vector4(t?.color ?? 0, t?.above ?? 1, t?.from ?? 1, 0.06),
    tips: new THREE.Vector4(w?.color ?? 0, w?.from ?? 1, 0, 0),
    nose: new THREE.Vector4(n?.color ?? 0, n?.to ?? 0, n?.above ?? 0, 0),
  };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The colour slot (0 = plain body paint) a point at livery coordinates (u, h, r, s) gets under `scheme`: the shader's
 * rule without the antialiasing, for tests and probes. Later bands paint over earlier ones, as in the shader.
 */
export function liverySlot(scheme, [u, h, r, s]) {
  if (r >= OFF) return 0;
  const v = liveryUniformValues(scheme), body = r < 1.18, aft = smooth(0.45, 1, u);
  let slot = 0;
  if (v.belly.x && body && h < v.belly.y + v.belly.z * aft && u > v.belly.w) slot = v.belly.x;
  const mid = v.cheat.y + v.cheat.w * aft, half = v.cheat.z * (1 + v.line.w * aft);
  if (v.cheat.x && body && Math.abs(h - mid) < half && u > 0.03) slot = v.cheat.x;
  if (v.line.x && body && Math.abs(h - (mid + v.line.y * (1 + v.line.w * aft))) < v.line.z && u > 0.03) slot = v.line.x;
  if (v.tail.x && h > v.tail.y && u > v.tail.z && s < v.tail.w) slot = v.tail.x;
  if (v.tips.x && s > v.tips.y) slot = v.tips.x;
  if (v.nose.x && body && u < v.nose.y && h > v.nose.z) slot = v.nose.x;
  return slot;
}

const VERTEX = /* glsl */`
attribute vec4 livery;
varying vec4 vLivery;`;
const FRAGMENT = /* glsl */`
varying vec4 vLivery;
uniform vec3 liveryColors[4];
uniform vec4 liveryBelly, liveryCheat, liveryLine, liveryTail, liveryTips, liveryNose;
// 1 inside (d > 0), 0 outside, blended over about a pixel so band edges stay crisp but never jagged.
float liveryEdge(float d) { return clamp(d / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0); }
vec3 liveryPick(vec3 c, float slot, float amount) {
  int i = int(slot + 0.5);
  return i == 1 ? mix(c, liveryColors[1], amount) : i == 2 ? mix(c, liveryColors[2], amount) : i == 3 ? mix(c, liveryColors[3], amount) : c;
}
vec3 liveryPaint(vec3 c) {
  float u = vLivery.x, h = vLivery.y, r = vLivery.z, s = vLivery.w;
  if (r > 90.0) return c;
  float body = 1.0 - smoothstep(1.1, 1.25, r), aft = smoothstep(0.45, 1.0, u);
  c = liveryPick(c, liveryBelly.x, body * liveryEdge(liveryBelly.y + liveryBelly.z * aft - h) * liveryEdge(u - liveryBelly.w));
  float mid = liveryCheat.y + liveryCheat.w * aft, band = liveryCheat.z * (1.0 + liveryLine.w * aft);
  c = liveryPick(c, liveryCheat.x, body * liveryEdge(band - abs(h - mid)) * liveryEdge(u - 0.03));
  c = liveryPick(c, liveryLine.x, body * liveryEdge(liveryLine.z - abs(h - (mid + liveryLine.y * (1.0 + liveryLine.w * aft)))) * liveryEdge(u - 0.03));
  c = liveryPick(c, liveryTail.x, liveryEdge(h - liveryTail.y) * liveryEdge(u - liveryTail.z) * liveryEdge(liveryTail.w - s));
  c = liveryPick(c, liveryTips.x, liveryEdge(s - liveryTips.y));
  c = liveryPick(c, liveryNose.x, body * liveryEdge(liveryNose.y - u) * liveryEdge(h - liveryNose.z));
  return c;
}`;

/** Finds the object whose space the fuselage profile is in (the first one carrying userData.fuselage). */
function profileOwner(root) {
  let owner = null;
  root.traverse(o => { if (!owner && o.userData?.fuselage) owner = o; });
  return owner;
}

const usesAny = (mesh, set) => Array.isArray(mesh.material) ? mesh.material.some(m => set.has(m)) : set.has(mesh.material);

/**
 * Bakes the `livery` attribute into every mesh painted with one of `materials` under `root`. Geometry shared between
 * meshes is cloned first so each copy carries its own coordinates. Returns the meshes, or [] without a profile.
 */
export function bakeLiveryCoordinates(root, materials) {
  const owner = profileOwner(root), set = new Set(materials);
  if (!owner || !set.size) return [];
  const { z0, z1, at } = owner.userData.fuselage;
  root.updateMatrixWorld(true);
  const toOwner = new THREE.Matrix4().copy(owner.matrixWorld).invert(), meshes = [], seen = new Set(), p = new THREE.Vector3();
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && usesAny(o, set)) meshes.push(o); });
  // Semispan from every painted vertex, so wingtips (s = 1) are where the paint really ends.
  let span = 0.5;
  const local = meshes.map(mesh => {
    if (seen.has(mesh.geometry)) mesh.geometry = mesh.geometry.clone();
    seen.add(mesh.geometry);
    const m = new THREE.Matrix4().multiplyMatrices(toOwner, mesh.matrixWorld), pos = mesh.geometry.attributes.position, out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m); out.set([p.x, p.y, p.z], i * 3); span = Math.max(span, Math.abs(p.x)); }
    return out;
  });
  meshes.forEach((mesh, k) => {
    const xyz = local[k], n = xyz.length / 3, data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2], st = at(Math.min(z1, Math.max(z0, z)));
      const above = y >= st.y, h = (y - st.y) / Math.max(1e-3, above ? st.top : st.bottom);
      data.set([(z - z0) / (z1 - z0), h, Math.abs(x) / Math.max(0.05, st.w), Math.abs(x) / span], i * 4);
    }
    mesh.geometry.setAttribute('livery', new THREE.BufferAttribute(data, 4));
  });
  return meshes;
}

/**
 * Paints `scheme` (a LIVERY_SCHEMES entry or name) on the model's body paint. Colour slots point at the model's own
 * accent and stripe materials' colours, so a theme that repaints those repaints the scheme. Returns a handle with the
 * baked meshes and `set(scheme)` to switch schemes live (null for plain paint).
 */
export function applyLivery(model, scheme) {
  const body = model.paint?.materials?.body ?? [];
  const meshes = bakeLiveryCoordinates(model.group, body);
  if (!meshes.length) return null;
  const role = name => model.paint.materials[name]?.[0]?.color;
  const uniforms = {
    liveryColors: { value: [new THREE.Color(), role('accent') ?? new THREE.Color(LIVERY_INK), role('stripe') ?? role('accent') ?? new THREE.Color(LIVERY_INK), new THREE.Color(LIVERY_INK)] },
  };
  for (const band of BANDS) uniforms[`livery${band[0].toUpperCase()}${band.slice(1)}`] = { value: new THREE.Vector4() };
  const set = next => {
    const resolved = typeof next === 'string' ? LIVERY_SCHEMES[next] : next;
    const values = liveryUniformValues(resolved ?? {});
    for (const band of BANDS) uniforms[`livery${band[0].toUpperCase()}${band.slice(1)}`].value.copy(values[band]);
    handle.scheme = resolved ? (typeof next === 'string' ? next : 'custom') : null; handle.spec = resolved ?? null;
  };
  for (const material of body) {
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey?.call(material) ?? '';
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = VERTEX + '\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLivery = livery;');
      shader.fragmentShader = FRAGMENT + '\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = liveryPaint(diffuseColor.rgb);');
    };
    material.customProgramCacheKey = () => `livery|${key}`;
    material.userData.livery = uniforms;
    material.needsUpdate = true;
  }
  const handle = { meshes, uniforms, scheme: null, spec: null, set, slotAt: (mesh, i) => liverySlot(handle.spec ?? {}, mesh.geometry.attributes.livery.array.subarray(i * 4, i * 4 + 4)) };
  set(scheme);
  return handle;
}
