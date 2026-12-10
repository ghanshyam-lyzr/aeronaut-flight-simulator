import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { lowerAirstair } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive, cabinGlass } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Merla D4: an original six-seat low-wing piston twin. Metres; nose towards -Z, y up, tail +Z. A long
// baggage nose, a raked two-piece windscreen and a row of rounded cabin windows, two cowled flat-six nacelles on the
// wing with counter-rotating three-blade props, a swept fin with a dorsal fillet, a rear left airstair door and
// retractable tricycle gear: mains fold forward into the nacelles, the nose leg aft into the nose.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(40, 28%, 95%)', accent: 'hsl(352, 55%, 36%)', stripe: 'hsl(40, 58%, 60%)', tips: 'hsl(48, 92%, 56%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A pointed baggage nose, the
// windscreen rising over the cockpit, a boxy six-seat cabin and a tail cone that sweeps up into the fin.
const HULL = [
  [-4.75, 0.03, 0.03, 0.03, -0.3, 2], [-4.5, 0.22, 0.2, 0.2, -0.28, 2.1], [-4.0, 0.4, 0.34, 0.36, -0.25, 2.3],
  [-3.3, 0.54, 0.45, 0.5, -0.21, 2.5], [-2.55, 0.64, 0.72, 0.6, -0.16, 2.7], [-1.6, 0.67, 0.79, 0.64, -0.15, 2.8],
  [-0.2, 0.67, 0.79, 0.64, -0.15, 2.8], [1.0, 0.62, 0.74, 0.6, -0.12, 2.7], [2.2, 0.46, 0.56, 0.44, -0.04, 2.5],
  [3.4, 0.28, 0.4, 0.27, 0.05, 2.3], [4.5, 0.12, 0.24, 0.11, 0.12, 2.1], [4.85, 0.03, 0.08, 0.03, 0.14, 2],
];
export const MERLA = Object.freeze({ span: 11.6, wingY: -0.62, rootChord: 1.95, tipChord: 1.0, engineX: 2.05, engineY: -0.36, propZ: -2.42, propRadius: 0.95, wheel: 0.3, noseWheel: 0.22, mainZ: -0.5, noseZ: -3.55 });

