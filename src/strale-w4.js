import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { slideCanopy } from './sliding-canopy.js';
import { batchStaticMeshes } from './static-batch.js';
import { mountTailSit, sitTailwheelY } from './tail-sit.js';
import { createExhaustFlames } from './exhaust-flames.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Strale W4: an original radial-engine warbird. Metres; nose towards -Z, y up, tail +Z. A big radial in a
// drum cowl, a long fuselage under a bubble canopy, an elliptical-looking low wing, wide-track gear that folds inward
// into the wing and a tailwheel that folds aft. Olive drab over ivory, yellow cowl lip and fuselage band.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(48, 26%, 88%)', accent: 'hsl(84, 22%, 30%)', stripe: 'hsl(45, 72%, 58%)', tips: 'hsl(48, 92%, 56%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. The hull starts at the radial's
// full diameter behind the cowl and tapers through a long cockpit section to a slim tail.
const HULL = [
  [-4.35, 0.78, 0.78, 0.8, 0, 2.05], [-3.4, 0.79, 0.81, 0.83, 0.02, 2.15], [-2.4, 0.73, 0.8, 0.8, 0.04, 2.25],
  [-1.2, 0.65, 0.76, 0.74, 0.06, 2.35], [0, 0.55, 0.7, 0.64, 0.08, 2.35], [1.4, 0.4, 0.55, 0.48, 0.12, 2.2],
  [2.8, 0.24, 0.38, 0.3, 0.18, 2.1], [4.2, 0.1, 0.2, 0.14, 0.26, 2], [4.9, 0.03, 0.06, 0.05, 0.3, 2],
];
export const STRALE = Object.freeze({ span: 11.3, wingY: -0.45, wingLE: -1.75, rootChord: 2.3, tipChord: 0.95, wheel: 0.36, mainX: 2.0, mainZ: -1.35, tailwheel: 0.15, tailwheelZ: 4.25, cowlZ: -4.55, cowlR: 0.83, slide: 0.9 });

