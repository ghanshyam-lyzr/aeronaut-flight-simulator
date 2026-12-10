import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { slideCanopy } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Alcyon T5: an original tandem-seat jet trainer. Metres; nose towards -Z, y up, tail +Z. A needle nose, a
// long tandem bubble, cheek intakes with spinning fans, a swept low wing with tip tanks, a swept tail, one nozzle and
// retractable tricycle gear. Red nose, fin and tip tanks; a blue cheat line.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const palette = { white: 'hsl(210, 20%, 95%)', accent: 'hsl(352, 70%, 46%)', stripe: 'hsl(214, 60%, 38%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A long pointed nose, a deep
// tandem cockpit section, a waisted centre between the intakes and a tail ending at the nozzle.
const HULL = [
  [-5.6, 0.02, 0.02, 0.02, -0.1, 2], [-5.2, 0.19, 0.17, 0.19, -0.08, 2], [-4.4, 0.41, 0.4, 0.42, -0.04, 2.15],
  [-3.4, 0.53, 0.57, 0.55, 0, 2.3], [-2.0, 0.58, 0.68, 0.6, 0.04, 2.4], [-0.5, 0.58, 0.7, 0.62, 0.06, 2.4],
  [0.8, 0.56, 0.64, 0.6, 0.08, 2.4], [2.2, 0.48, 0.54, 0.5, 0.1, 2.3], [3.6, 0.39, 0.44, 0.4, 0.12, 2.2],
  [4.9, 0.33, 0.36, 0.33, 0.12, 2.1], [5.5, 0.31, 0.33, 0.31, 0.12, 2],
];
export const ALCYON = Object.freeze({ span: 9.4, wingY: -0.32, wingLE: -0.95, rootChord: 2.6, tipChord: 1.1, sweep: 1.15, wheel: 0.32, noseWheel: 0.25, mainX: 1.55, mainZ: 0.55, noseZ: -3.9, slide: 0.7 });

