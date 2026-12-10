import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

// High-detail Sylph S15: an original 15 m sailplane with no engine. Metres; nose towards -Z, y up, tail +Z. A slim
// pod under a long one-piece canopy, a thin boom, a shoulder wing with flaps, ailerons, airbrake slots and winglets, a
// T-tail, a monowheel with a nose skid and tailwheel, and the tow hook under the nose the rope clips to.
const mix = THREE.MathUtils.lerp;
const palette = { white: 'hsl(48, 30%, 97%)', accent: 'hsl(356, 72%, 48%)', stripe: 'hsl(208, 62%, 38%)', tips: 'hsl(356, 72%, 48%)', glass: 'hsl(200, 45%, 14%)' };

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent.
const HULL = [
  [-2.75, 0.02, 0.02, 0.02, -0.06, 2], [-2.55, 0.16, 0.15, 0.16, -0.05, 2], [-2.1, 0.29, 0.28, 0.3, -0.03, 2.1],
  [-1.3, 0.33, 0.34, 0.34, 0, 2.2], [-0.4, 0.32, 0.33, 0.34, 0, 2.2], [0.4, 0.24, 0.26, 0.3, 0.03, 2.1],
  [1.4, 0.15, 0.17, 0.17, 0.08, 2], [3.0, 0.1, 0.11, 0.1, 0.14, 2], [4.0, 0.07, 0.08, 0.06, 0.18, 2], [4.25, 0.02, 0.03, 0.02, 0.18, 2],
];
export const SYLPH = Object.freeze({ span: 15, wingY: 0.22, wingLE: -0.7, rootChord: 0.92, tipChord: 0.36, wheel: 0.18, wheelZ: -0.25, tailWheel: 0.06, tailZ: 3.9, hook: [0, -0.2, -2.62] });