export function createStraleW4() {
  const type = aircraftType('warbird'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, sectionPoint, surfaceGeometry, liftingSurface } = kit;

  // ── Fuselage: ivory loft, olive drab over the top, a yellow band aft, exhaust stacks and a belly scoop ───────────────
  kit.fuselage(materials.paint);
  part(skin(-4.35, 4.85, 0.32, Math.PI - 0.32, 0.006, 64, 18), materials.accent);
  part(skin(2.2, 2.55, 0, Math.PI * 2, 0.008, 3, 36), materials.stripe); // yellow identification band
  ellipsoid([0, -0.78, -0.6], [0.32, 0.22, 1.3], materials.accent); // belly radiator scoop
  part(skin(-0.15, 0.1, Math.PI * 1.3, Math.PI * 1.7, 0.03, 2, 8), materials.dark);

  // ── Radial engine: a drum cowl with a yellow lip, nine cylinder heads on a dark crankcase, exhaust stubs ──────────
  const { cowlZ: front, cowlR } = STRALE;
  part(new THREE.CylinderGeometry(cowlR, 0.8, 0.95, 40, 1, true).rotateX(-Math.PI / 2).translate(0, 0, front + 0.47), materials.accent);
  part(new THREE.TorusGeometry(cowlR - 0.01, 0.05, 10, 40).translate(0, 0, front), materials.stripe);
  part(new THREE.CircleGeometry(cowlR * 0.97, 40).rotateY(Math.PI).translate(0, 0, front + 0.3), materials.dark);
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9, head = part(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 12), materials.metal);
    head.position.set(Math.sin(a) * cowlR * 0.66, Math.cos(a) * cowlR * 0.66, front + 0.2); head.rotation.z = -a;
    for (let f = 0; f < 3; f++) { const fin = part(new THREE.TorusGeometry(0.125, 0.008, 4, 14), materials.metal); fin.position.copy(head.position).setZ(front + 0.12 + f * 0.07); }
  }
  part(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 18).rotateX(Math.PI / 2).translate(0, 0, front + 0.18), materials.metal); // crankcase nose
  const outlets = [];
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const y = -0.245 + i * 0.16, z = front + 1.6;
    rod([side * (cowlR - 0.05), y + 0.04, z - 0.28], [side * (cowlR + 0.02), y, z], 0.045, materials.dark);
    outlets.push([side * (cowlR + 0.07), y, z + 0.06]);
  }
  const exhaust = createExhaustFlames(group, outlets, 0.34);

  // ── Canopy: a bubble on rails that slides back over the turtle deck when parked; a cockpit tub under it ────────────
  const canopy = new THREE.Group(); canopy.name = 'sliding canopy'; group.add(canopy);
  ellipsoid([0, 0.74, -0.25], [0.42, 0.48, 1.05], materials.glass, canopy, [32, 18]);
  ellipsoid([0, 0.74, -0.25], [0.43, 0.06, 1.07], materials.dark, canopy, [32, 8]);
  part(skin(-1.25, 0.75, 0.6, Math.PI - 0.6, 0.008, 12, 10), materials.dark);
  ellipsoid([0, 0.66, 1.25], [0.24, 0.22, 1.7], materials.accent); // turtle deck into the fin

  // ── Wing: an olive low wing whose chord narrows elliptically to rounded yellow tips, with flaps, ailerons, gear bays ─
  const half = STRALE.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.14, camber: 0.015, side, section: t => {
      const e = Math.sqrt(Math.max(0.02, 1 - (t * 0.96) ** 2)), chord = mix(STRALE.tipChord * 0.4, STRALE.rootChord, e);
      return { x: mix(0.1, half, t), y: STRALE.wingY + t * 0.42, z: STRALE.wingLE + (STRALE.rootChord - chord) * 0.3, chord };
    } };
    liftingSurface(wing, [['flap', 0.08, 0.45], ['aileron', 0.55, 0.92, side]], materials.accent, materials.accent, 0.74);
    part(surfaceGeometry({ ...wing, thick: 0.15 }, 0.9, 1, 0, 1, 3, 24), materials.stripe); // yellow tips
    const bay = sectionPoint(wing, 0.2, 0.3, false); // dark wheel well in the wing root underside
    ellipsoid([bay.x, bay.y - 0.01, bay.z], [0.55, 0.04, 0.4], materials.dark);
    if (side < 0) rod([-4.2, STRALE.wingY + 0.25, -1.3], [-4.2, STRALE.wingY + 0.25, -2.0], 0.014, materials.metal); // pitot
  }
  // Tail: tapered stabiliser with elevators, tall fin with an olive rudder and a yellow tip.
  for (const side of [-1, 1]) {
    const stab = { thick: 0.11, side, section: t => ({ x: mix(0.1, 2.1, t), y: 0.25, z: 3.5 + t * 0.35, chord: mix(1.2, 0.6, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.accent, materials.accent, 0.62);
  }
  const fin = { thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.35 + t * 1.45, z: 3.25 + t * 0.85, chord: mix(1.35, 0.7, t) }) };
  liftingSurface(fin, [['rudder', 0.04, 1]], materials.accent, materials.accent, 0.6);
  part(surfaceGeometry({ ...fin, thick: 0.105 }, 0.85, 1, 0, 0.6, 2, 24), materials.stripe);
  rod([0, 0.98, 0.6], [0.02, 1.35, 1.3], 0.008, materials.dark); // aerial mast

  // ── Wide-track main gear folding inward into the wing, with doors; a tailwheel folding aft into the tail ─────────────
  const datum = 0.925 - type.groundClearance, axleY = datum + STRALE.wheel, legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * 1.05, -0.55, STRALE.mainZ); group.add(pivot);
    const axle = new THREE.Vector3(side * (STRALE.mainX - 1.05), axleY + 0.55, 0);
    rod([0, 0, 0], axle.toArray(), 0.06, materials.metal, pivot);
    rod([side * 0.1, -0.05, 0.25], axle.clone().multiplyScalar(0.55).toArray(), 0.025, materials.metal, pivot); // side brace
    part(new THREE.CylinderGeometry(STRALE.wheel, STRALE.wheel, 0.2, 24).rotateZ(Math.PI / 2).translate(axle.x, axle.y, 0), materials.rubber, pivot, 'tyre');
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 16).rotateZ(Math.PI / 2).translate(axle.x, axle.y, 0), materials.metal, pivot);
    const door = part(new THREE.BoxGeometry(0.03, 1.05, 0.62), materials.paint, pivot); // leg door
    door.position.copy(axle.clone().multiplyScalar(0.5)).add(new THREE.Vector3(side * 0.12, 0.05, 0)); door.rotation.z = Math.atan2(axle.x, -axle.y);
    legs.push({ pivot, axis: new THREE.Vector3(0, 0, 1), stowAngle: -side * 1.5 });
  }
  const tailY = sitTailwheelY(axleY, STRALE.wheel, STRALE.tailwheel, STRALE.tailwheelZ - STRALE.mainZ);
  const tail = new THREE.Group(); tail.name = 'retractable tailwheel'; tail.position.set(0, -0.05, STRALE.tailwheelZ - 0.25); group.add(tail);
  const tailAxle = new THREE.Vector3(0, tailY + 0.05, 0.25);
  rod([0, 0, 0], tailAxle.toArray(), 0.035, materials.metal, tail);
  part(new THREE.CylinderGeometry(STRALE.tailwheel, STRALE.tailwheel, 0.08, 16).rotateZ(Math.PI / 2).translate(0, tailAxle.y, tailAxle.z), materials.rubber, tail, 'tyre');
  legs.push({ pivot: tail, axis: new THREE.Vector3(1, 0, 0), stowAngle: -1.5 });
  const gear = createRetractableGear(legs);

  // ── Four-blade propeller behind a big olive spinner ───────────────────────────────────────────────────────────────
  const prop = kit.propeller([0, 0, front - 0.25], { blades: 4, radius: 1.62, chord: 0.12, spinner: 0.3, spinnerMaterial: materials.accent, materials });

  // ── Period position lights only ───────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, STRALE.span);
  for (const side of [-1, 1]) rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.05), STRALE.wingY + 0.44, STRALE.wingLE + 1.2);
  rig.light('nav', '#fff6df', 0, 0.3, 4.95, 0.8);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#2c3520', marks: [{ text: 'registration', z: 1.6, height: 0.44, angle: -0.28 }] });
  batchStaticMeshes(group);
  const stance = mountTailSit(group, axleY, STRALE.mainZ);
  const animate = createSurfaceAnimator(surfaces, { aerobatic: true });
  let canopyOpening = 0;
  const drive = createPropDrive([prop]);
  return {
    group: stance.root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      stance.update(dt, type, state);
      rig.update(dt, state);
      exhaust.update(dt, state, spool);
      gear.update(dt, state);
      drive.update(dt, state, 8 + spool * 155, spool); // a dead engine's prop windmills, then feathers
      canopyOpening = slideCanopy(canopy, canopyOpening, state, dt, STRALE.slide);
      animate(dt, state);
    },
    get gearPosition() { return gear.position; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get canopy() { return canopyOpening; },
    get sit() { return stance.sit; },
    get exhaustFlames() { return exhaust.strength; },
    get door() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    setCockpit(enabled) { stance.root.visible = !enabled; },
    dispose() { disposeObject(stance.root); },
  };
}
