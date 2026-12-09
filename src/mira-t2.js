import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { swingDoor } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';

// High-detail Mira T2: an original four-seat high-wing trainer. Metres; nose towards -Z, y up, tail +Z. No downloaded
// assets: every surface is lofted or extruded here. Tyres meet the runway top (0.925 − groundClearance) exactly.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = {
  white: 'hsl(48, 22%, 93%)', blue: 'hsl(208, 62%, 33%)', lime: 'hsl(77, 70%, 52%)', glass: 'hsl(204, 40%, 16%)',
  metal: 'hsl(205, 10%, 70%)', rubber: 'hsl(210, 12%, 8%)', dark: 'hsl(210, 14%, 14%)', tips: 'hsl(48, 92%, 56%)',
};

// Fuselage stations: z, half width, top height, bottom depth, centre height, superellipse exponent (larger is boxier).
// A round cowl behind the spinner, a boxy cabin whose roof rises behind the windscreen, and a tail cone that sweeps up.
const HULL = [
  [-3.98, 0.2, 0.2, 0.2, -0.02, 2], [-3.86, 0.36, 0.35, 0.38, -0.02, 2.2], [-3.5, 0.49, 0.47, 0.52, 0, 2.6],
  [-2.95, 0.56, 0.55, 0.58, 0.03, 2.8], [-2.55, 0.6, 0.61, 0.6, 0.05, 3], [-2.0, 0.62, 0.76, 0.61, 0.07, 3.1],
  [-1.45, 0.63, 0.86, 0.6, 0.08, 3.2], [-0.2, 0.62, 0.86, 0.58, 0.08, 3.2], [0.45, 0.57, 0.77, 0.54, 0.1, 3],
  [1.3, 0.45, 0.6, 0.44, 0.16, 2.7], [2.4, 0.29, 0.42, 0.28, 0.26, 2.4], [3.4, 0.15, 0.26, 0.15, 0.34, 2.1],
  [3.98, 0.04, 0.09, 0.05, 0.38, 2],
];
function station(z) {
  let i = 0;
  while (i < HULL.length - 2 && z > HULL[i + 1][0]) i++;
  const a = HULL[i], b = HULL[i + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), s = u * u * (3 - 2 * u);
  return { w: mix(a[1], b[1], s), top: mix(a[2], b[2], s), bottom: mix(a[3], b[3], s), y: mix(a[4], b[4], s), n: mix(a[5], b[5], s) };
}
/** A point on the hull, `lift` metres proud of it. Angle 0 is the right side, π/2 the roof, π the left side, 3π/2 the belly. */
function hull(z, angle, lift = 0) {
  const st = station(z), c = Math.cos(angle), s = Math.sin(angle), e = 2 / st.n;
  return new THREE.Vector3(Math.sign(c) * Math.abs(c) ** e * (st.w + lift), st.y + Math.sign(s) * Math.abs(s) ** e * ((s >= 0 ? st.top : st.bottom) + lift), z);
}
export const MIRA = Object.freeze({ span: 11.3, wingY: 0.97, wingLE: -1.95, rootChord: 1.6, tipChord: 1.1, tailZ: 2.85, wheel: 0.3, noseWheel: 0.24 });

