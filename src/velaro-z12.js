import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, cabinGlass } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Velaro Z12: an original semi-rigid airship. Metres; nose towards -Z, y up, tail +Z; the origin is the
// envelope's centre line. A 62 m lofted envelope with gore seams and a blue and gold sweep, a glazed gondola under its
// front half, an inverted-Y tail of three fins with rudders, two side propellers on outriggers that swivel from lifting
// (discs flat, hovering) to pushing (discs upright, cruising), and a stern pusher behind the tail.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(210, 25%, 97%)', accent: 'hsl(214, 62%, 30%)', stripe: 'hsl(40, 88%, 56%)', tips: 'hsl(40, 88%, 56%)', glass: 'hsl(205, 40%, 16%)' };

// Envelope radius along its length: a full rounded bow, the widest point ahead of the middle, a long tapering stern.
const RADII = [[-31, 0.05], [-30.3, 2.2], [-28, 4.4], [-23, 6.1], [-16, 7.0], [-6, 7.25], [4, 6.95], [13, 5.95], [21, 4.2], [27, 2.4], [30.4, 0.8], [31, 0.05]];
const ENVELOPE = RADII.map(([z, r]) => [z, r, r, r, 0, 2]);
export const VELARO = Object.freeze({
  length: 62, gondola: [-15.5, -3.5], wheel: 0.42, wheelZ: -8.5, tailWheel: 0.35, tailWheelZ: 24.5,
  sideProp: { x: 9.4, y: -1.2, z: 3.5, radius: 1.55 }, sternProp: { z: 31.9, radius: 1.45 },
});
/** How much of the flight model's pitch and bank the envelope shows: the propellers carry the rest of the tilt. */
export const ENVELOPE_SHARE = Object.freeze({ pitch: 0.2, bank: 0.45 });