export function createAlcyonT5() {
  const type = aircraftType('jettrainer'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, sectionPoint, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: white loft, red nose, blue cheat line, a dark anti-glare panel and a red spine to the fin ──────────────
  kit.fuselage(materials.paint);
  part(skin(-5.6, -4.35, 0, Math.PI * 2, 0.006, 12, 36), materials.accent);
  part(skin(-4.3, 5.4, -0.1, 0.02, 0.006, 60, 2), materials.stripe);
  part(skin(-4.3, 5.4, Math.PI - 0.02, Math.PI + 0.1, 0.006, 60, 2), materials.stripe);
  part(skin(-4.3, -3.45, 0.95, Math.PI - 0.95, 0.008, 6, 8), materials.dark); // anti-glare panel
  part(skin(-0.4, 3.2, 1.3, Math.PI - 1.3, 0.008, 20, 4), materials.accent); // red spine
  rod([0, -0.5, -5.55], [0, -0.48, -5.95], 0.012, materials.metal); // pitot boom
  ellipsoid([0, -0.66, 0.6], [0.16, 0.1, 0.9], materials.dark); // ventral airbrake

  // ── Long tandem bubble on rails (it slides back when parked), with a frame between the seats; cockpit tubs ───────────
  const canopy = new THREE.Group(); canopy.name = 'sliding canopy'; group.add(canopy);
  ellipsoid([0, 0.62, -2.35], [0.44, 0.5, 1.75], materials.glass, canopy, [36, 18]);
  ellipsoid([0, 0.62, -2.35], [0.45, 0.06, 1.77], materials.dark, canopy, [36, 8]);
  part(new THREE.TorusGeometry(0.47, 0.03, 6, 24, Math.PI).translate(0, 0.62, -2.2), materials.dark, canopy); // centre bow
  part(skin(-3.85, -0.75, 0.6, Math.PI - 0.6, 0.008, 14, 10), materials.dark);

  // ── Cheek intakes with a fan visible in each, both turned by the one engine ────────────────────────────────────────
  const fans = [];
  for (const side of [-1, 1]) {
    const x = side * 0.6;
    ellipsoid([x, 0.02, -0.75], [0.3, 0.38, 1.45], materials.paint);
    part(new THREE.TorusGeometry(0.27, 0.04, 8, 28).translate(x, 0.02, -2.18), materials.metal).scale.y = 1.2;
    part(new THREE.CircleGeometry(0.26, 28).rotateY(Math.PI).translate(x, 0.02, -2.08), materials.dark);
    const fan = new THREE.Group(); fan.name = 'turbofan fan'; fan.position.set(x, 0.02, -2.1); group.add(fan); fans.push(fan);
    for (let i = 0; i < 14; i++) {
      const blade = part(new THREE.BoxGeometry(0.045, 0.19, 0.02), materials.metal, fan);
      blade.position.set(-Math.sin(i * Math.PI / 7) * 0.13, Math.cos(i * Math.PI / 7) * 0.13, 0); blade.rotation.set(0, 0.45, i * Math.PI / 7);
    }
    part(new THREE.ConeGeometry(0.07, 0.12, 12).rotateX(-Math.PI / 2), materials.metal, fan);
  }
  // Nozzle: a dark tailpipe with a heat-tinted metal lip.
  part(new THREE.CylinderGeometry(0.29, 0.32, 0.5, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0.12, 5.55), materials.dark);
  part(new THREE.TorusGeometry(0.3, 0.025, 8, 28).translate(0, 0.12, 5.8), materials.metal);

  // ── Swept low wing with red tip tanks, flaps and ailerons; a swept tail ─────────────────────────────────────────────
  const half = ALCYON.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.11, camber: 0.01, side, section: t => ({ x: mix(0.15, half, t), y: ALCYON.wingY + t * 0.2, z: ALCYON.wingLE + t * ALCYON.sweep, chord: mix(ALCYON.rootChord, ALCYON.tipChord, t) }) };
    liftingSurface(wing, [['flap', 0.1, 0.55], ['aileron', 0.6, 0.95, side]], materials.paint, materials.paint, 0.74);
    const tip = wing.section(1);
    ellipsoid([side * (half + 0.05), tip.y, tip.z + tip.chord * 0.45], [0.2, 0.2, 1.1], materials.accent); // tip tank
    ellipsoid([side * (half + 0.05), tip.y, tip.z + tip.chord * 0.45 + 0.85], [0.04, 0.16, 0.25], materials.accent); // tank fin
    part(surfaceGeometry({ ...wing, thick: 0.116 }, 0.06, 0.6, 0, 0.12, 8, 16), materials.stripe); // blue leading edge
    if (side > 0) { const p = sectionPoint(wing, 0.3, 0.5, false); ellipsoid([p.x, p.y - 0.02, p.z], [0.5, 0.03, 0.35], materials.dark); }
  }
  for (const side of [-1, 1]) {
    const stab = { thick: 0.09, side, section: t => ({ x: mix(0.2, 2.1, t), y: 0.25, z: 3.85 + t * 0.75, chord: mix(1.25, 0.55, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.paint, 0.66);
  }
  const fin = { thick: 0.09, vertical: true, side: 1, section: t => ({ x: 0, y: 0.38 + t * 1.65, z: 3.2 + t * 1.35, chord: mix(1.75, 0.75, t) }) };
  liftingSurface(fin, [['rudder', 0.04, 0.92]], materials.accent, materials.accent, 0.68);
  part(surfaceGeometry({ ...fin, thick: 0.095 }, 0.45, 0.55, 0, 0.68, 2, 24), materials.stripe);
  rod([0, 0.72, 0.6], [0.02, 1.0, 1.0], 0.008, materials.dark);

  // ── Retractable tricycle gear: mains fold inward into the wing roots, the nose leg folds forward ─────────────────────
  const datum = 0.925 - type.groundClearance, legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * 0.75, ALCYON.wingY - 0.08, ALCYON.mainZ); group.add(pivot);
    const axle = new THREE.Vector3(side * (ALCYON.mainX - 0.75), datum + ALCYON.wheel - pivot.position.y, 0);
    rod([0, 0, 0], axle.toArray(), 0.05, materials.metal, pivot);
    part(new THREE.CylinderGeometry(ALCYON.wheel, ALCYON.wheel, 0.18, 24).rotateZ(Math.PI / 2).translate(axle.x, axle.y, 0), materials.rubber, pivot, 'tyre');
    part(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 16).rotateZ(Math.PI / 2).translate(axle.x, axle.y, 0), materials.metal, pivot);
    const door = part(new THREE.BoxGeometry(0.025, 0.9, 0.55), materials.paint, pivot);
    door.position.copy(axle.clone().multiplyScalar(0.5)).add(new THREE.Vector3(side * 0.1, 0, 0)); door.rotation.z = Math.atan2(axle.x, -axle.y);
    legs.push({ pivot, axis: new THREE.Vector3(0, 0, 1), stowAngle: -side * 1.5 });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -0.48, ALCYON.noseZ); group.add(nose);
  const noseAxle = new THREE.Vector3(0, datum + ALCYON.noseWheel - nose.position.y, 0.1);
  rod([0, 0, 0], noseAxle.toArray(), 0.045, materials.metal, nose);
  part(new THREE.CylinderGeometry(ALCYON.noseWheel, ALCYON.noseWheel, 0.14, 24).rotateZ(Math.PI / 2).translate(0, noseAxle.y, noseAxle.z), materials.rubber, nose, 'tyre');
  legs.push({ pivot: nose, axis: new THREE.Vector3(1, 0, 0), stowAngle: 1.5 });
  // Nose-well doors: open first, shut once the leg is home.
  for (const side of [-1, 1]) kit.gearDoor({ hinge: [-side * 0.15, -0.5, -4.6], length: 0.75, width: 0.15, side, material: materials.paint });
  const gear = createRetractableGear(legs, kit.doors);

  // ── Exterior lights: position lights on the tip tanks, strobes, and a beacon on the spine ─────────────────────────────
  const rig = createLightRig(group, ALCYON.span);
  for (const side of [-1, 1]) {
    const tip = { x: side * (half + 0.05), y: ALCYON.wingY + 0.2, z: ALCYON.wingLE + ALCYON.sweep + 0.05 };
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.27), tip.y, tip.z + 0.2);
    rig.light('strobe', '#f4fbff', side * (half + 0.27), tip.y, tip.z + 1.1, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.12, 5.85, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 0.78, 1.6, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#17324d', marks: [{ text: 'registration', z: 2.4, height: 0.4, angle: 0.22 }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces, { aerobatic: true });
  let canopyOpening = 0;
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      gear.update(dt, state);
      // One engine: both intake faces show the same fan turning the same way.
      for (const fan of fans) fan.rotation.z += dt * (12 + spool * 95);
      canopyOpening = slideCanopy(canopy, canopyOpening, state, dt, ALCYON.slide);
      animate(dt, state);
    },
    get gearPosition() { return gear.position; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get canopy() { return canopyOpening; },
    get sit() { return 0; },
    get door() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}
