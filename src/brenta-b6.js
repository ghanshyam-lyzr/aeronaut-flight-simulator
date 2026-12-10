import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { swingDoor } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { mountTailSit, sitTailwheelY } from './tail-sit.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Brenta B6: an original STOL bush plane. Metres; nose towards -Z, y up, tail +Z. Tall sprung gear on balloon
// tundra tyres and a leaf-spring tailwheel; it sits nose-high on the ground. Tyres meet the runway top exactly.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(40, 24%, 92%)', accent: 'hsl(22, 78%, 47%)', stripe: 'hsl(44, 85%, 62%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A big round cowl, a long boxy
// cabin with a raised roof for the high wing, and a slim tail cone.
const HULL = [
  [-4.28, 0.22, 0.22, 0.22, -0.02, 2], [-4.12, 0.41, 0.4, 0.43, -0.02, 2.2], [-3.72, 0.55, 0.53, 0.57, 0, 2.6],
  [-3.12, 0.63, 0.61, 0.63, 0.04, 2.9], [-2.66, 0.67, 0.69, 0.65, 0.06, 3.2], [-2.06, 0.7, 0.86, 0.67, 0.08, 3.5],
  [-1.46, 0.71, 0.95, 0.67, 0.1, 3.6], [0.15, 0.69, 0.93, 0.63, 0.1, 3.5], [0.95, 0.61, 0.8, 0.55, 0.12, 3.1],
  [1.85, 0.45, 0.6, 0.42, 0.18, 2.7], [2.95, 0.27, 0.41, 0.26, 0.28, 2.3], [3.95, 0.13, 0.25, 0.13, 0.36, 2.1],
  [4.48, 0.04, 0.09, 0.05, 0.4, 2],
];
export const BRENTA = Object.freeze({ span: 12.8, wingY: 1.07, wingLE: -2.2, chord: 1.95, tipChord: 1.72, wheel: 0.45, mainX: 1.42, mainZ: -1.35, tailwheel: 0.14, tailwheelZ: 4.05 });

