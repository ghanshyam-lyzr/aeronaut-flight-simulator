import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { slideCanopy } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { mountTailSit, sitTailwheelY } from './tail-sit.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Silex A3: an original single-seat aerobatic monoplane. Metres; nose towards -Z, y up, tail +Z. A slim
// fuselage under a bubble canopy, a tapered symmetric low wing with near-full-span ailerons and a red sunburst, a big
// rudder, spatted spring-steel gear and a tailwheel; it sits nose-high on the ground.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(48, 30%, 95%)', accent: 'hsl(2, 74%, 47%)', stripe: 'hsl(46, 90%, 58%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A round cowl, a narrow cockpit
// section with a raised deck for the canopy, and a long tapered tail.
const HULL = [
  [-3.66, 0.17, 0.17, 0.17, -0.02, 2], [-3.52, 0.32, 0.31, 0.33, -0.02, 2.2], [-3.1, 0.46, 0.44, 0.48, 0.01, 2.4],
  [-2.4, 0.53, 0.53, 0.55, 0.04, 2.6], [-1.4, 0.54, 0.56, 0.56, 0.05, 2.6], [-0.5, 0.52, 0.56, 0.54, 0.06, 2.5],
  [0.3, 0.46, 0.5, 0.48, 0.08, 2.4], [1.3, 0.33, 0.4, 0.35, 0.12, 2.2], [2.5, 0.18, 0.27, 0.2, 0.2, 2.1],
  [3.4, 0.07, 0.13, 0.08, 0.26, 2], [3.66, 0.02, 0.05, 0.03, 0.28, 2],
];
export const SILEX = Object.freeze({ span: 8.2, wingY: -0.36, wingLE: -1.6, rootChord: 1.95, tipChord: 0.78, wheel: 0.28, mainX: 1.05, mainZ: -0.85, tailwheel: 0.1, tailwheelZ: 3.5, slide: 0.8 });