export function createSylphS15() {
  const type = aircraftType('glider'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const materials = hdMaterials(palette);
  materials.disc.dispose(); delete materials.disc;
  const kit = createHdKit(group, HULL), { surfaces, part, skin, rod, ellipsoid, surfaceGeometry, liftingSurface } = kit;

  // ── Pod and boom: white loft, a red nose cap and a blue cheat line, a long tinted canopy over a dark cockpit ────────
  kit.fuselage(materials.paint, 64, 32);
  part(skin(-2.75, -2.5, 0, Math.PI * 2, 0.004, 4, 32), materials.accent);
  kit.stripe(-2.4, 3.6, z => -0.25 + THREE.MathUtils.smoothstep(z, 0, 3.6) * 0.4, 0.09, 0.004, materials.stripe, 50);
  part(skin(-2.3, -0.62, 0.35, Math.PI - 0.35, 0.004, 12, 12), materials.dark); // cockpit opening under the glass
  ellipsoid([0, 0.17, -1.45], [0.29, 0.31, 0.98], materials.glass, group, [32, 16]);
  ellipsoid([0, 0.17, -1.45], [0.295, 0.05, 0.99], materials.dark, group, [32, 6]); // canopy frame
  rod([0, -0.18, -2.5], [0, -0.22, -2.66], 0.025, materials.metal); // tow hook
  rod([0, 0.3, 1.2], [0, 0.55, 1.35], 0.006, materials.dark); // VHF whip

  // ── Shoulder wing: flaps and ailerons, an airbrake slot, red tips and upturned winglets ─────────────────────────────
  const half = SYLPH.span / 2;
  for (const side of [-1, 1]) {
    const wing = { thick: 0.14, camber: 0.035, side, section: t => ({ x: mix(0.1, half, t), y: SYLPH.wingY + t * 0.38, z: SYLPH.wingLE + t * 0.24, chord: mix(SYLPH.rootChord, SYLPH.tipChord, t) }) };
    liftingSurface(wing, [['flap', 0.04, 0.52], ['aileron', 0.53, 0.95, side]], materials.paint, materials.paint, 0.78);
    part(surfaceGeometry({ ...wing, thick: 0.146 }, 0.25, 0.42, 0.5, 0.53, 3, 12), materials.dark); // airbrake slot
    part(surfaceGeometry({ ...wing, thick: 0.146 }, 0.92, 1, 0, 1, 2, 24), materials.accent);
    const tip = wing.section(1);
    part(surfaceGeometry({ thick: 0.1, vertical: true, side, section: t => ({ x: half + 0.02 + t * 0.06, y: tip.y + t * 0.36, z: tip.z + 0.03 + t * 0.16, chord: mix(tip.chord * 0.95, 0.18, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
  }
  // ── T-tail: a swept fin with a red rudder band, the stabiliser and elevators on top ──────────────────────────────────
  const fin = { thick: 0.11, vertical: true, side: 1, section: t => ({ x: 0, y: 0.15 + t * 1.12, z: 3.2 + t * 0.45, chord: mix(0.88, 0.55, t) }) };
  liftingSurface(fin, [['rudder', 0.04, 0.96]], materials.paint, materials.paint, 0.66);
  part(surfaceGeometry({ ...fin, thick: 0.115 }, 0.8, 0.98, 0, 1, 2, 24), materials.accent);
  part(surfaceGeometry({ thick: 0.1, vertical: true, side: 1, section: t => ({ x: 0, y: 0.1 - t * 0.38, z: 3.55 + t * 0.15, chord: mix(0.5, 0.3, t) }) }, 0, 1, 0, 1, 3, 16), materials.paint); // ventral fin
  const tailY = 0.15 + 1.12 + 0.02;
  for (const side of [-1, 1]) {
    const stab = { thick: 0.1, side, section: t => ({ x: mix(0.03, 1.45, t), y: tailY, z: 3.68 + t * 0.12, chord: mix(0.56, 0.32, t) }) };
    liftingSurface(stab, [['elevator', 0.02, 1, side]], materials.paint, materials.paint, 0.6);
  }

  // ── Fixed monowheel in a fairing, a nose skid and a small tailwheel under the ventral fin ───────────────────────────
  const datum = 0.925 - type.groundClearance;
  function wheel(name, radius, width, z) {
    const hub = new THREE.Group(); hub.name = name; hub.position.set(0, datum + radius, z); group.add(hub);
    part(new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 1.08, 12).rotateZ(Math.PI / 2), materials.metal, hub);
    return hub;
  }
  wheel('fixed monowheel', SYLPH.wheel, 0.1, SYLPH.wheelZ);
  ellipsoid([0, datum + SYLPH.wheel + 0.06, SYLPH.wheelZ], [0.075, 0.12, 0.3], materials.paint, group, [12, 8]);
  wheel('fixed tailwheel', SYLPH.tailWheel, 0.035, SYLPH.tailZ);
  part(new THREE.BoxGeometry(0.05, 0.04, 0.5).translate(0, -0.33, -1.9), materials.rubber); // nose skid

  // ── Lights: wingtip position lights and strobes, a white light on the rudder ────────────────────────────────────────
  const rig = createLightRig(group, SYLPH.span), tipY = SYLPH.wingY + 0.38, tipZ = SYLPH.wingLE + 0.24;
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.03), tipY, tipZ + 0.06, 0.8);
    rig.light('strobe', '#f4fbff', side * (half + 0.03), tipY, tipZ + 0.3, 1.4);
  }
  rig.light('nav', '#fff6df', 0, 0.9, 4.05, 0.6);

  addLiveryDecals(kit, group, { registration: type.registration, title: 'S15', color: '#1b3a66', marks: [{ text: 'registration', z: 0.75, height: 0.14, angle: 0.05 }, { text: 'title', fin: { x: 0.05, y: 0.72, z: 3.72, height: 0.34 } }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces);
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    /** Where the tow rope clips on, in the model frame. */
    hook: new THREE.Vector3(...SYLPH.hook),
    update(dt, throttle = 0, state = {}) { rig.update(dt, state); animate(dt, state); },
    get gearPosition() { return 1; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    get sit() { return 0; },
    get door() { return null; }, get canopy() { return null; }, get airstair() { return null; }, get spoilers() { return null; }, get reversers() { return null; },
    get exhaustFlames() { return null; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}
