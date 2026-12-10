import { createAircraftPaint } from './aircraft-paint.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aircraftType } from './fleet.js';
import { disposeObject } from './helicopter.js';
import { mountTailSit, sitTailwheelY } from './tail-sit.js';
import { createLightRig } from './aircraft-lights.js';
import { slideCanopy, swingDoor, lowerAirstair } from './sliding-canopy.js';
import { createExhaustFlames } from './exhaust-flames.js';
import { batchStaticMeshes } from './static-batch.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
// Dimensions in metres. Each original airframe has its own wing, tail, engine and gear arrangement.
const designs = {
  trainer: { length: 8.4, radius: 0.66, height: 0.72, span: 11.4, wingY: 0.95, wingZ: -1.2, chord: 1.65, tip: 1.25, sweep: 0.1, dihedral: 0.2,
    tailSpan: 3.8, tailZ: 2.7, tailY: 0.25, fin: 1.8, accent: 'hsl(208, 56%, 35%)', stripe: 'hsl(77, 70%, 59%)', props: 1, blades: 2, propRadius: 1.05, wheel: 0.3, gearX: 1.15, gearZ: 0.3, noseZ: -2.75 },
  bush: { length: 8.8, radius: 0.7, height: 0.82, span: 12.8, wingY: 1.05, wingZ: -1.5, chord: 1.95, tip: 1.65, sweep: 0, dihedral: 0.15,
    tailSpan: 4.2, tailZ: 2.9, tailY: 0.25, fin: 1.9, accent: 'hsl(22, 78%, 47%)', stripe: 'hsl(44, 85%, 67%)', props: 1, blades: 3, propRadius: 1.2, wheel: 0.62, gearX: 1.35, gearZ: -1.1, tailwheel: true },
  commuter: { length: 23.4, radius: 1.14, height: 1.18, span: 25.8, wingY: 1.05, wingZ: -3.1, chord: 3.4, tip: 1.5, sweep: 0.8, dihedral: 0.6,
    tailSpan: 8, tailZ: 8, tailY: 4.6, fin: 5, accent: 'hsl(160, 38%, 29%)', stripe: 'hsl(42, 67%, 57%)', props: 2, blades: 6, propRadius: 1.85, engineX: 4.5, engineY: 0.4, engineZ: -4.3, wheel: 0.48, gearX: 2.65, gearZ: 1.4, noseZ: -8.1 },
  regional: { length: 31, radius: 1.42, height: 1.45, span: 25, wingY: -0.65, wingZ: -3.8, chord: 4.3, tip: 1.2, sweep: 4.5, dihedral: 0.8,
    tailSpan: 9.2, tailZ: 11.2, tailY: 5.6, fin: 6, accent: 'hsl(219, 36%, 31%)', stripe: 'hsl(10, 72%, 60%)', engines: 2, engineX: 2.45, engineY: 0.65, engineZ: 7.3, fanRadius: 0.7, engineLength: 3.1, winglet: 1.4, wheel: 0.42, gearX: 2.15, gearZ: 1, noseZ: -10.9 },
  widebody: { length: 57, radius: 2.85, height: 2.9, span: 60, wingY: -1.1, wingZ: -9, chord: 9.4, tip: 1.25, sweep: 13, dihedral: 2.6,
    tailSpan: 21, tailZ: 20.5, tailY: 1.45, fin: 11, accent: 'hsl(185, 47%, 25%)', stripe: 'hsl(34, 66%, 58%)', engines: 2, engineX: 9, engineY: -1.8, engineZ: -9.8, fanRadius: 1.8, engineLength: 6, raked: true, wheel: 0.65, gearX: 4.5, gearZ: 3, noseZ: -20.6, bogies: true },
  aerobatic: { length: 7.3, radius: 0.56, height: 0.61, span: 8.2, wingY: -0.4, wingZ: -1.1, chord: 1.9, tip: 0.65, sweep: 0.45, dihedral: 0.05,
    tailSpan: 3.3, tailZ: 2.35, tailY: 0.2, fin: 1.55, accent: 'hsl(2, 72%, 49%)', stripe: 'hsl(48, 80%, 65%)', props: 1, blades: 3, propRadius: 1, wheel: 0.28, gearX: 1.05, gearZ: -0.65, tailwheel: true, bubble: true },
  warbird: { length: 9.8, radius: 0.74, height: 0.82, span: 11.3, wingY: -0.45, wingZ: -1.05, chord: 2.3, tip: 1.05, sweep: 0.35, dihedral: 0.32,
    tailSpan: 4.2, tailZ: 3.35, tailY: 0.25, fin: 1.6, accent: 'hsl(84, 22%, 30%)', stripe: 'hsl(45, 72%, 58%)', props: 1, blades: 4, propRadius: 1.62, wheel: 0.36, gearX: 2, gearZ: -1.35,
    tailwheel: true, bubble: true, radial: true },
  jettrainer: { length: 11.2, radius: 0.62, height: 0.78, span: 9.4, wingY: -0.35, wingZ: -0.2, chord: 2.6, tip: 1.1, sweep: 1.1, dihedral: 0.25,
    tailSpan: 4.2, tailZ: 3.9, tailY: 0.25, fin: 1.8, accent: 'hsl(352, 70%, 46%)', stripe: 'hsl(214, 60%, 38%)', props: 0, wheel: 0.32, gearX: 2.2, gearZ: 0.5,
    noseZ: -3.6, bubble: true, jet: true },
  twin: { length: 9.6, radius: 0.68, height: 0.75, span: 11.6, wingY: -0.4, wingZ: -1.2, chord: 1.9, tip: 1.1, sweep: 0.25, dihedral: 0.35,
    tailSpan: 4.4, tailZ: 3.2, tailY: 0.3, fin: 1.7, accent: 'hsl(352, 55%, 38%)', stripe: 'hsl(40, 55%, 62%)', props: 2, blades: 3, propRadius: 0.95,
    engineX: 2.05, engineY: -0.25, engineZ: -1.6, nacelle: [0.4, 0.42, 1.6], wheel: 0.3, gearX: 2.05, gearZ: -0.6, noseZ: -3.3 },
};
export const EXPANDED_AIRCRAFT = Object.keys(designs);
/** Full ground-spoiler deflection, radians. */
export const SPOILER_ANGLE = 0.9;
export { TAIL_SIT, tailSit } from './tail-sit.js';
/** Where the fixed fan cowl ends and the translating reverser sleeve begins, as a fraction of nacelle length. */
const REVERSER_SPLIT = 0.45;
/** Ground spoilers rise on a rolling, idle touchdown (about 0.6 s) and fold as power comes up or the roll ends (about 2 s). */
/** Thrust-reverser sleeves open on an idle landing roll above about 39 kt (1.2 s) and stow as it slows or power returns (2 s). */
export function reverserPosition(position, state, spool, dt) {
  const target = state.grounded && !state.crashed && spool < 0.35 && (state.speed ?? 0) > 20 ? 1 : 0;
  return position + clamp(target - position, -dt / 2, dt / 1.2);
}
/** In flight the speedbrake lever stands the spoiler panels up to half their travel (1.5 s out, 1.5 s in). */
export const SPEEDBRAKE_SHARE = 0.5;
export function speedbrakePosition(position, state, dt) {
  const target = !state.grounded && !state.crashed ? (state.speedbrake ?? 0) * SPEEDBRAKE_SHARE : 0;
  return position + clamp(target - position, -dt / 1.5, dt / 1.5);
}
export function groundSpoilerPosition(position, state, spool, dt) {
  const target = state.grounded && !state.crashed && spool < 0.35 && (state.speed ?? 0) > 3 ? 1 : 0;
  return position + clamp(target - position, -dt / 2, dt / 0.6);
}

