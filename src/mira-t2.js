import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { swingDoor } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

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
export const MIRA = Object.freeze({ span: 11.3, wingY: 0.97, wingLE: -1.95, rootChord: 1.6, tipChord: 1.1, tailZ: 2.85, wheel: 0.3, noseWheel: 0.24 });

export function createMiraT2() {
  const type = aircraftType('trainer'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials({ white: palette.white, accent: palette.blue, stripe: palette.lime, glass: palette.glass, tips: palette.tips });
  const kit = createHdKit(group, HULL), { surfaces, hull, part, skin, rod, ellipsoid, sectionPoint, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: one smooth loft, the cowl inlets and exhaust, and a sweeping two-tone cheat line ──────────────────────
  kit.fuselage(materials.paint);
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
  const prop = kit.propeller([0, -0.02, -4.0], { blades: 2, radius: 0.95, chord: 0.085, spinner: 0.21, spinnerMaterial: materials.accent, materials });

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
  addLiveryDecals(kit, group, { registration: type.registration, color: '#17324d', marks: [{ text: 'registration', z: 1.45, height: 0.46, angle: 0.14 }] });
  batchStaticMeshes(group);

  const animate = createSurfaceAnimator(surfaces);
  let doorOpening = 0;
  const drive = createPropDrive([prop]);
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      drive.update(dt, state, 8 + spool * 155, spool); // a dead engine's prop windmills, then feathers
      // Past about a third of power the blades smear into a faint disc.
      doorOpening = swingDoor(door, doorOpening, state, dt, -1);
      animate(dt, state);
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