export function createVelaroZ12() {
  const type = aircraftType('airship'), root = new THREE.Group(); root.name = `${type.name} — ${type.registration}`;
  const airframe = new THREE.Group(); airframe.name = 'airframe'; airframe.rotation.order = 'ZXY'; root.add(airframe);
  const materials = hdMaterials(palette);
  materials.disc.dispose(); delete materials.disc;
  const kit = createHdKit(airframe, ENVELOPE), { part, skin, rod, ellipsoid, surfaceGeometry } = kit;
  const radius = z => kit.station(z).w;
  const datum = -type.flight.groundClearance;

  // ── Envelope: white loft with faint gore seams, a blue sweep with a gold edge, a metal nose cone ─────────────────────
  kit.fuselage(materials.paint, 80, 48);
  kit.panels.length = 0; // a fabric envelope has gore seams (below), not the kit's metal frame rings
  const seam = new THREE.MeshStandardMaterial({ color: 'hsl(210, 12%, 82%)', roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; part(skin(-29.5, 30, a - 0.006, a + 0.006, 0.015, 40, 1), seam); }
  const sweep = z => -0.55 + smooth(z, -26, 26) * 0.95;
  kit.stripe(-27, 29.5, sweep, 0.34, 0.03, materials.accent, 80);
  kit.stripe(-27, 29.5, z => sweep(z) + 0.21, 0.05, 0.03, materials.stripe, 80);
  part(skin(-31, -30.2, 0, Math.PI * 2, 0.02, 3, 24), materials.metal); // mooring cone

  // ── Gondola: a lofted cabin hung under the front half, wrap-around glazing, a door and the gondola wheel ─────────────
  const [g0, g1] = VELARO.gondola, gy = -radius(-9) - 0.75;
  kit.pod({ y: gy, z0: g0, z1: g1, w: 1.5, top: 1.0, bottom: 1.05, nose: 0.22, tail: 0.3, open: 0.12, rows: 30, cols: 24 }, materials.paint);
  kit.pod({ y: gy - 0.2, z0: g0 + 0.3, z1: g1 - 0.6, w: 1.52, top: 0.34, bottom: 0.34, nose: 0.2, tail: 0.22, open: 0.12, rows: 20, cols: 24 }, cabinGlass(materials.glass)); // the gondola's band of windows, lit after dark
  kit.pod({ y: gy - 0.82, z0: g0 + 0.6, z1: g1 - 0.8, w: 1.4, top: 0.25, bottom: 0.25, nose: 0.2, tail: 0.25, open: 0.15, rows: 16, cols: 20 }, materials.accent);
  part(new THREE.BoxGeometry(0.04, 1.4, 0.9).translate(-1.5, gy - 0.1, -7.2), materials.dark); // door outline
  for (const side of [-1, 1]) rod([side * 1.1, gy + 0.7, -12], [side * 2.4, -radius(-12) * 0.82, -12.5], 0.06, materials.metal); // suspension
  // Gondola wheel and a tail wheel under the lower fins: the airship rests on them.
  function wheel(name, r, width, z, top) {
    const hub = new THREE.Group(); hub.name = name; hub.position.set(0, datum + r, z); airframe.add(hub);
    part(new THREE.CylinderGeometry(r, r, width, 24).rotateZ(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.CylinderGeometry(r * 0.5, r * 0.5, width * 1.08, 12).rotateZ(Math.PI / 2), materials.metal, hub);
    rod([0.12, datum + r, z], [0.12, top, z - 0.3], 0.07, materials.metal); rod([-0.12, datum + r, z], [-0.12, top, z - 0.3], 0.07, materials.metal);
  }
  wheel('fixed wheel', VELARO.wheel, 0.3, VELARO.wheelZ, gy - 0.9);
  wheel('fixed tailwheel', VELARO.tailWheel, 0.24, VELARO.tailWheelZ, -radius(VELARO.tailWheelZ) - 2.2);

  // ── Inverted-Y tail: three fins at 120°, each with a gold-tipped rudder panel ────────────────────────────────────────
  for (const [angle, main] of [[0, true], [2 * Math.PI / 3, false], [-2 * Math.PI / 3, false]]) {
    const fin = { thick: 0.09, vertical: true, side: 1, section: t => ({ x: 0, y: radius(24) * 0.75 + t * (main ? 5.4 : 5.0), z: 20.5 + t * 3.6, chord: mix(8.5, 4.2, t) }) };
    const rot = g => g.rotateZ(angle);
    part(rot(surfaceGeometry(fin, 0, 1, 0, 0.7, 10, 24)), materials.accent);
    part(rot(surfaceGeometry(fin, 0.05, 0.95, 0.71, 1, 6, 24)), materials.paint);
    part(rot(surfaceGeometry({ ...fin, thick: 0.095 }, 0.86, 1, 0, 0.7, 2, 24)), materials.stripe);
  }

  // ── Propellers: two side props on outriggers that swivel, and a stern pusher; four-blade props in gold-lipped rings ─
  const swivels = [], props = [];
  function propeller(parent, r) {
    const prop = new THREE.Group(); prop.name = 'propeller'; parent.add(prop);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, blade = part(new THREE.BoxGeometry(r * 0.2, r * 0.82, 0.05), materials.blades, prop);
      blade.position.set(-Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, 0); blade.rotation.set(0, 0.35, a);
      const tip = part(new THREE.BoxGeometry(r * 0.2, r * 0.1, 0.055), materials.tips, prop);
      tip.position.set(-Math.sin(a) * r * 0.93, Math.cos(a) * r * 0.93, 0); tip.rotation.z = a;
    }
    part(new THREE.SphereGeometry(r * 0.16, 16, 10).scale(1, 1, 1.6), materials.metal, prop);
    props.push(prop);
    return prop;
  }
  function duct(parent, r, z = 0) {
    part(new THREE.TorusGeometry(r * 1.08, r * 0.07, 10, 40).translate(0, 0, z), materials.paint, parent);
    part(new THREE.TorusGeometry(r * 1.09, r * 0.02, 6, 40).translate(0, 0, z - r * 0.07), materials.stripe, parent);
  }
  for (const side of [-1, 1]) {
    const { x, y, z, radius: r } = VELARO.sideProp, root = new THREE.Vector3(side * radius(z) * 0.96, y, z);
    rod(root.toArray(), [side * (x - 0.6), y, z], 0.16, materials.metal); // outrigger
    ellipsoid([side * (x - 0.3), y, z], [0.45, 0.45, 1.1], materials.paint, airframe, [16, 10]); // engine pod
    const mount = new THREE.Group(); mount.name = 'swivel mount'; mount.position.set(side * x, y, z); airframe.add(mount);
    duct(mount, r); propeller(mount, r);
    batchStaticMeshes(mount);
    swivels.push(mount);
  }
  const stern = new THREE.Group(); stern.name = 'stern propeller'; stern.position.set(0, 0, VELARO.sternProp.z); airframe.add(stern);
  duct(stern, VELARO.sternProp.radius); propeller(stern, VELARO.sternProp.radius);
  batchStaticMeshes(stern);
  rod([0, 0, 30.6], [0, 0, VELARO.sternProp.z], 0.18, materials.metal);

  // ── Lights: position lights on the outriggers, a white stern light, beacons above and below, strobes on the fins ─────
  const rig = createLightRig(airframe, 20);
  rig.light('nav', '#ff4534', -(VELARO.sideProp.x + 1.8), VELARO.sideProp.y, VELARO.sideProp.z, 1.2);
  rig.light('nav', '#56ff8a', VELARO.sideProp.x + 1.8, VELARO.sideProp.y, VELARO.sideProp.z, 1.2);
  rig.light('nav', '#fff6df', 0, 0.6, 33.5, 1.2);
  rig.light('beacon', '#ff3a2a', 0, radius(0) + 0.2, 0, 2);
  rig.light('beacon', '#ff3a2a', 0, gy - 1.1, -6, 1.6);
  for (const side of [-1, 1]) rig.light('strobe', '#f4fbff', side * 4.6, -5.6, 24.6, 2);

  addLiveryDecals(kit, airframe, { registration: type.registration, title: 'VELARO', color: '#14306b', marks: [{ text: 'title', z: -3, height: 4.2, angle: 0.46, lift: 0.06 }, { text: 'registration', z: 16, height: 1.3, angle: -0.42, lift: 0.06 }] });
  batchStaticMeshes(airframe);
  let swivel = 1, spin = 0;
  const share = ENVELOPE_SHARE;
  return {
    group: root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.5, state = {}) {
      rig.update(dt, state);
      // The envelope keeps only part of the flight model's tilt; the rest goes into the swivelling propellers.
      const pitch = state.grounded ? 0 : state.pitch ?? 0, bank = state.grounded ? 0 : state.bank ?? 0;
      airframe.rotation.set(-pitch * (1 - share.pitch), 0, bank * (1 - share.bank));
      // Side props swivel from lifting (discs flat) in the hover to pushing (discs upright) in forward flight.
      const target = 1 - smooth(state.speed ?? 0, 4, 22);
      swivel = (state.flightTime ?? 1) < 0.05 ? target : mix(swivel, target, 1 - Math.exp(-1.5 * dt));
      for (const mount of swivels) mount.rotation.x = swivel * Math.PI / 2;
      if (!state.crashed) spin += dt * 16 * clamp(state.rotorSpeed ?? 1, 0, 1);
      props.forEach((prop, i) => { prop.rotation.z = spin * (i === 1 ? -1 : 1); });
    },
    get swivel() { return swivel; },
    get lights() { return rig.lights; },
    get gearPosition() { return 1; },
    get surfaces() { return { ailerons: [], elevators: [], rudder: [], flaps: [] }; },
    setCockpit(enabled) { root.visible = !enabled; },
    dispose() { disposeObject(root); },
  };
}
