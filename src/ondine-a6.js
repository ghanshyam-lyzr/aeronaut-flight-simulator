import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, createRetractableGear, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Ondine A6: an original single-turboprop amphibian. Metres; nose towards -Z, y up, tail +Z. A high-wing
// cabin on N-struts over two long stepped floats (V-bottomed, red below the chine, water rudders at the sterns) whose
// wheels retract into them: a nose wheel in each bow and a main wheel at each step. On water, wheels up, the floats
// settle into the lake at rest and rise onto the step as it gathers speed.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = { white: 'hsl(45, 30%, 95%)', accent: 'hsl(8, 74%, 48%)', stripe: 'hsl(214, 58%, 30%)', tips: 'hsl(48, 92%, 56%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent.
const HULL = [
  [-4.95, 0.3, 0.32, 0.32, 0.02, 2], [-4.6, 0.5, 0.52, 0.5, 0.03, 2.3], [-3.6, 0.62, 0.66, 0.6, 0.04, 2.6],
  [-2.3, 0.74, 0.86, 0.72, 0.06, 3], [-0.2, 0.76, 0.88, 0.74, 0.06, 3], [1.4, 0.6, 0.74, 0.55, 0.12, 2.8],
  [3.4, 0.36, 0.5, 0.3, 0.26, 2.4], [5.6, 0.14, 0.24, 0.12, 0.38, 2.1], [6.05, 0.04, 0.08, 0.04, 0.4, 2],
];
export const ONDINE = Object.freeze({
  span: 15.8, wingY: 1.02, wingLE: -1.75, chord: 2.0, tipChord: 1.45, propZ: -5.25, propRadius: 1.32,
  floatX: 1.45, float: [-4.7, 3.7], keel: -2.4, deck: -1.6, floatWidth: 0.42,
  wheel: 0.27, mainZ: -0.55, noseWheel: 0.19, noseZ: -3.7,
});
/**
 * Afloat the flight model holds the origin groundClearance above the lake (the wheels' runway clearance), so the model
 * drops by AFLOAT_DROP to bring the keels to the water line, then a little more for the draft at rest.
 */
export const AFLOAT_DROP = -aircraftType('amphibian').groundClearance - ONDINE.keel, AFLOAT_DRAFT = 0.22;

