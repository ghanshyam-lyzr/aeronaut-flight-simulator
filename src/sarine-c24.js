import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { lowerAirstair } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive, cabinGlass } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Sarine C24: an original high-wing twin-turboprop commuter. Metres; nose towards -Z, y up, tail +Z. A
// rounded nose under a six-pane flight-deck glazing, a long cabin with a row of rounded windows, a high wing on a roof
// fairing, two long nacelles slung under it with six-blade props and tall main legs that fold forward into them, a
// swept T-tail and a rear left airstair door. Teal cheat line and fin, a gold pinstripe.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(200, 18%, 96%)', accent: 'hsl(165, 42%, 28%)', stripe: 'hsl(42, 70%, 57%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A blunt rounded nose, a
// constant cabin barrel and a long tail cone that sweeps up to the fin.
const HULL = [
  [-11.7, 0.05, 0.05, 0.05, -0.85, 2], [-11.45, 0.42, 0.38, 0.4, -0.8, 2.1], [-10.8, 0.88, 0.8, 0.86, -0.72, 2.2],
  [-9.8, 1.16, 1.16, 1.14, -0.62, 2.3], [-8.8, 1.3, 1.3, 1.3, -0.55, 2.3], [5.0, 1.3, 1.3, 1.3, -0.55, 2.3],
  [7.5, 1.05, 1.08, 0.95, -0.3, 2.25], [9.5, 0.7, 0.85, 0.55, 0.0, 2.2], [11.2, 0.3, 0.5, 0.25, 0.25, 2.1],
  [11.7, 0.08, 0.15, 0.08, 0.35, 2],
];
export const SARINE = Object.freeze({ span: 25.8, wingY: 0.95, wingLE: -3.6, rootChord: 3.0, tipChord: 1.45, engineX: 4.5, engineY: 0.32, propZ: -6.45, propRadius: 1.85, wheel: 0.48, noseWheel: 0.36, mainZ: -1.7, noseZ: -10.0 });