export function createBrentaB6() {
  const type = aircraftType('bush'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, hull, part, skin, rod, ellipsoid, sectionPoint, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage, cowl details, a broad two-tone cheat line and a belly cargo pod ─────────────────────────────────────
  kit.fuselage(materials.paint);
  for (const [a0, a1, mat] of [[-0.24, -0.08, materials.accent], [-0.33, -0.27, materials.stripe]]) {
    part(skin(-3.7, 4.2, a0, a1, 0.006, 64, 2), mat);
    part(skin(-3.7, 4.2, Math.PI - a1, Math.PI - a0, 0.006, 64, 2), mat);
  }
  part(skin(-4.0, -2.9, 0.35, Math.PI - 0.35, 0.006, 10, 12), materials.accent); // orange top of the cowl
  for (const side of [-1, 1]) {
    ellipsoid([side * 0.27, -0.14, -4.15], [0.13, 0.11, 0.03], materials.dark);
    rod([side * 0.32, -0.58, -3.2], [side * 0.36, -0.68, -2.82], 0.04, materials.metal);
  }
  ellipsoid([0, -0.92, -0.45], [0.42, 0.24, 1.75], materials.accent); // underbelly cargo pod
  rod([0, -0.72, -1.2], [0, -0.78, -1.2], 0.06, materials.dark); rod([0, -0.72, 0.3], [0, -0.78, 0.3], 0.06, materials.dark);

  // ── Glazing: a tall windscreen, big cabin windows, bulged rear windows for spotting ───────────────────────────────
  part(skin(-2.66, -1.58, 0.6, Math.PI - 0.6, 0.012, 14, 18), materials.glass);
  part(skin(-1.6, -1.5, 0.08, Math.PI - 0.08, 0.016, 2, 20), materials.dark);
  part(skin(-1.48, -0.5, 0.05, 0.66, 0.012, 10, 6), materials.glass);
  for (const side of [-1, 1]) {
    const [lo, hi] = side > 0 ? [0.08, 0.64] : [Math.PI - 0.64, Math.PI - 0.08];
    part(skin(-0.38, 0.62, lo, hi, 0.02, 10, 6), materials.glass); // bubble rear windows
  }
  for (const z of [-0.6, -0.46]) part(skin(z, z + 0.06, 0.03, Math.PI - 0.03, 0.022, 1, 20), materials.dark);

  // ── Pilot's door on the left, hinged at its front edge over a dark doorway ───────────────────────────────────────
  const D0 = -1.48, D1 = -0.66, DA0 = Math.PI - 0.66, DA1 = Math.PI + 0.55;
  part(skin(D0, D1, DA0, DA1, 0.004, 8, 10), materials.dark);
  const hinge = hull(D0, Math.PI, 0.02), door = new THREE.Group(); door.name = 'cabin door'; door.position.copy(hinge); group.add(door);
  for (const [geometry, material] of [[skin(D0, D1, Math.PI - 0.05, DA1, 0.02, 8, 8), materials.paint], [skin(D0, D1, DA0, Math.PI - 0.05, 0.024, 8, 6), materials.glass],
    [skin(D0, D1, Math.PI + 0.08, Math.PI + 0.24, 0.026, 8, 2), materials.accent], [skin(D0, D1, Math.PI + 0.27, Math.PI + 0.33, 0.026, 8, 2), materials.stripe]]) {
    part(geometry.translate(-hinge.x, -hinge.y, -hinge.z), material, door);
  }
  const grip = hull(-0.8, Math.PI + 0.08, 0.05).sub(hinge); rod(grip.toArray(), grip.clone().setZ(grip.z + 0.1).toArray(), 0.015, materials.metal, door);

  // ── STOL wing: thick, cambered, constant chord with drooped tips, vortex generators and long flaps ────────────────
  const half = BRENTA.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.15, camber: 0.04, side, section: t => ({ x: mix(0.1, half, t), y: BRENTA.wingY + t * 0.12, z: BRENTA.wingLE, chord: t < 0.75 ? BRENTA.chord : mix(BRENTA.chord, BRENTA.tipChord, (t - 0.75) / 0.25) }) };
    liftingSurface(wing, [['flap', 0.05, 0.6], ['aileron', 0.64, 0.95, side]], materials.paint, materials.paint, 0.72);
    const tip = wing.section(1);
    // Drooped Hoerner-style tip: the cap curves down and back.
    part(surfaceGeometry({ ...wing, section: t => ({ x: half + t * 0.22, y: tip.y - t * t * 0.16, z: tip.z + t * 0.15, chord: tip.chord * (1 - t * 0.3) }) }, 0, 1, 0, 1, 5, 24), materials.accent);
    part(surfaceGeometry({ ...wing, thick: 0.156 }, 0.0, 1, 0, 0.12, 12, 16), materials.accent); // orange leading edge
    // A row of vortex generators along the upper leading edge.
    for (let i = 0; i < 18; i++) {
      const p = sectionPoint(wing, 0.06 + i * 0.05, 0.12, true), vg = part(new THREE.BoxGeometry(0.004, 0.035, 0.05), materials.dark);
      vg.position.set(p.x, p.y + 0.015, p.z); vg.rotation.y = (i % 2 ? 1 : -1) * 0.3;
    }
    // V-struts: front and rear lift struts meeting at the cabin floor, with a jury strut each.
    for (const dz of [0.15, 1.15]) rod([side * 0.62, -0.42, -1.55], [side * 3.1, BRENTA.wingY - 0.02, BRENTA.wingLE + dz], 0.034, materials.paint, group, 2.4);
    rod([side * 1.6, 0.35, -1.5], [side * 1.6, BRENTA.wingY - 0.06, -1.6], 0.016, materials.metal);
    const cap = part(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), materials.dark); cap.position.copy(sectionPoint(wing, 0.2, 0.28, true)).y += 0.01;
    if (side < 0) rod([-4.2, BRENTA.wingY - 0.12, -1.8], [-4.2, BRENTA.wingY - 0.12, -2.5], 0.012, materials.metal);
  }
  // Big tail for slow flight: a broad stabiliser and a tall swept fin with an orange rudder.
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.12, 2.15, t), y: 0.42, z: 3.15 + t * 0.2, chord: mix(1.1, 0.8, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.paint, 0.6);
  }
  const fin = { thick: 0.09, vertical: true, side: 1, section: t => ({ x: 0, y: 0.5 + t * 1.5, z: 2.9 + t * 0.85, chord: mix(1.45, 0.85, t) }) };
  liftingSurface(fin, [['rudder', 0.05, 1]], materials.paint, materials.accent, 0.6);
  part(surfaceGeometry({ ...fin, thick: 0.095 }, 0.72, 1, 0, 0.6, 4, 24), materials.accent); // orange fin cap
  part(surfaceGeometry({ ...fin, thick: 0.095 }, 0.6, 0.68, 0, 0.6, 2, 24), materials.stripe);
  const fillet = new THREE.Shape([new THREE.Vector2(1.6, 0.52), new THREE.Vector2(2.95, 0.52), new THREE.Vector2(2.95, 0.95)]);
  part(new THREE.ExtrudeGeometry(fillet, { depth: 0.07, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.035, 0, 0), materials.paint);
  rod([0, 1.0, -0.3], [0.05, 1.55, 0.1], 0.008, materials.dark);
  for (const side of [-1, 1]) rod([0, 1.2, 3.35], [side * 0.38, 1.24, 3.2], 0.007, materials.dark);

  // ── Tall sprung main gear on balloon tundra tyres, and a leaf-spring tailwheel ────────────────────────────────────
  const datum = 0.925 - type.groundClearance, axleY = datum + BRENTA.wheel;
  function tyre(hub, radius, width) {
    part(new THREE.CylinderGeometry(radius, radius, width, 20).rotateZ(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.TorusGeometry(radius - width * 0.42, width * 0.42, 10, 28).rotateY(Math.PI / 2), materials.rubber, hub); // balloon sidewalls
    part(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width * 1.04, 16).rotateZ(Math.PI / 2), materials.metal, hub);
  }
  for (const side of [-1, 1]) {
    const hub = new THREE.Group(); hub.name = 'main wheel'; hub.position.set(side * BRENTA.mainX, axleY, BRENTA.mainZ); group.add(hub);
    tyre(hub, BRENTA.wheel, 0.36);
    rod([side * 0.5, -0.62, BRENTA.mainZ - 0.35], [side * (BRENTA.mainX - 0.16), axleY + 0.04, BRENTA.mainZ], 0.045, materials.paint);
    rod([side * 0.5, -0.62, BRENTA.mainZ + 0.4], [side * (BRENTA.mainX - 0.16), axleY + 0.04, BRENTA.mainZ], 0.04, materials.paint);
    rod([side * 0.48, -0.66, BRENTA.mainZ], [side * (BRENTA.mainX - 0.2), axleY + 0.22, BRENTA.mainZ], 0.03, materials.dark); // bungee shock strut
  }
  const sitArm = BRENTA.tailwheelZ - BRENTA.mainZ, tailY = sitTailwheelY(axleY, BRENTA.wheel, BRENTA.tailwheel, sitArm);
  const tailHub = new THREE.Group(); tailHub.name = 'fixed tailwheel'; tailHub.position.set(0, tailY, BRENTA.tailwheelZ); group.add(tailHub);
  tyre(tailHub, BRENTA.tailwheel, 0.08);
  rod([0, 0.12, 3.75], [0, tailY + 0.06, BRENTA.tailwheelZ - 0.02], 0.03, materials.metal); // leaf spring

  // ── Three-blade propeller with a big orange spinner ───────────────────────────────────────────────────────────────
  const prop = kit.propeller([0, -0.02, -4.3], { blades: 3, radius: 1.12, chord: 0.09, spinner: 0.24, spinnerMaterial: materials.accent, materials });

  // ── Exterior lights ───────────────────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, BRENTA.span);
  for (const side of [-1, 1]) {
    const x = side * (half + 0.2), y = BRENTA.wingY + 0.03, z = BRENTA.wingLE + 0.3;
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', x, y, z);
    rig.light('strobe', '#f4fbff', x, y, z + 0.6, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.42, 4.52, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 2.03, 3.85, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#1d2a33', marks: [{ text: 'registration', z: 1.95, height: 0.5, angle: 0.12 }] });
  batchStaticMeshes(group);
  // The airframe hangs in a root the flight state positions; on the ground it turns nose-high about the main axles.
  const stance = mountTailSit(group, axleY, BRENTA.mainZ);
  const animate = createSurfaceAnimator(surfaces);
  let doorOpening = 0;
  const drive = createPropDrive([prop]);
  return {
    group: stance.root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      stance.update(dt, type, state);
      rig.update(dt, state);
      drive.update(dt, state, 8 + spool * 155, spool); // a dead engine's prop windmills, then feathers
      doorOpening = swingDoor(door, doorOpening, state, dt, -1);
      animate(dt, state);
    },
    get gearPosition() { return 1; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get door() { return doorOpening; },
    get sit() { return stance.sit; },
    get canopy() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { stance.root.visible = !enabled; },
    dispose() { disposeObject(stance.root); },
  };
}
