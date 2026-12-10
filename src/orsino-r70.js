import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { SPOILER_ANGLE, groundSpoilerPosition, reverserPosition, speedbrakePosition } from './fleet-models.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive, cabinGlass } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Orsino R70: an original 70-seat regional jet. Metres; nose towards -Z, y up, tail +Z. A long pointed
// nose with four-pane flight-deck glazing, a slim cabin with rounded windows, a swept low wing with a kinked trailing
// edge and winglets, two turbofans on pylons either side of the rear fuselage, a swept T-tail, ground spoilers,
// reverser sleeves and retractable gear: twin-wheel mains fold inward into the belly, the nose leg forward.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(210, 22%, 96%)', accent: 'hsl(222, 45%, 26%)', stripe: 'hsl(10, 75%, 58%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A long pointed nose, a
// constant cabin barrel and a tail cone that sweeps up under the engines to the APU exhaust.
const HULL = [
  [-15.5, 0.05, 0.05, 0.05, -1.0, 2], [-15.15, 0.5, 0.42, 0.48, -0.95, 2], [-14.3, 1.0, 0.92, 1.0, -0.82, 2],
  [-13.2, 1.32, 1.3, 1.35, -0.65, 2], [-12.0, 1.42, 1.45, 1.45, -0.55, 2], [6.0, 1.42, 1.45, 1.45, -0.55, 2],
  [9.5, 1.15, 1.3, 1.0, -0.3, 2], [12.8, 0.7, 0.95, 0.5, 0.1, 2], [15.0, 0.25, 0.4, 0.15, 0.45, 2], [15.5, 0.08, 0.12, 0.06, 0.5, 2],
];
export const ORSINO = Object.freeze({ span: 25, wingY: -1.45, wingLE: -3.4, sweep: 4.6, engineX: 2.45, engineY: 0.65, engineZ: 7.3, fan: 0.7, engineLength: 3.1, wheel: 0.42, noseWheel: 0.3, mainX: 2.3, mainZ: 0.55, noseZ: -13.0 });