export function createMiraT2() {
  const type = aircraftType('trainer'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const physical = (color, roughness, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.18, side: THREE.DoubleSide, ...extra });
  const standard = (color, roughness, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const materials = {
    paint: physical(palette.white, 0.32), accent: physical(palette.blue, 0.3), stripe: physical(palette.lime, 0.34),
    glass: new THREE.MeshPhysicalMaterial({ color: palette.glass, roughness: 0.04, metalness: 0.6, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }),
    metal: standard(palette.metal, 0.28, 0.9), rubber: standard(palette.rubber, 0.9, 0), dark: standard(palette.dark, 0.55, 0.3),
    tips: standard(palette.tips, 0.45, 0.1), blades: standard(palette.dark, 0.42, 0.35),
    disc: new THREE.MeshBasicMaterial({ color: palette.dark, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  };
  const surfaces = { ailerons: [], elevators: [], rudder: [], flaps: [] };
  function part(geometry, material, parent = group, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function grid(rows, cols, vertex, flip = false) {
    const positions = new Float32Array((rows + 1) * (cols + 1) * 3), indices = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) positions.set(vertex(i / rows, j / cols).toArray(), (i * (cols + 1) + j) * 3);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + cols + 1;
      indices.push(...(flip ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(positions, 3)); g.setIndex(indices); g.computeVertexNormals(); return g;
  }
  /** A patch of hull skin between two stations and two angles, `lift` metres proud. */
  const skin = (z0, z1, a0, a1, lift, rows = 12, cols = 10) => grid(rows, cols, (u, v) => hull(mix(z0, z1, u), mix(a0, a1, v), lift), a0 > Math.PI / 2);
  function rod(a, b, radius, material = materials.metal, parent = group, flat = 1) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), geometry = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 10);
    geometry.scale(1, 1, flat);
    const m = part(geometry, material, parent);
    m.position.copy(start).add(end).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()); return m;
  }
  function ellipsoid(at, scale, material, parent = group, segments = [24, 14]) {
    const m = part(new THREE.SphereGeometry(1, ...segments), material, parent); m.position.set(...at); m.scale.set(...scale); return m;
  }

  // ── Fuselage: one smooth loft, the cowl inlets and exhaust, and a sweeping two-tone cheat line ──────────────────────
  part(grid(72, 44, (u, v) => hull(mix(HULL[0][0], HULL.at(-1)[0], u), v * Math.PI * 2)), materials.paint);
  for (const [a0, a1, mat] of [[-0.2, -0.07, materials.accent], [-0.29, -0.235, materials.stripe]]) {
    for (const side of [0, Math.PI]) {
      const [lo, hi] = side ? [Math.PI - a1, Math.PI - a0] : [a0, a1];
      part(skin(-3.45, 3.7, lo, hi, 0.006, 64, 2), mat);
    }
  }
  part(skin(-3.7, -2.75, Math.PI * 1.25, Math.PI * 1.75, 0.006, 10, 8), materials.accent); // belly of the cowl
  for (const side of [-1, 1]) {
    ellipsoid([side * 0.24, -0.12, -3.87], [0.12, 0.1, 0.03], materials.dark); // cooling-air inlets either side of the spinner
    rod([side * 0.28, -0.52, -2.95], [side * 0.3, -0.6, -2.62], 0.035, materials.metal); // exhaust stacks
  }
  ellipsoid([0, -0.6, -3.2], [0.16, 0.06, 0.28], materials.dark); // oil cooler scoop

  // ── Glazing: a curved windscreen, cabin and rear side windows, with dark frames ───────────────────────────────────
  part(skin(-2.42, -1.5, 0.62, Math.PI - 0.62, 0.012, 14, 18), materials.glass);
  part(skin(-1.52, -1.42, 0.08, Math.PI - 0.08, 0.016, 2, 20), materials.dark); // windscreen bow
  for (const [z0, z1] of [[-1.4, -0.45], [-0.32, 0.4]]) part(skin(z0, z1, 0.12, 0.62, 0.012, 10, 6), materials.glass); // right windows
  part(skin(-0.32, 0.4, Math.PI - 0.62, Math.PI - 0.12, 0.012, 10, 6), materials.glass); // left rear window
  for (const z of [-0.52, -0.38]) part(skin(z, z + 0.06, 0.05, Math.PI - 0.05, 0.016, 1, 20), materials.dark); // door posts

  // ── The left cabin door, hinged at its front edge over a dark doorway; it swings open when parked ───────────────────
  const D0 = -1.42, D1 = -0.6, DA0 = Math.PI - 0.62, DA1 = Math.PI + 0.5;
  part(skin(D0, D1, DA0, DA1, 0.004, 8, 10), materials.dark); // the doorway behind the shut door
  const hinge = hull(D0, Math.PI, 0.02), door = new THREE.Group(); door.name = 'cabin door'; door.position.copy(hinge); group.add(door);
  for (const [geometry, material] of [[skin(D0, D1, Math.PI - 0.06, DA1, 0.02, 8, 8), materials.paint], [skin(D0, D1, DA0, Math.PI - 0.06, 0.024, 8, 6), materials.glass],
    [skin(D0, D1, Math.PI + 0.07, Math.PI + 0.2, 0.026, 8, 2), materials.accent], [skin(D0, D1, Math.PI + 0.235, Math.PI + 0.29, 0.026, 8, 2), materials.stripe]]) {
    part(geometry.translate(-hinge.x, -hinge.y, -hinge.z), material, door);
  }
  const grip = hull(-0.72, Math.PI + 0.08, 0.05).sub(hinge); rod(grip.toArray(), grip.clone().setZ(grip.z + 0.1).toArray(), 0.015, materials.metal, door); // door handle

  // ── Wing and tail: NACA-section lifting surfaces lofted along their span, with flaps, ailerons, elevators and rudder ─
  function airfoil(u, chord, thick, camber) {
    const t = 5 * thick * chord * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4);
    const c = camber * chord * (u < 0.4 ? (2 * 0.4 * u - u * u) / 0.16 : ((1 - 0.8) + 2 * 0.4 * u - u * u) / 0.36);
    return [c, t];
  }
  function sectionPoint(spec, t, u, top) {
    const s = spec.section(t), [c, th] = airfoil(u, s.chord, spec.thick, spec.camber ?? 0), offset = c + (top ? th : -th);
    const p = new THREE.Vector3(s.x, s.y, s.z + s.chord * u);
    if (spec.vertical) p.x += offset; else p.y += offset;
    p.x *= spec.side ?? 1; return p;
  }
  function surfaceGeometry(spec, t0, t1, u0, u1, segments = 16, ring = 32) {
    const vertices = [], indices = [];
    for (let i = 0; i <= segments; i++) for (let j = 0; j <= ring; j++) {
      const a = j / ring * Math.PI * 2, u = u0 + (u1 - u0) * (1 - Math.cos(a)) * 0.5;
      vertices.push(...sectionPoint(spec, mix(t0, t1, i / segments), u, a <= Math.PI).toArray());
    }
    for (let i = 0; i < segments; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; indices.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const end of [0, segments]) {
      const base = vertices.length / 3;
      for (let j = 0; j < ring; j++) vertices.push(...vertices.slice((end * (ring + 1) + j) * 3, (end * (ring + 1) + j) * 3 + 3));
      for (let j = 1; j < ring - 1; j++) end ? indices.push(base, base + j + 1, base + j) : indices.push(base, base + j, base + j + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(indices); g.computeVertexNormals();
    // Mirroring flips winding: probe one upper-surface normal and turn the faces outward if needed.
    const probe = Math.floor(segments / 2) * (ring + 1) + Math.floor(ring / 4), n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, probe);
    if (n.dot(spec.vertical ? new THREE.Vector3(spec.side ?? 1, 0, 0) : new THREE.Vector3(0, 1, 0)) < 0) {
      const index = g.index.array; for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
      g.computeVertexNormals();
    }
    return g;
  }
  /** A lifting surface whose aft part between `hinge` and the trailing edge moves on named spans; the rest is fixed. */
  function liftingSurface(spec, movable, material, movingMaterial, hingeAt) {
    let edge = 0;
    part(surfaceGeometry(spec, 0, 1, 0, hingeAt, 24), material);
    for (const [, t0, t1] of movable) { if (t0 > edge) part(surfaceGeometry(spec, edge, t0, hingeAt, 1, 3), material); edge = t1; }
    if (edge < 1) part(surfaceGeometry(spec, edge, 1, hingeAt, 1, 3), material);
    for (const [name, t0, t1, side = 1] of movable) {
      const h0 = sectionPoint(spec, t0, hingeAt, true).add(sectionPoint(spec, t0, hingeAt, false)).multiplyScalar(0.5);
      const h1 = sectionPoint(spec, t1, hingeAt, true).add(sectionPoint(spec, t1, hingeAt, false)).multiplyScalar(0.5);
      const axis = h1.clone().sub(h0).normalize();
      if (spec.vertical ? axis.y < 0 : axis.x < 0) axis.negate();
      const pivot = new THREE.Group(); pivot.name = name; pivot.position.copy(h0); group.add(pivot);
      part(surfaceGeometry(spec, t0, t1, hingeAt + 0.006, 1, 8).translate(-h0.x, -h0.y, -h0.z), movingMaterial, pivot);
      surfaces[name === 'flap' ? 'flaps' : name === 'aileron' ? 'ailerons' : name === 'elevator' ? 'elevators' : 'rudder'].push({ pivot, axis, side, angle: 0 });
    }
  }
  const half = MIRA.span / 2;
  for (const side of [-1, 1]) {
    // Constant-chord inner panel, tapered outer panel with a straight leading edge and 1.7° dihedral.
    const wing = { thick: 0.12, camber: 0.02, side, section: t => {
      const chord = t < 0.45 ? MIRA.rootChord : mix(MIRA.rootChord, MIRA.tipChord, (t - 0.45) / 0.55);
      return { x: mix(0.1, half, t), y: MIRA.wingY + t * 0.17, z: MIRA.wingLE, chord };
    } };
    liftingSurface(wing, [['flap', 0.06, 0.5], ['aileron', 0.55, 0.94, side]], materials.paint, materials.paint, 0.74);
    const tip = wing.section(1);
    // Accent wingtip cap and a blue band along the outer leading edge.
    part(surfaceGeometry({ ...wing, section: t => ({ ...tip, x: half + t * 0.18, y: tip.y + t * 0.03, chord: tip.chord * (1 - t * 0.25), z: tip.z + tip.chord * t * 0.12 }) }, 0, 1, 0, 1, 4, 24), materials.accent);
    part(surfaceGeometry({ ...wing, thick: 0.126 }, 0.62, 1, 0, 0.16, 10, 16), materials.accent);
    // Streamlined lift strut and jury strut from the cabin floor to the wing, with a small boarding step.
    const strutRoot = [side * 0.56, -0.36, -1.0], strutTip = [side * 2.65, MIRA.wingY + 0.07 - 0.1, -1.15];
    rod(strutRoot, strutTip, 0.035, materials.paint, group, 2.4);
    rod([side * 1.35, 0.25, -1.08], [side * 1.35, MIRA.wingY - 0.05, -1.08], 0.016, materials.metal);
    rod([side * 0.62, -0.52, -0.6], [side * 0.72, -0.62, -0.6], 0.02, materials.metal);
    // Fuel cap on each wing root, and the pitot tube under the left wing.
    const cap = part(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), materials.dark); cap.position.copy(sectionPoint(wing, 0.22, 0.25, true)).y += 0.01;
    if (side < 0) rod([-3.6, MIRA.wingY - 0.08, -1.6], [-3.6, MIRA.wingY - 0.08, -2.25], 0.012, materials.metal);
  }
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.12, 1.75, t), y: 0.37, z: MIRA.tailZ + 0.15 + t * 0.24, chord: mix(0.95, 0.6, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.paint, 0.62);
  }
  const fin = { thick: 0.09, vertical: true, side: 1, section: t => ({ x: 0, y: 0.45 + t * 1.3, z: 2.55 + t * 0.98, chord: mix(1.3, 0.66, t) }) };
  liftingSurface(fin, [['rudder', 0.06, 1]], materials.accent, materials.accent, 0.64);
  part(surfaceGeometry({ ...fin, thick: 0.095 }, 0.55, 0.72, 0, 1, 4, 24), materials.stripe); // lime band across the fin
  // Dorsal fillet: a thin swept fairing from the tail cone into the fin's leading edge.
  const fillet = new THREE.Shape([new THREE.Vector2(1.25, 0.5), new THREE.Vector2(2.62, 0.5), new THREE.Vector2(2.62, 0.82)]);
  part(new THREE.ExtrudeGeometry(fillet, { depth: 0.07, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.035, 0, 0), materials.paint);

  // ── Antennas: a comm whip on the roof, a VOR V on the fin, a belly blade ──────────────────────────────────────────
  rod([0, 0.93, -0.1], [0.05, 1.45, 0.25], 0.008, materials.dark);
  for (const side of [-1, 1]) rod([0, 1.12, 3.05], [side * 0.36, 1.16, 2.9], 0.007, materials.dark);
  part(new THREE.BoxGeometry(0.02, 0.18, 0.16).translate(0, -0.6, 0.6), materials.dark);

  // ── Fixed tricycle gear: spring-steel mains and an oleo nose leg, every wheel in a spat ───────────────────────────
  const datum = 0.925 - type.groundClearance;
  function wheel(x, z, radius, spat = true) {
    const hub = new THREE.Group(); hub.position.set(x, datum + radius, z); group.add(hub);
    const tyre = part(new THREE.TorusGeometry(radius * 0.7, radius * 0.3, 10, 24).rotateY(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, radius * 0.5, 16).rotateZ(Math.PI / 2), materials.metal, hub);
    if (spat) {
      ellipsoid([0, radius * 0.25, 0], [radius * 0.62, radius * 0.95, radius * 1.85], materials.paint, hub);
      ellipsoid([0, radius * 0.25, 0], [radius * 0.635, radius * 0.4, radius * 1.86], materials.accent, hub);
    }
    return tyre;
  }
  for (const side of [-1, 1]) {
    wheel(side * 1.28, -0.45, MIRA.wheel);
    // Tapered spring-steel leg sweeping out from the belly to the axle.
    const leg = new THREE.CylinderGeometry(0.03, 0.05, 1, 8).scale(1, 1, 2.2);
    const top = new THREE.Vector3(side * 0.42, -0.52, -0.45), axle = new THREE.Vector3(side * 1.2, datum + MIRA.wheel, -0.45);
    const m = part(leg.scale(1, top.distanceTo(axle), 1), materials.paint); m.position.copy(top).add(axle).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), axle.clone().sub(top).normalize());
  }
  wheel(0, -3.2, MIRA.noseWheel);
  rod([0, -0.5, -3.02], [0, datum + MIRA.noseWheel + 0.18, -3.2], 0.05, materials.metal); // oleo
  rod([0, datum + MIRA.noseWheel + 0.2, -3.18], [0, datum + MIRA.noseWheel + 0.05, -3.22], 0.07, materials.dark); // fork
  rod([0.05, -0.75, -3.08], [0.05, -0.92, -3.1], 0.012, materials.metal); // torque link

  // ── Propeller: a lathed spinner, two twisted paddle blades with yellow tips, and a blur disc at speed ─────────────────
  const prop = new THREE.Group(); prop.name = 'propeller'; prop.position.set(0, -0.02, -4.0); group.add(prop);
  const spinner = part(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2(0.21 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.0005, -t * 0.42); }), 24), materials.accent, prop);
  spinner.rotation.x = Math.PI / 2; // the lathe's -Y axis now points forward along -Z
  const paddle = (r0, r1, chord) => {
    const shape = new THREE.Shape(); shape.moveTo(r0, -chord * 0.7); shape.lineTo(r1 * 0.45, -chord); shape.quadraticCurveTo(r1, -chord * 0.85, r1, 0);
    shape.quadraticCurveTo(r1, chord * 0.7, r1 * 0.45, chord * 0.75); shape.lineTo(r0, chord * 0.5); shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.0125);
  };
  for (let i = 0; i < 2; i++) {
    const arm = new THREE.Group(); arm.rotation.z = i * Math.PI; prop.add(arm);
    const blade = part(paddle(0.14, 0.86, 0.085), materials.blades, arm, 'blade'); blade.rotation.x = 0.32;
    const tipCap = part(new THREE.BoxGeometry(0.1, 0.1, 0.03), materials.tips, arm, 'blade tip'); tipCap.position.x = 0.9; tipCap.rotation.x = 0.32;
  }
  const disc = part(new THREE.CircleGeometry(0.95, 40), materials.disc, prop, 'prop disc'); disc.castShadow = false; disc.renderOrder = 2;

  // ── Exterior lights through the shared rig: red, green and white position lights, wingtip strobes, a fin beacon ────
  const rig = createLightRig(group, MIRA.span), tipAt = side => [side * (half + 0.17), MIRA.wingY + 0.2, MIRA.wingLE + 0.35];
  for (const side of [-1, 1]) {
    const [x, y, z] = tipAt(side);
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', x, y, z);
    rig.light('strobe', '#f4fbff', x, y, z + 0.55, 2.2);
    ellipsoid([x, y, z], [0.05, 0.04, 0.07], new THREE.MeshBasicMaterial({ color: side < 0 ? '#ff4534' : '#56ff8a', toneMapped: false }));
  }
  rig.light('nav', '#fff6df', 0, 0.38, 4.02, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 1.8, 3.5, 1.5);

  // Fixed parts draw once per material; pivots, wheels, the door, the propeller and the lights keep their own nodes.
  batchStaticMeshes(group);

  let flapAngle = 0, previous = null, doorOpening = 0;
  const deflection = { ailerons: 0, elevators: 0, rudder: 0 };
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      if (!state.crashed) prop.rotation.z += dt * (8 + spool * 155);
      // Past about a third of power the blades smear into a faint disc.
      materials.disc.opacity = state.crashed ? 0 : smooth(spool, 0.2, 0.7) * 0.22;
      doorOpening = swingDoor(door, doorOpening, state, dt, -1);
      if (dt > 0) {
        previous ??= { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
        const delta = key => Math.atan2(Math.sin((state[key] ?? 0) - previous[key]), Math.cos((state[key] ?? 0) - previous[key])) / dt;
        const active = state.grounded || state.crashed ? 0 : 1, ease = (a, b) => mix(a, b, 1 - Math.exp(-8 * dt));
        deflection.ailerons = ease(deflection.ailerons, clamp(delta('bank') * 0.45, -0.4, 0.4) * active);
        deflection.elevators = ease(deflection.elevators, clamp(-delta('pitch') * 1.3, -0.4, 0.4) * active);
        deflection.rudder = ease(deflection.rudder, clamp((delta('heading') - 9.81 * Math.tan(state.bank ?? 0) / Math.max(state.speed ?? 0, 24)) * 2, -0.35, 0.35) * active);
        previous = { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
        flapAngle += clamp((state.flaps ?? 0) * Math.PI / 12 - flapAngle, -dt * 0.22, dt * 0.22);
      }
      for (const [name, list] of Object.entries(surfaces)) for (const s of list) {
        s.angle = name === 'flaps' ? flapAngle : name === 'ailerons' ? -deflection.ailerons * s.side : deflection[name];
        s.pivot.quaternion.setFromAxisAngle(s.axis, s.angle);
      }
    },
    get gearPosition() { return 1; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get door() { return doorOpening; },
    get canopy() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; }, get sit() { return 0; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}
