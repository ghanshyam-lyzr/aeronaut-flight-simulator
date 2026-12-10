import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { SPOILER_ANGLE, groundSpoilerPosition, reverserPosition, speedbrakePosition } from './fleet-models.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Aven W280: an original twin-engine wide-body airliner. Metres; nose towards -Z, y up, tail +Z. A smooth
// rounded nose with four big flight-deck panes, a long wide cabin with two rows of door outlines and a band of
// windows, a long swept wing that bends upward towards raked tips, two huge turbofans under it, a tall teal fin, ground
// spoilers, reverser sleeves and retractable gear: four-wheel bogies fold inward into the belly, the nose leg forward.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(195, 20%, 96%)', accent: 'hsl(186, 52%, 24%)', stripe: 'hsl(36, 70%, 56%)', tips: 'hsl(0, 0%, 96%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A blunt rounded nose, a long
// round barrel and a tail cone that sweeps up to the APU.
const HULL = [
  [-28.3, 0.06, 0.06, 0.06, -1.7, 2], [-27.8, 0.95, 0.85, 0.9, -1.55, 2], [-26.6, 1.9, 1.8, 1.95, -1.3, 2],
  [-24.8, 2.55, 2.55, 2.6, -1.05, 2], [-22.3, 2.85, 2.9, 2.9, -0.9, 2], [16.0, 2.85, 2.9, 2.9, -0.9, 2],
  [21.0, 2.3, 2.5, 2.0, -0.4, 2], [25.0, 1.35, 1.7, 0.9, 0.4, 2], [27.6, 0.5, 0.7, 0.3, 0.95, 2], [28.3, 0.15, 0.2, 0.12, 1.05, 2],
];
export const AVEN = Object.freeze({ span: 60, wingY: -1.5, wingLE: -8.6, sweep: 13.5, engineX: 9, engineY: -2.4, engineZ: -10.2, fan: 1.8, engineLength: 6, wheel: 0.65, noseWheel: 0.5, mainX: 4.2, mainZ: 0.5, noseZ: -24.0 });