export function createOrsinoR70() {
  const type = aircraftType('regional'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const cabin = cabinGlass(materials.glass); // passenger windows: lit after dark
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;
  const grey = new THREE.MeshPhysicalMaterial({ color: 'hsl(210, 8%, 66%)', roughness: 0.42, metalness: 0.25, clearcoat: 0.5, side: THREE.DoubleSide });
  const well = new THREE.MeshStandardMaterial({ color: 'hsl(210, 8%, 42%)', roughness: 0.7, side: THREE.DoubleSide });

  // ── Fuselage: white loft, navy lower hull, a coral pinstripe sweeping up the tail cone, grey wing-to-body fairing ─────
  kit.fuselage(materials.paint);
  part(skin(-14.9, 14.6, Math.PI + 0.3, Math.PI * 2 - 0.3, 0.005, 72, 14), materials.accent);
  kit.stripe(-14.6, 15.2, z => -0.2 + smooth(z, 6, 15) * 0.55, 0.05, 0.007, materials.stripe, 80);
  part(skin(-14.25, -13.75, 1.0, Math.PI - 1.0, 0.008, 4, 8), materials.dark); // anti-glare panel
  ellipsoid([0, -1.78, -0.6], [1.25, 0.5, 5.2], grey, group, [32, 14]);
  ellipsoid([0, 0.5, 15.45], [0.07, 0.07, 0.12], materials.dark); // APU exhaust

  // ── Glazing: four flight-deck panes, rounded cabin windows, door outlines ────────────────────────────────────────────
  part(skin(-13.95, -13.15, 0.5, Math.PI - 0.5, 0.012, 8, 20), materials.glass);
  for (const a of [0.5, 1.05, Math.PI / 2, Math.PI - 1.05, Math.PI - 0.5]) part(skin(-13.97, -13.13, a - 0.03, a + 0.03, 0.018, 4, 2), materials.dark);
  const outline = (z0, z1, a0, a1, side) => {
    const at = a => side > 0 ? a : Math.PI - a;
    for (const [s0, s1, b0, b1] of [[z0, z0 + 0.03, a0, a1], [z1 - 0.03, z1, a0, a1], [z0, z1, a1 - 0.03, a1], [z0, z1, a0, a0 + 0.03]]) {
      part(skin(s0, s1, Math.min(at(b0), at(b1)), Math.max(at(b0), at(b1)), 0.008, 2, 2), materials.dark);
    }
  };
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-12.6, at(0.5), 0.36, 0.2, 0.012, 3), materials.glass);
    part(porthole(-12.6, at(0.5), 0.41, 0.24, 0.006, 3), materials.dark);
    outline(-11.85, -11.0, -0.62, 0.62, side); // forward door
    outline(5.0, 5.75, -0.55, 0.55, side); // aft door
    for (let z = -10.4; z < 4.6; z += 0.78) {
      part(porthole(z, at(0.22), 0.17, 0.14, 0.012), cabin);
      part(porthole(z, at(0.22), 0.21, 0.18, 0.006), materials.dark);
    }
  }
  rod([0, 0.88, -6], [0, 1.3, -5.6], 0.025, materials.dark, group, 3); // VHF blade antennas
  rod([0, -1.98, 3], [0, -2.25, 3.3], 0.025, materials.dark, group, 3);

  // ── Swept low wing with a kinked trailing edge, flaps, ailerons, ground spoilers and blended winglets ───────────────
  const half = ORSINO.span / 2, spoilers = [];
  for (const side of [-1, 1]) {
    const chord = t => t < 0.3 ? mix(4.6, 2.9, t / 0.3) : mix(2.9, 1.2, (t - 0.3) / 0.7);
    const wing = { thick: 0.12, camber: 0.02, fowler: 0.7, side, section: t => ({ x: mix(0.9, half, t), y: ORSINO.wingY + t * 0.75, z: ORSINO.wingLE + t * ORSINO.sweep, chord: chord(t) }) };
    liftingSurface(wing, [['flap', 0.06, 0.6], ['aileron', 0.63, 0.94, side]], materials.paint, materials.paint, 0.74);
    spoilers.push(kit.spoiler(wing, 0.12, 0.58, 0.46, 0.73, materials.paint, well));
    kit.slat(wing, 0.08, 0.5, 0.08, materials.paint); kit.slat(wing, 0.52, 0.97, 0.08, materials.paint); // leading-edge slats
    const tip = wing.section(1);
    part(surfaceGeometry({ thick: 0.1, vertical: true, side, section: t => ({ x: half + 0.05 + t * 0.12, y: tip.y + 0.02 + t * 1.4, z: tip.z + 0.1 + t * 0.95, chord: mix(tip.chord * 0.95, 0.5, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
    for (const t of [0.2, 0.38, 0.56]) { // flap-track fairings
      const s = wing.section(t);
      ellipsoid([side * s.x, s.y - 0.12, s.z + s.chord * 0.85], [0.12, 0.14, 0.9], grey, group, [12, 8]);
    }
  }

  // ── Rear-mounted turbofans on short pylons ──────────────────────────────────────────────────────────────────────────
  const engines = [];
  for (const side of [-1, 1]) {
    engines.push(kit.turbofan({ x: side * ORSINO.engineX, y: ORSINO.engineY, z: ORSINO.engineZ, radius: ORSINO.fan, length: ORSINO.engineLength, blades: 20 }, materials));
    part(surfaceGeometry({ thick: 0.12, side, section: t => ({ x: mix(0.8, 1.9, t), y: ORSINO.engineY - 0.05, z: ORSINO.engineZ + 0.6, chord: 1.9 }) }, 0, 1, 0, 1, 4, 20), materials.paint);
  }

  // ── Swept T-tail: navy fin with a coral band, rudder, tailplane and elevators on top, a bullet fairing ───────────────
  const fin = { thick: 0.11, vertical: true, side: 1, section: t => ({ x: 0, y: 0.7 + t * 4.8, z: 10.6 + t * 3.6, chord: mix(4.2, 2.4, t) }) };
  liftingSurface(fin, [['rudder', 0.06, 0.95]], materials.accent, materials.accent, 0.7);
  part(surfaceGeometry({ ...fin, thick: 0.115 }, 0.36, 0.42, 0, 0.7, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: 0.8 + t * 0.5, z: mix(8.2, 10.8, t), chord: mix(2.8, 0.8, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
  const tailY = 0.7 + 4.8 + 0.06;
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.05, 4.6, t), y: tailY + t * 0.08, z: 13.9 + t * 1.6, chord: mix(2.5, 1.1, t) }) };
    liftingSurface(stab, [['elevator', 0.04, 1, side]], materials.paint, materials.paint, 0.66);
  }
  ellipsoid([0, tailY, 14.6], [0.2, 0.2, 1.6], materials.accent);

  // ── Retractable gear: twin-wheel mains fold inward into the belly, the twin-wheel nose leg folds forward ─────────────
  const datum = 0.925 - type.groundClearance, legs = [];
  function wheel(parent, at, radius, width, name = 'tyre') {
    part(new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2).translate(...at), materials.rubber, parent, name);
    part(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width * 1.06, 16).rotateZ(Math.PI / 2).translate(...at), materials.metal, parent);
  }
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * ORSINO.mainX, -1.55, ORSINO.mainZ); group.add(pivot);
    const axle = [side * 0.25, datum + ORSINO.wheel - pivot.position.y, 0];
    rod([0, 0, 0], [axle[0], axle[1] + 0.1, 0], 0.09, materials.metal, pivot);
    rod([0, 0, 0], [axle[0] * 0.5, axle[1] * 0.5, -0.5], 0.04, materials.dark, pivot); // side brace
    wheel(pivot, [axle[0] + side * 0.2, axle[1], 0], ORSINO.wheel, 0.28);
    wheel(pivot, [axle[0] - side * 0.2, axle[1], 0], ORSINO.wheel, 0.28, ''); // inner wheel of the pair
    const door = part(new THREE.BoxGeometry(0.03, 0.75, 0.9), materials.paint, pivot); door.position.set(axle[0] + side * 0.4, axle[1] * 0.35, 0); door.rotation.z = side * 0.15;
    legs.push({ pivot, axis: new THREE.Vector3(0, 0, 1), stowAngle: -side * 1.5 });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -1.7, ORSINO.noseZ); group.add(nose);
  const noseY = datum + ORSINO.noseWheel - nose.position.y;
  rod([0, 0, 0], [0, noseY + 0.05, 0.08], 0.06, materials.metal, nose);
  wheel(nose, [0.14, noseY, 0.1], ORSINO.noseWheel, 0.18);
  wheel(nose, [-0.14, noseY, 0.1], ORSINO.noseWheel, 0.18, '');
  legs.push({ pivot: nose, axis: new THREE.Vector3(1, 0, 0), stowAngle: 1.5 });
  // Nose-well doors (the mains fold into open wells in the wing roots, as on the type's real cousins).
  for (const side of [-1, 1]) kit.gearDoor({ hinge: [-side * 0.25, -1.95, -13.8], length: 0.8, width: 0.25, side, material: materials.paint });
  const gear = createRetractableGear(legs, kit.doors);
  for (const { pivot } of legs) batchStaticMeshes(pivot);

  // ── Exterior lights ─────────────────────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, ORSINO.span), tipY = ORSINO.wingY + 0.75, tipZ = ORSINO.wingLE + ORSINO.sweep;
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.12), tipY, tipZ + 0.15);
    rig.light('strobe', '#f4fbff', side * (half + 0.12), tipY, tipZ + 0.9, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.5, 15.6, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 0.98, -1.0, 1.5);
  rig.light('beacon', '#ff3a2a', 0, -2.05, 6.4, 1);

  addLiveryDecals(kit, group, { registration: type.registration, title: 'ORSINO', emblem: { color: '#1e2f57', ring: '#ef7b5c', letter: 'O' }, color: '#1e2f57', marks: [{ text: 'registration', z: 11.6, height: 0.6, angle: -0.1 }, { text: 'title', z: -6.5, height: 1.1, angle: 0.62 }, { text: 'emblem', fin: { x: 0.21, y: 3.1, z: 13.7, height: 1.5 } }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces, { slats: kit.slats });
  let spoilerPosition = 0, airbrake = 0, reverserOpen = 0;
  const drive = createPropDrive(engines.map(e => e.fan), { feather: false });
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      gear.update(dt, state);
      drive.update(dt, state, 12 + spool * 95); // a dead engine's fan winds down to a windmill
      reverserOpen = reverserPosition(reverserOpen, state, spool, dt);
      for (const { sleeve, travel } of engines) sleeve.position.z = reverserOpen * travel;
      spoilerPosition = groundSpoilerPosition(spoilerPosition, state, spool, dt);
      // The same panels serve as speedbrakes in flight: they show whichever stands higher.
      airbrake = speedbrakePosition(airbrake, state, dt);
      for (const { pivot, axis } of spoilers) pivot.quaternion.setFromAxisAngle(axis, -Math.max(spoilerPosition, airbrake) * SPOILER_ANGLE);
      animate(dt, state);
    },
    get gearPosition() { return gear.position; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get spoilers() { return Math.max(spoilerPosition, airbrake); },
    get reversers() { return reverserOpen; },
    get sit() { return 0; },
    get door() { return null; }, get canopy() { return null; }, get airstair() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}