export { lightPulse } from './aircraft-lights.js';

/** Reusable bounded lofts and lifting surfaces; no textures, assets or model downloads. */
export function createFleetAircraft(id) {
  const d = designs[id], type = aircraftType(id), group = new THREE.Group();
  group.name = `${type.name} — ${type.registration}`;
  const standard = (color, roughness = 0.35, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({ color: 'hsl(48, 22%, 91%)', roughness: 0.3, metalness: 0.12, clearcoat: 0.8, side: THREE.DoubleSide }),
    accent: standard(d.accent), stripe: standard(d.stripe), rubber: standard('hsl(210, 15%, 9%)', 0.88),
    metal: standard('hsl(200, 12%, 65%)', 0.27, 0.85), dark: standard('hsl(205, 20%, 14%)', 0.5, 0.5),
    glass: new THREE.MeshPhysicalMaterial({ color: 'hsl(201, 37%, 19%)', roughness: 0.1, metalness: 0.5, clearcoat: 1 }),
  };
  const propTips = d.props ? materials.stripe.clone() : null; // Preserve blade safety markings when exterior paint changes.
  const surfaces = { ailerons: [], elevators: [], rudder: [], flaps: [] }, gears = [], rotors = [], lights = [];
  let cabinDoor = null, airstair = null, exhaust = null;
  // Twin-engine cabins board through a rear left airstair door: its start along the hull and its width in metres.
  const stairDoor = { twin: [0.6, 0.8], commuter: [0.62, 0.85] }[id];
  function part(geometry, material, parent = group, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function ellipsoid(x, y, z, sx, sy, sz, material, parent = group) {
    const m = part(new THREE.SphereGeometry(1, 20, 12), material, parent);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
  }
  function rod(a, b, radius, material = materials.metal, parent = group) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const m = part(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 8), material, parent);
    m.position.copy(start).add(end).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()); return m;
  }
  function grid(rows, cols, vertex, reverse = false) {
    const positions = [], indices = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) positions.push(...vertex(i / rows, j / cols));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + cols + 1;
      indices.push(...(reverse ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices); g.computeVertexNormals(); return g;
  }
  const stations = [
    [-0.5, 0.025, 0.025, 0], [-0.47, 0.37, 0.36, -0.05], [-0.39, 0.85, 0.85, 0],
    [-0.28, 1, 1, 0], [0.2, 1, 1, 0], [0.34, 0.74, 0.76, 0.12], [0.49, 0.05, 0.1, 0.3], [0.5, 0.002, 0.002, 0.3],
  ];
  function section(t) {
    const z = t - 0.5; let i = 0;
    while (i < stations.length - 2 && z > stations[i + 1][0]) i++;
    const a = stations[i], b = stations[i + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    return [mix(a[1], b[1], u) * d.radius, mix(a[2], b[2], u) * d.height, mix(a[3], b[3], u) * d.height];
  }
  part(grid(70, 32, (t, v) => { const [rx, ry, cy] = section(t), angle = v * Math.PI * 2; return [rx * Math.cos(angle), cy + ry * Math.sin(angle), (t - 0.5) * d.length]; }), materials.paint);
  // Lower fuselage ribbons, cockpit glazing and individual passenger windows follow the hull.
  for (const side of [-1, 1]) {
    for (const [y, mat] of [[-0.12, materials.accent], [-0.25, materials.stripe]]) {
      part(grid(48, 2, (u, v) => { const t = mix(0.13, 0.87, u), [rx, ry, cy] = section(t), a = y + (v - 0.5) * 0.075; return [side * (rx + 0.012) * Math.cos(a), cy + ry * Math.sin(a), (t - 0.5) * d.length]; }, side < 0), mat);
    }
    const small = (!!d.props && d.props === 1) || !!d.jet;
    const start = small ? 0.31 : 0.17, end = small ? 0.49 : 0.25;
    // The high-wing cabins hang the pilot's door on the left, hinged at its front edge; elsewhere the glazing is fixed.
    const patch = (lift, a0, a1, rows = 8) => grid(rows, 7, (u, v) => { const t = mix(start, end, u), [rx, ry, cy] = section(t), a = mix(a0, a1, v); return [side * (rx + lift) * Math.cos(a), cy + (ry + lift) * Math.sin(a), (t - 0.5) * d.length]; }, side < 0);
    if (side < 0 && (id === 'trainer' || id === 'bush')) {
      part(patch(0.016, -0.45, 1.22), materials.dark); // the door opening, hidden behind the shut door
      const [rx] = section(start), hinge = new THREE.Vector3(side * (rx + 0.036), 0, (start - 0.5) * d.length);
      cabinDoor = new THREE.Group(); cabinDoor.name = 'cabin door'; cabinDoor.position.copy(hinge); group.add(cabinDoor);
      for (const [geometry, material] of [[patch(0.036, -0.45, 0.22), materials.paint], [patch(0.04, -0.1575, -0.0825, 2), materials.accent],
        [patch(0.04, -0.2875, -0.2125, 2), materials.stripe], [patch(0.036, 0.22, 1.22), materials.glass]]) {
        part(geometry.translate(-hinge.x, -hinge.y, -hinge.z), material, cabinDoor);
      }
    } else if (!d.jet) part(patch(0.025, 0.22, 1.22), materials.glass); // the jet trainer's bubble is its only glazing
    const stairSpan = side < 0 && stairDoor ? [(stairDoor[0] - 0.5) * d.length - 0.3, (stairDoor[0] - 0.5) * d.length + stairDoor[1] + 0.3] : null;
    if (stairSpan) {
      // Hull patch between two lifts and angles (0 is the side, π/2 the roof) over the door's length.
      const t0 = stairDoor[0], t1 = t0 + stairDoor[1] / d.length, A0 = -0.75, A1 = 0.55;
      const skin = (lift, a0, a1, rows = 4) => grid(rows, 6, (u, v) => { const t = mix(t0, t1, u), [rx, ry, cy] = section(t), a = mix(a0, a1, v); return [side * (rx + lift) * Math.cos(a), cy + (ry + lift) * Math.sin(a), (t - 0.5) * d.length]; }, true);
      part(skin(0.016, A0, A1), materials.dark); // the doorway, hidden behind the shut door
      const [rx, ry, cy] = section((t0 + t1) / 2), hinge = new THREE.Vector3(side * (rx + 0.036) * Math.cos(A0), cy + (ry + 0.036) * Math.sin(A0), (t0 + t1 - 1) / 2 * d.length);
      airstair = new THREE.Group(); airstair.name = 'airstair door'; airstair.position.copy(hinge); group.add(airstair);
      for (const [geometry, material] of [[skin(0.036, A0, A1), materials.paint], [skin(0.04, -0.1575, -0.0825, 2), materials.accent], [skin(0.04, -0.2875, -0.2125, 2), materials.stripe]]) {
        part(geometry.translate(-hinge.x, -hinge.y, -hinge.z), material, airstair);
      }
      // Treads on the inner face: they face up once the door has folded down.
      for (let i = 1; i <= 3; i++) {
        const a = mix(A0, A1, i / 4), tread = part(new THREE.BoxGeometry(0.16, 0.03, stairDoor[1] * 0.8), materials.dark, airstair, 'airstair tread');
        tread.position.set(side * (rx + 0.036) * Math.cos(a) - hinge.x - side * 0.08, cy + (ry + 0.036) * Math.sin(a) - hinge.y, 0);
      }
    }
    if (!small) for (let z = -d.length * 0.21; z < d.length * 0.27; z += id === 'widebody' ? 1.15 : 1.05) {
      if (stairSpan && z > stairSpan[0] && z < stairSpan[1]) continue; // no cabin window where the door hangs
      ellipsoid(side * (d.radius + 0.015), d.height * 0.3, z, 0.025, 0.21, 0.14, materials.glass);
    }
    if (id === 'trainer' || id === 'bush') {
      rod([side * 0.62, -0.35, 0.3], [side * d.span * 0.3, d.wingY, -0.1], 0.045, materials.paint);
      rod([side * 0.65, 0.3, -1.65], [side * 0.61, d.wingY, -0.7], 0.035, materials.dark);
    }
  }
  // Bubble canopies ride on their own node so they can slide back over the spine when parked.
  const canopy = new THREE.Group(); canopy.name = 'sliding canopy'; group.add(canopy);
  if (id === 'aerobatic') ellipsoid(0, 0.68, -0.15, 0.5, 0.6, 1, materials.glass, canopy);
  if (id === 'warbird') { ellipsoid(0, 0.74, 0.05, 0.46, 0.5, 1.05, materials.glass, canopy); ellipsoid(0, 0.62, 1.2, 0.22, 0.2, 1.5, materials.paint); }
  if (id === 'jettrainer') { ellipsoid(0, 0.66, -1.55, 0.44, 0.48, 1.75, materials.glass, canopy); ellipsoid(0, 0.58, 0.55, 0.24, 0.24, 1.6, materials.paint); }
  const canopySlide = { aerobatic: 0.8, warbird: 0.9, jettrainer: 0.7 }[id] ?? 0;

  function wingSection(t, side, tail = false) {
    const half = (tail ? d.tailSpan : d.span) / 2;
    return { x: side * mix(d.radius * (tail ? 0.2 : 0.65), half, t),
      y: (tail ? d.tailY : d.wingY) + (tail ? 0.05 : d.dihedral) * t,
      z: (tail ? d.tailZ : d.wingZ) + (tail ? 0.8 : d.sweep) * t,
      chord: tail ? mix(d.chord * 0.65, d.tip * 0.6, t) : mix(d.chord, d.tip, t) };
  }
  function surface(sectionAt, from, to, chordFrom, chordTo, material, side = 1, vertical = false, moving = null) {
    const geometry = grid(12, 24, (u, v) => {
      const sec = sectionAt(mix(from, to, u)), angle = v * Math.PI * 2;
      const c = mix(chordFrom, chordTo, (1 - Math.cos(angle)) / 2), thickness = sec.chord * 0.055 * Math.sin(angle);
      return vertical ? [sec.x + thickness, sec.y, sec.z + c * sec.chord] : [sec.x, sec.y + thickness, sec.z + c * sec.chord];
    }, vertical ? false : side < 0);
    if (!moving) return part(geometry, material);
    const start = sectionAt(from), end = sectionAt(to);
    const hinge = new THREE.Vector3(start.x, start.y, start.z + start.chord * chordFrom);
    const axis = new THREE.Vector3(end.x, end.y, end.z + end.chord * chordFrom).sub(hinge).normalize();
    // Keep +X hinge orientation on both wings so opposite aileron signs are physical.
    if (!vertical && axis.x < 0) axis.negate();
    const pivot = new THREE.Group(); pivot.position.copy(hinge); group.add(pivot);
    geometry.translate(-hinge.x, -hinge.y, -hinge.z); part(geometry, material, pivot);
    surfaces[moving].push({ pivot, axis, side, angle: 0 });
  }
  for (const side of [-1, 1]) {
    const sectionAt = t => wingSection(t, side);
    surface(sectionAt, 0, 0.9, 0, 0.72, materials.paint, side);
    surface(sectionAt, 0, 0.56, 0.72, 1, materials.paint, side, false, type.noFlaps ? null : 'flaps');
    surface(sectionAt, 0.56, 1, 0.72, 1, materials.accent, side, false, 'ailerons');
    surface(sectionAt, 0.9, 1, 0, 0.72, materials.accent, side);
    const tail = t => wingSection(t, side, true);
    surface(tail, 0, 1, 0, 0.65, materials.accent, side);
    surface(tail, 0, 1, 0.65, 1, materials.paint, side, false, 'elevators');
    if (d.winglet) {
      const tip = wingSection(1, side);
      surface(t => ({ x: tip.x + side * 0.15 * t, y: tip.y + d.winglet * t, z: tip.z + t * 0.5, chord: mix(d.tip, 0.5, t) }), 0, 1, 0, 1, materials.accent, side, true);
    }
    if (d.raked) {
      const tip = wingSection(1, side);
      surface(t => ({ x: tip.x + side * 1.6 * t, y: tip.y + 0.22 * t, z: tip.z + t * 1.4, chord: mix(d.tip, 0.08, t) }), 0, 1, 0, 1, materials.accent, side);
    }
    const nav = ellipsoid(side * d.span / 2, d.wingY + d.dihedral, d.wingZ + d.sweep + d.tip * 0.3, 0.075, 0.075, 0.1,
      new THREE.MeshBasicMaterial({ color: side < 0 ? 'hsl(0, 80%, 58%)' : 'hsl(130, 70%, 52%)' }));
    lights.push(nav);
  }
  // Jet ground spoilers: thin panels on the upper skin ahead of the flaps, hinged at their leading edge.
  const reversers = [], spoilers = [], spoilerWell = d.engines ? new THREE.MeshStandardMaterial({ color: 'hsl(210, 8%, 42%)', roughness: 0.7, side: THREE.DoubleSide }) : null;
  if (d.engines) for (const side of [-1, 1]) {
    const [from, to, c0, c1] = [0.12, 0.55, 0.5, 0.7], upper = (sec, c) => sec.chord * 0.11 * Math.sqrt(c * (1 - c)) + 0.012;
    const point = (t, c) => { const sec = wingSection(t, side); return new THREE.Vector3(sec.x, sec.y + upper(sec, c), sec.z + c * sec.chord); };
    const hinge = point(from, c0), axis = point(to, c0).sub(hinge).normalize();
    if (axis.x < 0) axis.negate();
    const pivot = new THREE.Group(); pivot.name = 'ground spoiler'; pivot.position.copy(hinge); group.add(pivot);
    const geometry = grid(6, 3, (u, v) => point(mix(from, to, u), mix(c0, c1, v)).sub(hinge).toArray(), side < 0);
    part(geometry, materials.paint, pivot); part(geometry.clone().translate(0, -0.02, 0), spoilerWell, pivot); spoilers.push({ pivot, axis });
  }
  const fin = t => ({ x: 0, y: d.height * 0.35 + d.fin * t, z: d.tailZ - d.chord * 0.38 + d.chord * 0.45 * t, chord: mix(d.chord * 0.95, d.tip * 0.7, t) });
  surface(fin, 0, 1, 0, 0.7, materials.accent, 1, true);
  surface(fin, 0, 1, 0.7, 1, materials.stripe, 1, true, 'rudder');

  // Position lights glow steadily; modern types add wingtip strobes and red beacons. The warbird keeps period nav lights only.
  const rig = createLightRig(group, d.span), light = rig.light;
  for (const side of [-1, 1]) {
    const tip = [side * d.span / 2 + side * 0.04, d.wingY + d.dihedral, d.wingZ + d.sweep + d.tip * 0.3];
    light('nav', side < 0 ? '#ff4534' : '#56ff8a', ...tip);
    if (!d.radial) light('strobe', '#f4fbff', tip[0], tip[1], tip[2] + d.tip * 0.4, 2.2);
  }
  light('nav', '#fff6df', 0, d.height * 0.3, d.length / 2 + 0.05, 0.8);
  if (!d.radial) {
    const z = d.length * 0.18;
    light('beacon', '#ff3a2a', 0, d.height * 0.98 + 0.06, z, 1.5);
    if (d.props !== 1) light('beacon', '#ff3a2a', 0, -d.height * 0.98 - 0.06, z, 1.5);
  }

  function propeller(x, y, z, radius, blades) {
    const rotor = new THREE.Group(); rotor.name = 'propeller'; rotor.position.set(x, y, z); group.add(rotor); rotors.push(rotor);
    for (let i = 0; i < blades; i++) {
      const blade = part(new THREE.BoxGeometry(radius * 0.16, radius * 0.92, 0.055), materials.dark, rotor);
      blade.position.set(-Math.sin(i * 2 * Math.PI / blades) * radius * 0.52, Math.cos(i * 2 * Math.PI / blades) * radius * 0.52, 0);
      blade.rotation.set(0, 0.24, i * 2 * Math.PI / blades);
      const tip = part(new THREE.BoxGeometry(radius * 0.16, radius * 0.12, 0.06), propTips, rotor);
      tip.position.set(-Math.sin(i * 2 * Math.PI / blades) * radius * 0.92, Math.cos(i * 2 * Math.PI / blades) * radius * 0.92, 0); tip.rotation.z = i * 2 * Math.PI / blades;
    }
    ellipsoid(0, 0, -0.12, radius * 0.18, radius * 0.18, radius * 0.26, materials.accent, rotor);
  }
  if (d.props === 1 && d.radial) {
    // Short drum cowl around a nine-cylinder radial: dark engine face, metal cylinder heads, exhaust stubs along the flanks.
    const front = -d.length / 2 + 0.35, cowlRadius = d.radius * 1.12, cowl = part(new THREE.CylinderGeometry(cowlRadius, d.radius * 1.02, 1.3, 32, 1, true), materials.accent);
    cowl.rotation.x = -Math.PI / 2; cowl.position.set(0, 0, front + 0.65);
    const lip = part(new THREE.TorusGeometry(cowlRadius, 0.05, 8, 32), materials.stripe); lip.position.set(0, 0, front);
    const face = part(new THREE.CircleGeometry(cowlRadius * 0.98, 32), materials.dark); face.rotation.y = Math.PI; face.position.set(0, 0, front + 0.28);
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9, head = part(new THREE.BoxGeometry(0.16, 0.34, 0.22), materials.metal);
      head.position.set(Math.sin(a) * cowlRadius * 0.68, Math.cos(a) * cowlRadius * 0.68, front + 0.22); head.rotation.z = -a;
    }
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) rod([side * cowlRadius * 0.92, -0.2 + i * 0.16, front + 1.35], [side * cowlRadius * 1.0, -0.24 + i * 0.16, front + 1.6], 0.045, materials.dark);
    exhaust = createExhaustFlames(group, [-1, 1].flatMap(side => [0, 1, 2].map(i => [side * (cowlRadius + 0.05), -0.245 + i * 0.16, front + 1.66])), 0.34);
    propeller(0, 0, front - 0.25, d.propRadius, d.blades);
  } else if (d.props === 1) {
    ellipsoid(0, 0, -d.length * 0.36, d.radius * 0.85, d.height * 0.75, d.length * 0.14, materials.accent);
    propeller(0, 0, -d.length / 2 - 0.05, d.propRadius, d.blades);
    for (const side of [-1, 1]) rod([side * d.radius * 0.7, -0.4, -2.5], [side * d.radius * 0.8, -0.55, -2.15], 0.07, materials.dark);
  }
  if (d.jet) {
    // One turbofan: cheek intakes either side of the rear cockpit, each showing a spinning fan, and a single tail nozzle.
    for (const side of [-1, 1]) {
      ellipsoid(side * d.radius * 0.92, 0.02, -0.9, 0.3, 0.38, 1.35, materials.paint);
      const face = part(new THREE.CircleGeometry(0.26, 24), materials.dark); face.rotation.y = Math.PI; face.position.set(side * d.radius * 0.92, 0.02, -2.15); face.scale.y = 1.2;
      const lip = part(new THREE.TorusGeometry(0.27, 0.035, 8, 24), materials.metal); lip.position.set(side * d.radius * 0.92, 0.02, -2.2); lip.scale.y = 1.2;
      const fan = new THREE.Group(); fan.name = 'turbofan fan'; fan.position.set(side * d.radius * 0.92, 0.02, -2.12); group.add(fan); rotors.push(fan);
      for (let i = 0; i < 12; i++) {
        const blade = part(new THREE.BoxGeometry(0.05, 0.2, 0.02), materials.metal, fan);
        blade.position.set(-Math.sin(i * Math.PI / 6) * 0.13, Math.cos(i * Math.PI / 6) * 0.13, 0); blade.rotation.set(0, 0.4, i * Math.PI / 6);
      }
    }
    const nozzle = part(new THREE.CylinderGeometry(0.3, 0.34, 0.5, 24, 1, true), materials.dark); nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 0.12, d.length / 2 - 0.05);
  }
  if (d.props === 2) for (const side of [-1, 1]) {
    const [nx, ny, nz] = d.nacelle ?? [0.62, 0.68, 2.1];
    ellipsoid(side * d.engineX, d.engineY, d.engineZ + (d.nacelle ? nz - 0.6 : 1.5), nx, ny, nz, materials.paint);
    propeller(side * d.engineX, d.engineY, d.engineZ - 0.7, d.propRadius, d.blades);
  }
  if (d.engines) for (const side of [-1, 1]) {
    const { engineX: x, engineY: y, engineZ: z, fanRadius: r, engineLength: length } = d;
    rod([side * (id === 'regional' ? d.radius : x), id === 'regional' ? y : d.wingY, z + length * 0.45], [side * x, y, z + length * 0.35], r * 0.25, materials.paint);
    // Open-ended nacelle skin and inlet tunnel leave the animated fan visible.
    // The aft cowl is a translating sleeve over dark cascade vanes; both halves come from the same loft.
    const skin = (from, to, rows) => grid(rows, 32, (u, v) => { const t = mix(from, to, u), angle = v * Math.PI * 2, radius = r * (1.06 - 0.26 * t + 0.12 * Math.sin(t * Math.PI)); return [side * x + radius * Math.cos(angle), y + radius * Math.sin(angle), z + t * length]; });
    part(skin(0, REVERSER_SPLIT, 11), materials.paint);
    const cascade = part(new THREE.CylinderGeometry(r * 0.9, r * 0.9, length * 0.2, 32, 1, true).rotateX(Math.PI / 2), materials.dark);
    cascade.position.set(side * x, y, z + length * (REVERSER_SPLIT + 0.1)); cascade.name = 'reverser cascade';
    const sleeve = new THREE.Group(); sleeve.name = 'thrust reverser'; group.add(sleeve);
    part(skin(REVERSER_SPLIT, 1, 13), materials.paint, sleeve); reversers.push({ sleeve, travel: length * 0.18 });
    const lip = part(new THREE.TorusGeometry(r, r * 0.065, 8, 32), materials.metal); lip.position.set(side * x, y, z);
    const inlet = part(new THREE.CircleGeometry(r, 32), materials.dark); inlet.rotation.y = Math.PI; inlet.position.set(side * x, y, z + r * 0.45);
    const fan = new THREE.Group(); fan.name = 'turbofan fan'; fan.position.set(side * x, y, z + r * 0.23); group.add(fan); rotors.push(fan);
    for (let i = 0; i < 18; i++) {
      const blade = part(new THREE.BoxGeometry(r * 0.13, r * 0.72, r * 0.035), materials.metal, fan);
      blade.position.set(-Math.sin(i * Math.PI / 9) * r * 0.55, Math.cos(i * Math.PI / 9) * r * 0.55, 0); blade.rotation.set(0, 0.4, i * Math.PI / 9);
    }
    ellipsoid(0, 0, -r * 0.1, r * 0.18, r * 0.18, r * 0.3, materials.dark, fan);
    const exhaust = part(new THREE.CylinderGeometry(r * 0.58, r * 0.68, r * 0.15, 24, 1, true), materials.dark);
    exhaust.rotation.x = Math.PI / 2; exhaust.position.set(side * x, y, z + length);
  }

  const tyreDatum = 0.925 - type.groundClearance;
  function wheel(x, y, z, radius, parent) {
    const tyre = part(new THREE.CylinderGeometry(radius, radius, radius * 0.7, 16), materials.rubber, parent, 'tyre');
    tyre.rotation.z = Math.PI / 2; tyre.position.set(x, y, z);
    const hub = part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, radius * 0.73, 12), materials.metal, parent);
    hub.rotation.z = Math.PI / 2; hub.position.copy(tyre.position);
  }
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * d.gearX * 0.55, -d.height * 0.5, d.gearZ); group.add(pivot);
    pivot.name = type.fixedGear ? 'fixed main gear' : 'retractable main gear'; gears.push({ pivot, side });
    const x = side * d.gearX * 0.45, y = tyreDatum + d.wheel - pivot.position.y;
    rod([0, 0, 0], [x, y, 0], d.wheel * 0.16, materials.metal, pivot);
    if (d.bogies) {
      rod([x, y, -0.95], [x, y, 0.95], 0.15, materials.dark, pivot);
      for (const zz of [-0.9, 0.9]) for (const xx of [-0.47, 0.47]) wheel(x + xx, y, zz, d.wheel, pivot);
    } else wheel(x, y, 0, d.wheel, pivot);
    if (id === 'trainer' || id === 'aerobatic') ellipsoid(x, y + 0.05, 0, d.wheel * 0.75, d.wheel * 0.65, d.wheel * 1.8, materials.accent, pivot);
  }
  const nose = new THREE.Group(); group.add(nose); nose.position.set(0, -d.height * 0.5, d.tailwheel ? d.length * 0.4 : d.noseZ); gears.push({ pivot: nose, side: 0 });
  nose.name = d.tailwheel ? (type.fixedGear ? 'fixed tailwheel' : 'retractable tailwheel') : 'nose gear';
  // A taildragger rests nose-high about its main axles; its tailwheel reaches the runway only in that attitude.
  const sitArm = d.length * 0.4 - d.gearZ, noseRadius = d.tailwheel ? 0.15 : d.wheel * 0.7, axleY = tyreDatum + d.wheel;
  const noseY = (d.tailwheel ? sitTailwheelY(axleY, d.wheel, noseRadius, sitArm) : tyreDatum + noseRadius) - nose.position.y;
  rod([0, 0, 0], [0, noseY, 0], d.tailwheel ? 0.045 : d.wheel * 0.12, materials.metal, nose);
  wheel(0, noseY, 0, noseRadius, nose);

  // Batch only immutable root meshes. Moving fans, gear and surfaces retain their own pivots.
  const batches = new Map(); group.updateMatrixWorld(true);
  for (const mesh of [...group.children]) if (mesh.isMesh && !lights.includes(mesh)) {
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const flat = g.index ? g.toNonIndexed() : g; if (g !== flat) g.dispose();
    flat.deleteAttribute('uv');
    const list = batches.get(mesh.material) ?? []; list.push(flat); batches.set(mesh.material, list);
    group.remove(mesh); mesh.geometry.dispose();
  }
  for (const [material, geometries] of batches) {
    part(mergeGeometries(geometries), material); geometries.forEach(g => g.dispose());
  }
  // A turbofan's fan turns as one, so its 18 blades and spinner are batched per material inside it too:
  // one draw for each of its materials rather than one for every blade, in both the view and the shadow.
  // Propellers keep their separate blades and tips (each tip is protected from paint).
  for (const rotor of rotors) if (rotor.name === 'turbofan fan') {
    const within = new Map();
    for (const mesh of [...rotor.children]) if (mesh.isMesh) {
      mesh.updateMatrix();
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrix);
      const flat = g.index ? g.toNonIndexed() : g; if (g !== flat) g.dispose();
      flat.deleteAttribute('uv');
      const list = within.get(mesh.material) ?? []; list.push(flat); within.set(mesh.material, list);
      rotor.remove(mesh); mesh.geometry.dispose();
    }
    for (const [material, geometries] of within) { part(mergeGeometries(geometries), material, rotor); geometries.forEach(g => g.dispose()); }
  }
  // Each moving pivot (a gear leg, control surface, reverser sleeve or sliding canopy) moves as one, so its own
  // fixed parts are batched per material inside it too. Propellers keep their separate blades and protected tips.
  const pivots = [];
  group.traverse(o => { if (o !== group && o.isGroup && !o.isMesh && o.name !== 'propeller') pivots.push(o); });
  for (const pivot of pivots) batchStaticMeshes(pivot, lights);
  let gearPosition = type.fixedGear ? 1 : 0, flapAngle = 0, previous = null, spoilerPosition = 0, reverserOpen = 0, canopyOpening = 0, doorOpening = 0, stairOpening = 0;
  const deflection = { ailerons: 0, elevators: 0, rudder: 0 };
  // The airframe hangs inside a root the flight state positions, so the ground sit never touches the flight attitude.
  const stance = mountTailSit(group, axleY, d.gearZ), root = stance.root;
  return {
    group: root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      if (d.tailwheel) stance.update(dt, type, state);
      exhaust?.update(dt, state, spool);
      if (canopySlide) canopyOpening = slideCanopy(canopy, canopyOpening, state, dt, canopySlide);
      if (cabinDoor) doorOpening = swingDoor(cabinDoor, doorOpening, state, dt, -1);
      if (airstair) stairOpening = lowerAirstair(airstair, stairOpening, state, dt);
      // Ground spoilers pop up on a rolling, idle touchdown and fold away as power comes up or the roll ends.
      if (reversers.length) {
        reverserOpen = reverserPosition(reverserOpen, state, spool, dt);
        for (const { sleeve, travel } of reversers) sleeve.position.z = reverserOpen * travel;
      }
      if (spoilers.length) {
        spoilerPosition = groundSpoilerPosition(spoilerPosition, state, spool, dt);
        for (const { pivot, axis } of spoilers) pivot.quaternion.setFromAxisAngle(axis, -spoilerPosition * SPOILER_ANGLE);
      }
      rig.update(dt, state);
      rotors.forEach((rotor, i) => { rotor.rotation.z += dt * (d.props ? 8 + spool * 155 : 12 + spool * 95) * (i % 2 && !d.jet ? -1 : 1); });
      const target = type.fixedGear || state.gearDown ? 1 : 0;
      if (type.fixedGear || state.grounded || (state.flightTime ?? 1) < 0.05) gearPosition = target;
      else gearPosition += clamp(target - gearPosition, -dt / 4, dt / 4);
      for (const { pivot, side } of gears) { pivot.visible = gearPosition > 0.001; pivot.rotation.z = type.fixedGear ? 0 : side * (1 - gearPosition) * 1.45; pivot.rotation.x = !side && !type.fixedGear ? (1 - gearPosition) * 1.5 : 0; }
      if (dt > 0) {
        previous ??= { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
        const delta = key => Math.atan2(Math.sin((state[key] ?? 0) - previous[key]), Math.cos((state[key] ?? 0) - previous[key])) / dt;
        const rates = state.bodyRates, active = state.grounded || state.crashed ? 0 : 1;
        const smooth = (a, b) => mix(a, b, 1 - Math.exp(-8 * dt));
        deflection.ailerons = smooth(deflection.ailerons, clamp((type.flight.aerobatic ? rates?.roll ?? 0 : delta('bank')) * 0.45, -0.4, 0.4) * active);
        deflection.elevators = smooth(deflection.elevators, clamp(-(type.flight.aerobatic ? rates?.pitch ?? 0 : delta('pitch')) * 1.3, -0.4, 0.4) * active);
        deflection.rudder = smooth(deflection.rudder, clamp((type.flight.aerobatic ? rates?.yaw ?? 0 : delta('heading') - 9.81 * Math.tan(state.bank ?? 0) / Math.max(state.speed ?? 0, 24)) * 2, -0.35, 0.35) * active);
        previous = { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
        flapAngle += clamp((state.flaps ?? 0) * Math.PI / 12 - flapAngle, -dt * 0.22, dt * 0.22);
      }
      for (const [name, list] of Object.entries(surfaces)) for (const s of list) {
        s.angle = name === 'flaps' ? flapAngle : name === 'ailerons' ? -deflection.ailerons * s.side : deflection[name];
        s.pivot.quaternion.setFromAxisAngle(s.axis, s.angle);
      }
    },
    get gearPosition() { return gearPosition; },
    get spoilers() { return spoilers.length ? spoilerPosition : null; },
    get reversers() { return reversers.length ? reverserOpen : null; },
    get lights() { return rig.lights; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get exhaustFlames() { return exhaust ? exhaust.strength : null; },
    get canopy() { return canopySlide ? canopyOpening : null; },
    get door() { return cabinDoor ? doorOpening : null; },
    get airstair() { return airstair ? stairOpening : null; },
    get sit() { return d.tailwheel ? stance.sit : 0; },
    setCockpit(enabled) { root.visible = !enabled; },
    dispose() { disposeObject(root); },
  };
}