export function createMerlaD4() {
  const type = aircraftType('twin'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const cabin = cabinGlass(materials.glass); // passenger windows: lit after dark
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: white loft, a maroon cheat line with a gold pinstripe sweeping up the tail cone, a maroon nose cap ─────
  kit.fuselage(materials.paint);
  part(skin(-4.75, -4.45, 0, Math.PI * 2, 0.006, 4, 36), materials.accent);
  const sweep = z => -0.32 + smooth(z, 1.2, 4.4) * 0.55;
  kit.stripe(-4.35, 4.6, sweep, 0.14, 0.006, materials.accent);
  kit.stripe(-4.2, 4.6, z => sweep(z) + 0.14, 0.035, 0.006, materials.stripe);
  // Nose baggage door outline and a dark anti-glare panel ahead of the windscreen.
  for (const side of [-1, 1]) {
    const a = side > 0 ? 0.25 : Math.PI - 0.25;
    for (const [z0, z1, a0, a1] of [[-4.05, -3.35, a - 0.3, a - 0.28], [-4.05, -3.35, a + 0.28, a + 0.3], [-4.05, -4.03, a - 0.3, a + 0.3], [-3.37, -3.35, a - 0.3, a + 0.3]]) {
      part(skin(z0, z1, Math.min(a0, a1), Math.max(a0, a1), 0.008, 2, 2), materials.dark);
    }
  }
  part(skin(-3.75, -3.2, 1.05, Math.PI - 1.05, 0.008, 4, 6), materials.dark);

  // ── Glazing: a raked two-piece windscreen, cockpit side windows and three rounded cabin windows a side ─────────────
  part(skin(-3.22, -2.5, 0.5, Math.PI - 0.5, 0.012, 10, 16), materials.glass);
  part(skin(-3.24, -2.48, Math.PI / 2 - 0.025, Math.PI / 2 + 0.025, 0.018, 6, 2), materials.dark); // centre post
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-2.12, at(0.62), 0.3, 0.24, 0.01, 3), materials.glass);
    part(porthole(-2.12, at(0.62), 0.34, 0.28, 0.005, 3), materials.dark);
    // The left side keeps its windows ahead of the rear airstair door.
    for (const z of side < 0 ? [-1.25, -0.45, 0.35] : [-1.25, -0.45, 0.35, 1.15]) {
      part(porthole(z, at(0.5), 0.27, 0.2, 0.01), cabin);
      part(porthole(z, at(0.5), 0.31, 0.24, 0.005), materials.dark);
    }
  }
  // Rear left airstair door with the cheat line carried across it.
  const airstair = kit.airstair({ z0: 0.95, z1: 1.75, upper: 0.85, lower: 0.5, trim: [[Math.PI - sweep(1.35) - 0.07, Math.PI - sweep(1.35) + 0.07, materials.accent], [Math.PI - sweep(1.35) - 0.157, Math.PI - sweep(1.35) - 0.123, materials.stripe]] }, materials);
  // Antennas: a VHF blade on the roof, a whip under the belly, and the ADF wire from cabin roof to fin.
  rod([0, 0.62, -0.6], [0.0, 0.9, -0.35], 0.012, materials.dark, group, 3);
  rod([0, -0.78, 0.6], [0, -0.98, 0.85], 0.008, materials.dark);
  rod([0, 0.64, 0.4], [0, 1.55, 3.95], 0.004, materials.dark);
  // Wing-root fillet under the cabin floor.
  ellipsoid([0, -0.62, -0.4], [0.72, 0.2, 1.45], materials.paint);

  // ── Wing: tapered, dihedral, flaps inboard and outboard of the nacelles, ailerons, maroon tips ────────────────────────
  const half = MERLA.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.15, camber: 0.02, side, section: t => ({ x: mix(0.35, half, t), y: MERLA.wingY + t * 0.36, z: -1.3 + t * 0.28, chord: mix(MERLA.rootChord, MERLA.tipChord, t) }) };
    liftingSurface(wing, [['flap', 0.06, 0.62], ['aileron', 0.64, 0.97, side]], materials.paint, materials.paint, 0.74);
    const tip = wing.section(1);
    part(surfaceGeometry({ ...wing, section: t => ({ ...tip, x: half + t * 0.12, chord: tip.chord * (1 - t * 0.35), z: tip.z + tip.chord * t * 0.12 }) }, 0, 1, 0, 1, 3, 24), materials.accent);
    part(surfaceGeometry({ ...wing, thick: 0.156 }, 0.02, 0.13, 0.05, 0.6, 3, 24), materials.dark); // root walkway
  }

  // ── Nacelles: cowled flat-sixes with cooling inlets, exhaust stacks and cowl flaps, maroon spinners ───────────────────
  const props = [];
  for (const side of [-1, 1]) {
    const x = side * MERLA.engineX, y = MERLA.engineY;
    kit.pod({ x, y, z0: -2.32, z1: 1.0, w: 0.37, top: 0.31, bottom: 0.41, nose: 0.17, tail: 0.38, open: 0.42, rise: 0.08 }, materials.paint);
    kit.pod({ x, y: y + 0.005, z0: -2.33, z1: -1.55, w: 0.375, top: 0.317, bottom: 0.416, nose: 0.4, tail: 0.02, open: 0.43, rows: 6 }, materials.accent); // cowl band
    for (const dx of [-0.16, 0.16]) ellipsoid([x + dx, y - 0.2, -2.24], [0.09, 0.055, 0.05], materials.dark); // cooling inlets
    for (const dz of [0, 0.14, 0.28]) rod([x + side * 0.37, y - 0.1, -1.6 + dz], [x + side * 0.43, y - 0.16, -1.48 + dz], 0.022, materials.dark);
    part(new THREE.BoxGeometry(0.5, 0.012, 0.12).translate(x, y - 0.4, -1.42), materials.dark); // cowl flaps
    const prop = kit.propeller([x, y, MERLA.propZ], { blades: 3, radius: MERLA.propRadius, chord: 0.08, spinner: 0.17, spinnerMaterial: materials.accent, materials });
    if (side < 0) prop.scale.x = -1; // the left prop turns the other way: mirror its blade twist
    props.push(prop);
  }

  // ── Tail: a tapered stabiliser with elevators, a swept fin with a dorsal fillet and a maroon rudder ──────────────────
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.12, 2.2, t), y: 0.12 + t * 0.05, z: 3.65 + t * 0.45, chord: mix(1.15, 0.65, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.paint, 0.62);
  }
  const fin = { thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.2 + t * 1.55, z: 3.05 + t * 1.0, chord: mix(1.55, 0.72, t) }) };
  liftingSurface(fin, [['rudder', 0.06, 0.98]], materials.paint, materials.accent, 0.64);
  part(surfaceGeometry({ ...fin, thick: 0.105 }, 0.55, 0.7, 0, 0.64, 2, 24), materials.accent);
  part(surfaceGeometry({ ...fin, thick: 0.108 }, 0.72, 0.76, 0, 0.64, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: 0.38 + t * 0.32, z: mix(1.9, 3.15, t), chord: mix(1.4, 0.6, t) }) }, 0, 1, 0, 1, 6, 20), materials.paint);

  // ── Retractable tricycle gear: mains under the nacelles fold forward into them, the nose leg folds aft ───────────────
  const datum = 0.925 - type.groundClearance, legs = [];
  function wheel(parent, at, radius, width) {
    part(new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2).translate(...at), materials.rubber, parent, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 1.06, 16).rotateZ(Math.PI / 2).translate(...at), materials.metal, parent);
  }
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * MERLA.engineX, -0.62, MERLA.mainZ); group.add(pivot);
    const axle = [0, datum + MERLA.wheel - pivot.position.y, 0.06];
    rod([0, 0, 0], [0, axle[1] + 0.1, 0.04], 0.045, materials.metal, pivot);
    rod([0, axle[1] + 0.35, 0.02], [0, axle[1] + 0.02, 0.2], 0.02, materials.metal, pivot); // torque link
    wheel(pivot, axle, MERLA.wheel, 0.17);
    const door = part(new THREE.BoxGeometry(0.02, 0.5, 0.5), materials.paint, pivot); door.position.set(side * 0.13, axle[1] * 0.45, 0.02);
    legs.push({ pivot, axis: new THREE.Vector3(1, 0, 0), stowAngle: 1.5 });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -0.58, MERLA.noseZ); group.add(nose);
  const noseAxle = [0, datum + MERLA.noseWheel - nose.position.y, -0.08];
  rod([0, 0, 0], [0, noseAxle[1] + 0.08, -0.06], 0.04, materials.metal, nose);
  wheel(nose, noseAxle, MERLA.noseWheel, 0.12);
  legs.push({ pivot: nose, axis: new THREE.Vector3(1, 0, 0), stowAngle: -1.5 });
  // Wheel-well doors: a pair under each nacelle and under the nose; they open first and shut once the legs are home.
  for (const x0 of [-MERLA.engineX, MERLA.engineX]) for (const side of [-1, 1]) kit.gearDoor({ hinge: [x0 - side * 0.24, -0.68, -1.25], length: 0.85, width: 0.24, side, material: materials.paint });
  for (const side of [-1, 1]) kit.gearDoor({ hinge: [-side * 0.18, -0.66, -3.75], length: 0.85, width: 0.18, side, material: materials.paint });
  const gear = createRetractableGear(legs, kit.doors);
  for (const { pivot } of legs) batchStaticMeshes(pivot);

  // ── Exterior lights: wingtip position lights and strobes, a white tail light, beacons on the fin and belly ───────────
  const rig = createLightRig(group, MERLA.span);
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.14), MERLA.wingY + 0.36, -0.9);
    rig.light('strobe', '#f4fbff', side * (half + 0.14), MERLA.wingY + 0.36, -0.5, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.14, 4.9, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 1.78, 4.2, 1.5);
  rig.light('beacon', '#ff3a2a', 0, -0.84, -0.2, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#5a1622', marks: [{ text: 'registration', z: 2.75, height: 0.36, angle: 0.38 }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces);
  let stairOpening = 0;
  const drive = createPropDrive(props, { dirs: [-1, 1], disc: 0.2 });
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      gear.update(dt, state);
      // Counter-rotating props: the right one turns clockwise seen from behind, the left one the other way.
      drive.update(dt, state, 8 + spool * 150, spool); // counter-rotating; a dead engine's prop windmills, then feathers
      stairOpening = lowerAirstair(airstair, stairOpening, state, dt);
      animate(dt, state);
    },
    get gearPosition() { return gear.position; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get airstair() { return stairOpening; },
    get sit() { return 0; },
    get door() { return null; }, get canopy() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}