export function createSilexA3() {
  const type = aircraftType('aerobatic'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, sectionPoint, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: smooth loft, red cowl front, a red and yellow cheat line, cowl inlets and exhaust ───────────────────
  kit.fuselage(materials.paint);
  part(skin(-3.62, -2.85, 0, Math.PI * 2, 0.006, 10, 36), materials.accent);
  for (const [a0, a1, mat] of [[-0.06, 0.06, materials.accent], [-0.13, -0.09, materials.stripe]]) {
    part(skin(-2.85, 3.5, a0, a1, 0.006, 60, 2), mat);
    part(skin(-2.85, 3.5, Math.PI - a1, Math.PI - a0, 0.006, 60, 2), mat);
  }
  for (const side of [-1, 1]) {
    ellipsoid([side * 0.2, -0.1, -3.55], [0.1, 0.09, 0.03], materials.dark);
    rod([side * 0.4, -0.38, -2.95], [side * 0.44, -0.46, -2.62], 0.035, materials.metal);
  }
  // Turtle deck behind the cockpit, sloping down into the fin.
  ellipsoid([0, 0.48, 0.75], [0.25, 0.2, 1.65], materials.paint);

  // ── Bubble canopy over the cockpit, on rails that let it slide back over the turtle deck when parked ──────────────
  const canopy = new THREE.Group(); canopy.name = 'sliding canopy'; group.add(canopy);
  ellipsoid([0, 0.5, -0.65], [0.38, 0.46, 1.05], materials.glass, canopy, [32, 18]);
  ellipsoid([0, 0.5, -0.65], [0.395, 0.07, 1.07], materials.dark, canopy, [32, 8]); // canopy frame rail
  part(skin(-1.65, 0.35, 0.55, Math.PI - 0.55, 0.008, 12, 10), materials.dark); // cockpit tub under the glass

  // ── Wing: tapered, symmetric section, almost full-span ailerons (no flaps), red sunburst bands and tips ───────────
  const half = SILEX.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.15, camber: 0, side, section: t => ({ x: mix(0.1, half, t), y: SILEX.wingY + t * 0.05, z: SILEX.wingLE + t * 0.42, chord: mix(SILEX.rootChord, SILEX.tipChord, t) }) };
    liftingSurface(wing, [['aileron', 0.2, 0.97, side]], materials.paint, materials.accent, 0.72);
    // Red rays fanning across the upper wing, then a red tip.
    for (const [t0, t1] of [[0.18, 0.28], [0.4, 0.5], [0.62, 0.72], [0.84, 1]]) part(surfaceGeometry({ ...wing, thick: 0.156 }, t0, t1, 0, 0.72, 3, 24), materials.accent);
    const tip = wing.section(1);
    part(surfaceGeometry({ ...wing, section: t => ({ ...tip, x: half + t * 0.1, chord: tip.chord * (1 - t * 0.4), z: tip.z + tip.chord * t * 0.2 }) }, 0, 1, 0, 1, 3, 24), materials.accent);
    // Aileron spades: small balance tabs hung below the outer aileron.
    const spade = sectionPoint(wing, 0.82, 0.7, false);
    rod([spade.x, spade.y - 0.02, spade.z], [spade.x, spade.y - 0.28, spade.z + 0.05], 0.012, materials.metal);
    part(new THREE.BoxGeometry(0.01, 0.2, 0.32).translate(spade.x, spade.y - 0.36, spade.z + 0.12), materials.dark);
  }
  // Tail: a tapered symmetric stabiliser with elevators and a tall fin with a big balanced red rudder.
  for (const side of [-1, 1]) {
    const stab = { thick: 0.11, side, section: t => ({ x: mix(0.08, 1.65, t), y: 0.2, z: 2.55 + t * 0.25, chord: mix(0.95, 0.55, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.accent, 0.55);
  }
  const fin = { thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.25 + t * 1.3, z: 2.35 + t * 0.55, chord: mix(1.05, 0.62, t) }) };
  liftingSurface(fin, [['rudder', 0.02, 1]], materials.paint, materials.accent, 0.42);
  part(surfaceGeometry({ ...fin, thick: 0.105 }, 0.5, 0.6, 0, 0.42, 2, 24), materials.stripe);
  rod([0, 0.62, -0.1], [0.04, 0.95, 0.25], 0.006, materials.dark); // comm antenna

  // ── Fixed spring-steel main gear in streamlined pants, and a small tailwheel ──────────────────────────────────────
  const datum = 0.925 - type.groundClearance, axleY = datum + SILEX.wheel;
  function wheel(hub, radius, width) {
    part(new THREE.CylinderGeometry(radius, radius, width, 20).rotateZ(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width * 1.05, 14).rotateZ(Math.PI / 2), materials.metal, hub);
  }
  for (const side of [-1, 1]) {
    const hub = new THREE.Group(); hub.name = 'main wheel'; hub.position.set(side * SILEX.mainX, axleY, SILEX.mainZ); group.add(hub);
    wheel(hub, SILEX.wheel, 0.15);
    // A teardrop wheel pant, red on top, open underneath for the tyre.
    ellipsoid([0, SILEX.wheel * 0.3, 0.05], [0.13, SILEX.wheel * 0.95, 0.52], materials.paint, hub);
    ellipsoid([0, SILEX.wheel * 0.55, 0.05], [0.135, SILEX.wheel * 0.5, 0.53], materials.accent, hub);
    rod([side * 0.25, -0.5, SILEX.mainZ + 0.05], [side * (SILEX.mainX - 0.05), axleY + 0.12, SILEX.mainZ], 0.04, materials.paint, group, 2.2);
  }
  const tailY = sitTailwheelY(axleY, SILEX.wheel, SILEX.tailwheel, SILEX.tailwheelZ - SILEX.mainZ);
  const tailHub = new THREE.Group(); tailHub.name = 'fixed tailwheel'; tailHub.position.set(0, tailY, SILEX.tailwheelZ); group.add(tailHub);
  wheel(tailHub, SILEX.tailwheel, 0.05);
  rod([0, 0.05, 3.25], [0, tailY + 0.04, SILEX.tailwheelZ - 0.02], 0.02, materials.metal);

  // ── Three-blade propeller behind a red spinner ────────────────────────────────────────────────────────────────────
  const prop = kit.propeller([0, -0.02, -3.68], { blades: 3, radius: 0.98, chord: 0.085, spinner: 0.19, spinnerMaterial: materials.accent, materials });

  // ── Exterior lights ───────────────────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, SILEX.span);
  for (const side of [-1, 1]) {
    const x = side * (half + 0.1), y = SILEX.wingY + 0.06, z = SILEX.wingLE + 0.55;
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', x, y, z);
    rig.light('strobe', '#f4fbff', x, y, z + 0.4, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.3, 3.7, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 1.58, 2.75, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#1d2a33', marks: [{ text: 'registration', z: 1.25, height: 0.38, angle: 0.32 }] });
  batchStaticMeshes(group);
  const stance = mountTailSit(group, axleY, SILEX.mainZ);
  const animate = createSurfaceAnimator(surfaces, { aerobatic: true });
  let canopyOpening = 0;
  const drive = createPropDrive([prop]);
  return {
    group: stance.root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      stance.update(dt, type, state);
      rig.update(dt, state);
      drive.update(dt, state, 8 + spool * 155, spool); // a dead engine's prop windmills, then feathers
      canopyOpening = slideCanopy(canopy, canopyOpening, state, dt, SILEX.slide);
      animate(dt, state);
    },
    get gearPosition() { return 1; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get canopy() { return canopyOpening; },
    get sit() { return stance.sit; },
    get door() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { stance.root.visible = !enabled; },
    dispose() { disposeObject(stance.root); },
  };
}