export function createOndineA6() {
  const type = aircraftType('amphibian'), root = new THREE.Group(); root.name = `${type.name} — ${type.registration}`;
  const group = new THREE.Group(); group.name = 'airframe'; root.add(group);
  const materials = hdMaterials(palette);
  const kit = createHdKit(group, HULL), { surfaces, part, skin, grid, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;
  const datum = 0.925 - type.groundClearance;

  // ── Cabin: white loft, a red turboprop cowl, a navy cheat line, windows, a cargo door and the exhaust stacks ────────
  kit.fuselage(materials.paint, 64, 40);
  part(skin(-4.95, -3.05, 0, Math.PI * 2, 0.006, 14, 36), materials.accent);
  kit.stripe(-3.0, 5.8, z => -0.22 + smooth(z, 1, 5.8) * 0.5, 0.06, 0.006, materials.stripe);
  part(skin(-2.95, -2.2, 0.55, Math.PI - 0.55, 0.012, 8, 14), materials.glass); // windscreen
  part(skin(-2.97, -2.18, Math.PI / 2 - 0.025, Math.PI / 2 + 0.025, 0.018, 4, 2), materials.dark);
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    for (const z of [-1.85, -0.95, -0.05, 0.85]) { part(porthole(z, at(0.35), 0.3, 0.24, 0.012, 3.5), materials.glass); part(porthole(z, at(0.35), 0.34, 0.28, 0.006, 3.5), materials.dark); }
    for (const z of [-3.9, -3.6]) rod([side * 0.55, -0.15, z], [side * 0.72, -0.25, z + 0.25], 0.07, materials.dark); // exhaust stacks
  }
  for (const [s0, s1, a0, a1] of [[0.25, 0.28, -0.55, 0.62], [1.35, 1.38, -0.55, 0.62], [0.25, 1.38, 0.59, 0.62], [0.25, 1.38, -0.55, -0.52]]) {
    part(skin(s0, s1, Math.PI - a1, Math.PI - a0, 0.009, 2, 2), materials.dark); // left cargo door seams
  }
  ellipsoid([0, -0.5, -3.9], [0.28, 0.18, 0.5], materials.accent, group, [14, 8]); // chin intake
  const prop = kit.propeller([0, 0.02, ONDINE.propZ], { blades: 3, radius: ONDINE.propRadius, chord: 0.1, spinner: 0.26, spinnerMaterial: materials.paint, materials });

  // ── High wing with flaps, ailerons and red tips, braced by V-struts; a fin, tailplane and a ventral fin ─────────────
  const half = ONDINE.span / 2;
  for (const side of [-1, 1]) {
    const chord = t => t < 0.6 ? ONDINE.chord : mix(ONDINE.chord, ONDINE.tipChord, (t - 0.6) / 0.4);
    const wing = { thick: 0.16, camber: 0.03, side, section: t => ({ x: mix(0.2, half, t), y: ONDINE.wingY + t * 0.1, z: ONDINE.wingLE + Math.max(0, t - 0.6) * 0.6, chord: chord(t) }) };
    liftingSurface(wing, [['flap', 0.05, 0.6], ['aileron', 0.62, 0.96, side]], materials.paint, materials.paint, 0.74);
    part(surfaceGeometry({ ...wing, thick: 0.166 }, 0.95, 1, 0, 1, 2, 24), materials.accent);
    const front = wing.section(0.45), back = wing.section(0.45);
    rod([side * 0.7, -0.45, -1.45], [side * front.x, front.y - 0.02, front.z + 0.35], 0.05, materials.paint, group, 2.4);
    rod([side * 0.7, -0.45, -1.2], [side * back.x, back.y - 0.02, back.z + 1.5], 0.04, materials.paint, group, 2.4);
  }
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.1, 2.5, t), y: 0.42, z: 4.6 + t * 0.35, chord: mix(1.35, 0.75, t) }) };
    liftingSurface(stab, [['elevator', 0.03, 1, side]], materials.paint, materials.paint, 0.62);
  }
  const fin = { thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.35 + t * 1.75, z: 3.9 + t * 1.05, chord: mix(1.75, 0.8, t) }) };
  liftingSurface(fin, [['rudder', 0.04, 0.96]], materials.paint, materials.accent, 0.66);
  part(surfaceGeometry({ ...fin, thick: 0.105 }, 0.55, 0.68, 0, 0.66, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.2 - t * 0.55, z: 4.4 + t * 0.4, chord: mix(1.2, 0.6, t) }) }, 0, 1, 0, 1, 3, 16), materials.paint);

  // ── Floats: long, stepped, V-bottomed; white decks, red below the chine; N-struts, spreader bars and water rudders ───
  const [f0, f1] = ONDINE.float;
  function floatPoint(u, a, x0, lift = 0) {
    // Plan and profile: a curved bow rising from the keel, a flat run to the step, then a rising afterbody.
    const bow = smooth(u, 0, 0.22), w = ONDINE.floatWidth * Math.sqrt(Math.max(0.02, bow)) * mix(1, 0.45, smooth(u, 0.6, 1));
    const keel = ONDINE.keel + (1 - smooth(u, 0, 0.25)) * 0.55 + (u > 0.56 ? (u - 0.56) / 0.44 * 0.38 + 0.06 : 0);
    const deck = ONDINE.deck - (1 - bow) * 0.12, chine = keel + (deck - keel) * 0.42, c = Math.cos(a), s = Math.sin(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.6 * (w + lift);
    const y = s >= 0 ? chine + (deck - chine + lift) * Math.abs(s) ** 0.5 : keel - lift + (chine - keel) * Math.min(1, Math.abs(x) / Math.max(w, 1e-3)) ** 0.8;
    return new THREE.Vector3(x0 + x, y, mix(f0, f1, u));
  }
  for (const side of [-1, 1]) {
    const x0 = side * ONDINE.floatX;
    part(grid(40, 24, (u, v) => floatPoint(u, v * Math.PI * 2, x0)), materials.paint);
    part(grid(40, 12, (u, v) => floatPoint(u, Math.PI + v * Math.PI, x0, 0.006)), materials.accent); // antifouling
    part(grid(40, 2, (u, v) => floatPoint(u, mix(0.04, 0.12, v), x0, 0.008)), materials.stripe); // deck stripe
    part(grid(40, 2, (u, v) => floatPoint(u, mix(Math.PI - 0.12, Math.PI - 0.04, v), x0, 0.008)), materials.stripe);
    // N-struts from the cabin floor to the float decks, and the water rudder hanging off each stern.
    for (const z of [-2.5, 0.55]) rod([side * 0.55, -0.62, z], [x0, ONDINE.deck + 0.02, z], 0.055, materials.paint, group, 2.2);
    rod([side * 0.55, -0.62, 0.55], [x0, ONDINE.deck + 0.02, -2.5], 0.04, materials.paint, group, 2.2);
    part(new THREE.BoxGeometry(0.03, 0.42, 0.32).translate(x0, ONDINE.keel + 0.25, f1 + 0.12), materials.dark);
    ellipsoid([x0, ONDINE.deck + 0.04, -3.0], [0.12, 0.04, 0.2], materials.metal, group, [8, 6]); // bow cleat
  }
  for (const z of [-2.5, 0.55]) rod([-ONDINE.floatX, ONDINE.deck + 0.08, z], [ONDINE.floatX, ONDINE.deck + 0.08, z], 0.04, materials.metal); // spreader bars

  // ── Wheels that retract into the floats: a nose wheel in each bow, a main wheel at each step ───────────────────────
  const legs = [];
  function wheelLeg(name, x, z, radius, axis, stowAngle) {
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(x, ONDINE.keel + 0.25, z); group.add(pivot);
    const axleY = datum + radius - pivot.position.y;
    rod([0, 0, 0], [0, axleY + 0.06, 0.04], 0.04, materials.metal, pivot);
    part(new THREE.CylinderGeometry(radius, radius, 0.14, 24).rotateZ(Math.PI / 2).translate(0, axleY, 0.04), materials.rubber, pivot, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.15, 12).rotateZ(Math.PI / 2).translate(0, axleY, 0.04), materials.metal, pivot);
    legs.push({ pivot, axis, stowAngle });
  }
  for (const side of [-1, 1]) {
    wheelLeg('retractable main gear', side * ONDINE.floatX, ONDINE.mainZ, ONDINE.wheel, new THREE.Vector3(1, 0, 0), -1.4);
    wheelLeg('retractable nose gear', side * ONDINE.floatX, ONDINE.noseZ, ONDINE.noseWheel, new THREE.Vector3(1, 0, 0), 1.4);
  }
  const gear = createRetractableGear(legs);
  for (const { pivot } of legs) batchStaticMeshes(pivot);

  // ── Lights ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  const rig = createLightRig(group, ONDINE.span), tipY = ONDINE.wingY + 0.1, tipZ = ONDINE.wingLE + 0.24;
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.06), tipY, tipZ + 0.1);
    rig.light('strobe', '#f4fbff', side * (half + 0.06), tipY, tipZ + 0.9, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 0.4, 6.1, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 2.15, 4.95, 1.5);

  addLiveryDecals(kit, group, { registration: type.registration, color: '#1b3157', marks: [{ text: 'registration', z: 2.6, height: 0.44, angle: 0.2 }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces);
  let afloat = 0;
  const drive = createPropDrive([prop]);
  return {
    group: root, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      const spool = clamp(state.spool ?? throttle, 0, 1);
      rig.update(dt, state);
      gear.update(dt, state);
      drive.update(dt, state, 8 + spool * 140, spool); // a dead engine's prop windmills, then feathers
      // Wheels up on the ground means afloat (a wheels-up runway touchdown is a crash): the floats settle into the lake,
      // rising onto the step with speed; airborne, the settle eases out.
      const target = state.grounded && !state.gearDown ? AFLOAT_DROP - AFLOAT_DRAFT * (1 - smooth(state.speed ?? 0, 6, 24)) : 0;
      afloat = (state.flightTime ?? 1) < 0.05 ? target : afloat + (target - afloat) * (1 - Math.exp(-(target < afloat ? 4 : 0.9) * dt));
      group.position.y = afloat;
      animate(dt, state);
    },
    get afloat() { return afloat; },
    get gearPosition() { return gear.position; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get sit() { return 0; },
    get door() { return null; }, get canopy() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { root.visible = !enabled; },
    dispose() { disposeObject(root); },
  };
}