export function createSarineC24() {
  const type = aircraftType('commuter'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const cabin = cabinGlass(materials.glass); // passenger windows: lit after dark
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: white loft, a teal cheat line and gold pinstripe sweeping up the tail cone, a grey belly, a dark radome ─
  kit.fuselage(materials.paint);
  const belly = new THREE.MeshPhysicalMaterial({ color: 'hsl(205, 8%, 62%)', roughness: 0.4, metalness: 0.2, clearcoat: 0.6, side: THREE.DoubleSide });
  part(skin(-10.9, 9.6, Math.PI + 0.55, Math.PI * 2 - 0.55, 0.005, 60, 10), belly);
  part(skin(-11.7, -11.2, 0, Math.PI * 2, 0.006, 4, 36), materials.dark);
  const sweep = z => -0.3 + smooth(z, 4.5, 11.3) * 0.75;
  kit.stripe(-11.0, 11.5, sweep, 0.16, 0.007, materials.accent, 90);
  kit.stripe(-10.8, 11.5, z => sweep(z) + 0.15, 0.035, 0.007, materials.stripe, 90);
  part(skin(-10.95, -10.25, 1.0, Math.PI - 1.0, 0.008, 4, 8), materials.dark); // anti-glare panel

  // ── Glazing: six flight-deck panes, rounded cabin windows down both sides, door outlines ─────────────────────────────
  const frames = [0.55, 0.95, 1.35, Math.PI - 1.35, Math.PI - 0.95, Math.PI - 0.55];
  part(skin(-10.35, -9.6, 0.55, Math.PI - 0.55, 0.012, 8, 20), materials.glass);
  for (const a of [...frames, Math.PI / 2]) part(skin(-10.37, -9.58, a - 0.025, a + 0.025, 0.018, 4, 2), materials.dark);
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-9.15, at(0.55), 0.38, 0.22, 0.012, 3), materials.glass); // flight-deck side window
    part(porthole(-9.15, at(0.55), 0.43, 0.26, 0.006, 3), materials.dark);
    for (let z = -7.3; z < 4.7; z += 0.8) {
      part(porthole(z, at(0.3), 0.19, 0.17, 0.012), cabin);
      part(porthole(z, at(0.3), 0.23, 0.21, 0.006), materials.dark);
    }
    // Forward service door outline on each side.
    const door = [[-8.4, -8.37, 0.7, -0.5], [-7.65, -7.62, 0.7, -0.5], [-8.4, -7.62, 0.7, 0.68], [-8.4, -7.62, -0.48, -0.5]];
    for (const [z0, z1, a0, a1] of door) part(skin(z0, z1, Math.min(at(a0), at(a1)), Math.max(at(a0), at(a1)), 0.008, 2, 2), materials.dark);
  }
  // Rear left airstair door, carrying the cheat line.
  const s0 = sweep(5.8);
  const airstair = kit.airstair({ z0: 5.4, z1: 6.25, upper: 0.75, lower: 0.55, trim: [[Math.PI - s0 - 0.08, Math.PI - s0 + 0.08, materials.accent], [Math.PI - s0 - 0.168, Math.PI - s0 - 0.132, materials.stripe]] }, materials);
  // Wing-to-fuselage roof fairing, belly gear-bay fairing and antennas.
  ellipsoid([0, 0.62, -2.0], [0.95, 0.42, 4.6], materials.paint, group, [32, 14]);
  ellipsoid([0, -1.62, -0.4], [1.05, 0.38, 3.4], materials.paint, group, [32, 14]);
  rod([0, 0.95, -5.6], [0, 1.35, -5.2], 0.02, materials.dark, group, 3);
  rod([0, 0.88, 3.6], [0, 1.25, 4.0], 0.02, materials.dark, group, 3);
  rod([0, -1.84, -6.0], [0, -2.05, -5.7], 0.012, materials.dark);

  // ── High wing: tapered outer panels, long flaps, ailerons; the nacelles hang under it ────────────────────────────────
  const half = SARINE.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.16, camber: 0.025, fowler: 0.55, side, section: t => ({ x: mix(0.6, half, t), y: SARINE.wingY + t * 0.12, z: SARINE.wingLE + t * 0.65, chord: mix(SARINE.rootChord, SARINE.tipChord, t) }) };
    liftingSurface(wing, [['flap', 0.03, 0.62], ['aileron', 0.65, 0.96, side]], materials.paint, materials.paint, 0.72);
    const tip = wing.section(1);
    part(surfaceGeometry({ ...wing, section: t => ({ ...tip, x: half + t * 0.18, chord: tip.chord * (1 - t * 0.3), z: tip.z + tip.chord * t * 0.1 }) }, 0, 1, 0, 1, 3, 24), materials.accent);
    part(surfaceGeometry({ ...wing, thick: 0.166 }, 0.03, 1, 0, 0.09, 12, 12), materials.metal); // de-icing boots
  }

  // ── Nacelles under the wing: chin intake, exhaust on the outboard side, six-blade props in teal spinners ─────────────
  const props = [];
  for (const side of [-1, 1]) {
    const x = side * SARINE.engineX, y = SARINE.engineY;
    kit.pod({ x, y, z0: -6.3, z1: 1.6, w: 0.62, top: 0.7, bottom: 0.78, nose: 0.14, tail: 0.32, open: 0.42, rise: 0.4 }, materials.paint);
    kit.pod({ x, y: y + 0.005, z0: -6.31, z1: -5.3, w: 0.628, top: 0.708, bottom: 0.788, nose: 0.6, tail: 0.02, open: 0.43, rows: 6 }, materials.accent); // inlet band
    ellipsoid([x, y - 0.66, -5.75], [0.3, 0.16, 0.45], materials.paint); // chin intake lip
    ellipsoid([x, y - 0.68, -6.12], [0.22, 0.1, 0.06], materials.dark);
    ellipsoid([x + side * 0.58, y + 0.25, -2.6], [0.12, 0.17, 0.55], materials.dark); // exhaust stub
    const prop = kit.propeller([x, y, SARINE.propZ], { blades: 6, radius: SARINE.propRadius, chord: 0.13, spinner: 0.34, spinnerMaterial: materials.accent, materials });
    if (side < 0) prop.scale.x = -1; // counter-rotating: mirror the left blades' twist
    props.push(prop);
  }

  // ── Swept T-tail: teal fin with a gold band, rudder, a tailplane with elevators on top and a bullet fairing ───────────
  const fin = { thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: 0.45 + t * 4.25, z: 7.4 + t * 2.7, chord: mix(3.7, 2.05, t) }) };
  liftingSurface(fin, [['rudder', 0.05, 0.95]], materials.accent, materials.accent, 0.68);
  part(surfaceGeometry({ ...fin, thick: 0.125 }, 0.3, 0.36, 0, 0.68, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.14, vertical: true, side: 1, section: t => ({ x: 0, y: 0.6 + t * 0.7, z: mix(4.6, 7.6, t), chord: mix(3.2, 0.9, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
  const tailY = 0.45 + 4.25 + 0.08;
  for (const side of [-1, 1]) {
    const stab = { thick: 0.11, side, section: t => ({ x: mix(0.05, 4.0, t), y: tailY + t * 0.05, z: 10.0 + t * 0.85, chord: mix(2.1, 1.1, t) }) };
    liftingSurface(stab, [['elevator', 0.04, 1, side]], materials.paint, materials.paint, 0.66);
  }
  ellipsoid([0, tailY, 10.9], [0.22, 0.2, 1.5], materials.accent);

  // ── Retractable gear: tall mains under the nacelles fold forward into them, a twin-tyre look nose leg folds aft ───────
  const datum = 0.925 - type.groundClearance, legs = [];
  function wheel(parent, at, radius, width) {
    part(new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2).translate(...at), materials.rubber, parent, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 1.06, 16).rotateZ(Math.PI / 2).translate(...at), materials.metal, parent);
  }
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * SARINE.engineX, -0.25, SARINE.mainZ); group.add(pivot);
    const axleY = datum + SARINE.wheel - pivot.position.y;
    rod([0, 0, 0], [0, axleY + 0.25, 0.35], 0.1, materials.metal, pivot);
    rod([0, axleY + 0.35, 0.33], [0, axleY, 0.42], 0.075, materials.metal, pivot); // oleo
    rod([0, -0.35, -0.05], [0, axleY + 0.9, 0.5], 0.04, materials.dark, pivot); // drag brace
    wheel(pivot, [0, axleY, 0.42], SARINE.wheel, 0.36);
    const door = part(new THREE.BoxGeometry(0.03, 1.4, 0.75), materials.paint, pivot); door.position.set(side * 0.24, -0.75, 0.2);
    legs.push({ pivot, axis: new THREE.Vector3(1, 0, 0), stowAngle: 1.5 });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -1.55, SARINE.noseZ); group.add(nose);
  const noseAxle = [0, datum + SARINE.noseWheel - nose.position.y, -0.12];
  rod([0, 0, 0], [0, noseAxle[1] + 0.1, -0.1], 0.07, materials.metal, nose);
  wheel(nose, noseAxle, SARINE.noseWheel, 0.3);
  legs.push({ pivot: nose, axis: new THREE.Vector3(1, 0, 0), stowAngle: -1.5 });
  // Long nacelle well doors under each engine and a pair under the nose: open first, shut once the legs are home.
  for (const x0 of [-SARINE.engineX, SARINE.engineX]) for (const side of [-1, 1]) kit.gearDoor({ hinge: [x0 - side * 0.4, -0.3, -4.1], length: 2.5, width: 0.4, side, material: materials.paint });
  for (const side of [-1, 1]) kit.gearDoor({ hinge: [-side * 0.3, -1.7, -10.15], length: 1.3, width: 0.3, side, material: materials.paint });
  const gear = createRetractableGear(legs, kit.doors);
  for (const { pivot } of legs) batchStaticMeshes(pivot);

  // ── Exterior lights: wingtip position lights and strobes, a white tail light, beacons on the roof and belly ──────────
  const rig = createLightRig(group, SARINE.span);
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.2), SARINE.wingY + 0.12, SARINE.wingLE + 0.85);
    rig.light('strobe', '#f4fbff', side * (half + 0.2), SARINE.wingY + 0.12, SARINE.wingLE + 1.6, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.36, 11.78, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 1.1, 1.8, 1.5);
  rig.light('beacon', '#ff3a2a', 0, -2.05, 1.8, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, title: 'SARINE', emblem: { color: '#1c6b55', ring: '#e8b94a', letter: 'S' }, color: '#14473b', marks: [{ text: 'registration', z: 8.2, height: 0.7, angle: 0.4 }, { text: 'title', z: -3.5, height: 0.9, angle: 0.7 }, { text: 'emblem', fin: { x: 0.2, y: 2.6, z: 10.0, height: 1.6 } }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces);
  let stairOpening = 0;
  const drive = createPropDrive(props, { dirs: [-1, 1] });
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      gear.update(dt, state);
      drive.update(dt, state, 8 + spool * 120, spool); // counter-rotating; a dead engine's prop windmills, then feathers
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