export function createAvenW280() {
  const type = aircraftType('widebody'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;
  const grey = new THREE.MeshPhysicalMaterial({ color: 'hsl(205, 8%, 68%)', roughness: 0.42, metalness: 0.25, clearcoat: 0.5, side: THREE.DoubleSide });
  const well = new THREE.MeshStandardMaterial({ color: 'hsl(210, 8%, 42%)', roughness: 0.7, side: THREE.DoubleSide });

  // ── Fuselage: white loft, a teal swoosh with a gold edge rising from the belly to the tail, grey belly fairing ────────
  kit.fuselage(materials.paint);
  const swoosh = z => -1.25 + smooth(z, -4, 24) * 1.95;
  kit.stripe(-6, 27.8, swoosh, 0.42, 0.01, materials.accent, 90);
  kit.stripe(-6, 27.8, z => swoosh(z) + 0.24, 0.05, 0.01, materials.stripe, 90);
  part(skin(-27.0, -26.2, 1.0, Math.PI - 1.0, 0.01, 4, 8), materials.dark); // anti-glare panel
  ellipsoid([0, -3.3, -2.5], [2.6, 1.1, 11.5], grey, group, [36, 16]);
  ellipsoid([0, 1.05, 28.3], [0.12, 0.12, 0.16], materials.dark); // APU exhaust

  // ── Glazing: four big flight-deck panes, a band of rounded windows, four door outlines a side ───────────────────────
  part(skin(-26.85, -25.6, 0.62, Math.PI - 0.62, 0.016, 8, 20), materials.glass);
  for (const a of [0.62, 1.12, Math.PI / 2, Math.PI - 1.12, Math.PI - 0.62]) part(skin(-26.88, -25.57, a - 0.025, a + 0.025, 0.024, 4, 2), materials.dark);
  const doors = [[-22.6, -21.5], [-8.6, -7.5], [6.0, 7.1], [17.6, 18.6]];
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-25.0, at(0.52), 0.55, 0.16, 0.016, 3), materials.glass);
    part(porthole(-25.0, at(0.52), 0.62, 0.19, 0.008, 3), materials.dark);
    for (const [z0, z1] of doors) {
      for (const [s0, s1, b0, b1] of [[z0, z0 + 0.05, -0.42, 0.38], [z1 - 0.05, z1, -0.42, 0.38], [z0, z1, 0.34, 0.38], [z0, z1, -0.42, -0.38]]) {
        part(skin(s0, s1, Math.min(at(b0), at(b1)), Math.max(at(b0), at(b1)), 0.01, 2, 2), materials.dark);
      }
    }
    for (let z = -20.6; z < 17.2; z += 1.08) {
      if (doors.some(([z0, z1]) => z > z0 - 0.5 && z < z1 + 0.5)) continue;
      part(porthole(z, at(0.24), 0.2, 0.1, 0.014), materials.glass);
      part(porthole(z, at(0.24), 0.25, 0.125, 0.007), materials.dark);
    }
  }
  rod([0, 1.95, -12], [0, 2.55, -11.4], 0.04, materials.dark, group, 3); // antennas
  rod([0, 1.95, 4], [0, 2.5, 4.5], 0.04, materials.dark, group, 3);

  // ── Long swept wing bending up towards raked tips: flaps, ailerons, spoilers, slats, flap-track fairings ─────────────
  const half = AVEN.span / 2, spoilers = [];
  for (const side of [-1, 1]) {
    const chord = t => t < 0.33 ? mix(10.5, 6.2, t / 0.33) : mix(6.2, 2.0, (t - 0.33) / 0.67);
    const wing = { thick: 0.11, camber: 0.02, fowler: 0.75, side, section: t => ({ x: mix(2.2, half, t), y: AVEN.wingY + t * 1.2 + t * t * 1.5, z: AVEN.wingLE + t * AVEN.sweep, chord: chord(t) }) };
    liftingSurface(wing, [['flap', 0.05, 0.56], ['aileron', 0.6, 0.92, side]], materials.paint, materials.paint, 0.76);
    spoilers.push(kit.spoiler(wing, 0.08, 0.5, 0.5, 0.75, materials.paint, well));
    kit.slat(wing, 0.06, 0.97, 0.07, materials.paint); // leading-edge slats
    const tip = wing.section(1);
    part(surfaceGeometry({ ...wing, section: t => ({ x: half + t * 1.6, y: tip.y + t * 0.3, z: tip.z + t * 1.6, chord: mix(tip.chord, 0.2, t) }) }, 0, 1, 0, 1, 6, 24), materials.accent);
    for (const t of [0.14, 0.3, 0.46, 0.62]) { // flap-track fairings
      const s = wing.section(t);
      ellipsoid([side * s.x, s.y - 0.3, s.z + s.chord * 0.88], [0.25, 0.3, 1.7], grey, group, [12, 8]);
    }
  }

  // ── Two big turbofans on pylons under the wing ──────────────────────────────────────────────────────────────────────
  const engines = [];
  for (const side of [-1, 1]) {
    engines.push(kit.turbofan({ x: side * AVEN.engineX, y: AVEN.engineY, z: AVEN.engineZ, radius: AVEN.fan, length: AVEN.engineLength, blades: 22 }, materials));
    part(surfaceGeometry({ thick: 0.06, vertical: true, side, section: t => ({ x: AVEN.engineX, y: mix(AVEN.engineY + 1.2, -0.95, t), z: mix(-7.6, -5.6, t), chord: mix(8.4, 7.2, t) }) }, 0, 1, 0, 1, 4, 20), materials.paint);
  }

  // ── Tail: a tall teal fin with a gold band and rudder, swept tailplane with elevators on the tail cone ───────────────
  const fin = { thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 1.6 + t * 10, z: 18.8 + t * 7.2, chord: mix(9.2, 3.3, t) }) };
  liftingSurface(fin, [['rudder', 0.05, 0.95]], materials.accent, materials.accent, 0.7);
  part(surfaceGeometry({ ...fin, thick: 0.105 }, 0.18, 0.24, 0, 0.7, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: 1.7 + t * 0.9, z: mix(14.5, 19.5, t), chord: mix(5.5, 1.2, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.4, 10.5, t), y: 0.9 + t * 0.6, z: 21.8 + t * 5.0, chord: mix(5.6, 1.8, t) }) };
    liftingSurface(stab, [['elevator', 0.04, 1, side]], materials.paint, materials.paint, 0.68);
  }

  // ── Retractable gear: four-wheel bogies fold inward into the belly, the twin-wheel nose leg folds forward ────────────
  const datum = 0.925 - type.groundClearance, legs = [];
  function wheel(parent, at, radius, width, name = 'tyre') {
    part(new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2).translate(...at), materials.rubber, parent, name);
    part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 1.06, 16).rotateZ(Math.PI / 2).translate(...at), materials.metal, parent);
  }
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * AVEN.mainX, -2.0, AVEN.mainZ); group.add(pivot);
    const axleY = datum + AVEN.wheel - pivot.position.y, x = side * 0.3;
    rod([0, 0, 0], [x, axleY + 0.1, 0], 0.17, materials.metal, pivot);
    rod([0, -0.3, 0], [x * 0.5, axleY * 0.55, -1.4], 0.07, materials.metal, pivot); // drag brace
    rod([x, axleY, -1.05], [x, axleY, 1.05], 0.13, materials.metal, pivot); // bogie beam
    for (const dz of [-0.95, 0.95]) for (const dx of [-0.52, 0.52]) wheel(pivot, [x + dx, axleY, dz], AVEN.wheel, 0.42);
    legs.push({ pivot, axis: new THREE.Vector3(0, 0, 1), stowAngle: -side * 1.5 });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -3.2, AVEN.noseZ); group.add(nose);
  const noseY = datum + AVEN.noseWheel - nose.position.y;
  rod([0, 0, 0], [0, noseY + 0.05, 0.12], 0.1, materials.metal, nose);
  // Twin nose wheels as one tyre mesh (and their hubs batched with the leg): the wide-body's draw budget is tight.
  const noseTyre = (x) => new THREE.CylinderGeometry(AVEN.noseWheel, AVEN.noseWheel, 0.3, 24).rotateZ(Math.PI / 2).translate(x, noseY, 0.15);
  part(mergeGeometries([noseTyre(0.3), noseTyre(-0.3)]), materials.rubber, nose, 'tyre');
  for (const x of [0.3, -0.3]) part(new THREE.CylinderGeometry(AVEN.noseWheel * 0.5, AVEN.noseWheel * 0.5, 0.32, 16).rotateZ(Math.PI / 2).translate(x, noseY, 0.15), materials.metal, nose);
  legs.push({ pivot: nose, axis: new THREE.Vector3(1, 0, 0), stowAngle: 1.5 });
  const gear = createRetractableGear(legs);
  for (const { pivot } of legs) batchStaticMeshes(pivot);

  // ── Exterior lights ─────────────────────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, AVEN.span), tip = { y: AVEN.wingY + 2.7, z: AVEN.wingLE + AVEN.sweep };
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.2), tip.y + 0.05, tip.z + 0.4);
    rig.light('strobe', '#f4fbff', side * half, tip.y + 0.05, tip.z + 1.6, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 1.05, 28.4, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 2.05, -2.0, 1.5);
  rig.light('beacon', '#ff3a2a', 0, -3.86, 14.0, 1);

  addLiveryDecals(kit, group, { registration: type.registration, title: 'AVEN', emblem: { color: '#0e4b52', ring: '#e5b25c', letter: 'A' }, color: '#0e4b52', marks: [{ text: 'registration', z: 21.5, height: 0.9, angle: 0 }, { text: 'title', z: -13, height: 2.4, angle: 0.66 }, { text: 'emblem', fin: { x: 0.34, y: 7.1, z: 25.3, height: 2.6 } }] });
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
      drive.update(dt, state, 8 + spool * 70); // a dead engine's fan winds down to a windmill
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
