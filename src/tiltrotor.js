import * as THREE from 'three';
import { tiltrotor as type } from './tiltrotor-type.js';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const palette = {
  body: 'hsl(210, 14%, 88%)', accent: 'hsl(196, 52%, 32%)', stripe: 'hsl(28, 78%, 56%)', ink: 'hsl(205, 21%, 13%)',
  glass: 'hsl(205, 22%, 30%)', metal: 'hsl(200, 11%, 63%)', rubber: 'hsl(210, 15%, 9%)', signal: 'hsl(77, 88%, 67%)',
  muted: 'hsl(200, 10%, 65%)', shell: 'hsl(60, 9%, 96%)',
};
// Metres; nose -Z. The wing sits on the cabin roof; its tips carry the tilting nacelles whose pivot is the wing spar.
export const D = { span: 10.2, wingY: 1.05, wingZ: -0.4, rotorRadius: 3.9, hubAbove: 1.55, wheel: 0.32, noseZ: -3.9, mainX: 1.25, mainZ: 0.9 };
/** How much of a forward (nose-down) cyclic tilt the nacelles take, so the cabin keeps only the rest. */
export const NACELLE_SHARE = 0.8;

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A rounded nose under a big
// wrap-around glazing, a boxy cabin and a tail that sweeps up over the rear loading ramp.
const HULL = [
  [-5.25, 0.04, 0.04, 0.04, -0.3, 2], [-5.0, 0.36, 0.34, 0.36, -0.28, 2.1], [-4.4, 0.68, 0.66, 0.74, -0.2, 2.4],
  [-3.6, 0.88, 0.9, 0.98, -0.08, 2.8], [-2.6, 0.98, 1.02, 1.05, 0, 3.2], [1.8, 0.98, 1.02, 1.05, 0, 3.2],
  [3.2, 0.86, 0.95, 0.8, 0.12, 3.0], [4.8, 0.55, 0.72, 0.4, 0.35, 2.6], [6.0, 0.3, 0.45, 0.2, 0.5, 2.2], [6.4, 0.1, 0.18, 0.08, 0.55, 2],
];

/** Original procedural Corvara V2, high-detail: lofted cabin and sponsons, a thick high wing, lofted tilting nacelles. */
export function createTiltrotor() {
  const airframe = new THREE.Group();
  const hd = hdMaterials({ white: palette.shell, accent: palette.accent, stripe: palette.stripe, tips: palette.signal, glass: palette.glass });
  const materials = { body: hd.paint, accent: hd.accent, stripe: hd.stripe, ink: hd.dark, metal: hd.metal, rubber: hd.rubber, blades: hd.blades, signal: hd.tips, glass: hd.glass };
  hd.disc.dispose();
  const kit = createHdKit(airframe, HULL), { part, skin, rod, ellipsoid, porthole, surfaceGeometry } = kit;

  // ── Cabin: grey-white loft, a teal belly and orange pinstripe, wrap-around flight-deck glazing, windows and doors ────
  kit.fuselage(materials.body);
  part(skin(-4.9, 5.9, Math.PI + 0.45, Math.PI * 2 - 0.45, 0.006, 60, 12), materials.accent);
  kit.stripe(-4.6, 6.0, z => -0.3 + smooth(z, 2.5, 6) * 0.45, 0.05, 0.008, materials.stripe);
  part(skin(-4.62, -3.5, 0.3, Math.PI - 0.3, 0.012, 10, 20), materials.glass);
  for (const a of [0.3, 0.9, Math.PI / 2, Math.PI - 0.9, Math.PI - 0.3]) part(skin(-4.64, -3.48, a - 0.035, a + 0.035, 0.018, 4, 2), materials.ink);
  part(skin(-4.64, -4.56, 0.3, Math.PI - 0.3, 0.018, 2, 16), materials.ink); // windscreen bow
  part(skin(-3.56, -3.48, 0.3, Math.PI - 0.3, 0.018, 2, 16), materials.ink);
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-4.2, at(-0.3), 0.26, 0.16, 0.012, 3), materials.glass); // chin window
    for (let z = -2.1; z < 1.6; z += 0.9) {
      part(porthole(z, at(0.28), 0.17, 0.14, 0.012), materials.glass);
      part(porthole(z, at(0.28), 0.21, 0.18, 0.006), materials.ink);
    }
    // Crew door ahead of the windows on the right, ramp edges at the tail.
    if (side > 0) for (const [z0, z1, a0, a1] of [[-3.1, -3.07, -0.55, 0.7], [-2.62, -2.59, -0.55, 0.7], [-3.1, -2.59, 0.67, 0.7], [-3.1, -2.59, -0.55, -0.52]]) part(skin(z0, z1, a0, a1, 0.008, 2, 2), materials.ink);
    part(skin(2.9, 5.4, at(-0.62) - (side > 0 ? 0 : 0.03), at(-0.62) + (side > 0 ? 0.03 : 0), 0.009, 20, 2), materials.ink);
    // Sponsons carrying the main wheels and a fairing over each.
    kit.pod({ x: side * 0.98, y: -0.6, z0: -0.9, z1: 2.7, w: 0.4, top: 0.34, bottom: 0.38, nose: 0.25, tail: 0.35, open: 0.15, rows: 24, cols: 20 }, materials.accent);
  }
  rod([0.35, -0.4, -5.0], [0.42, -0.36, -6.1], 0.035, materials.metal); // refuelling probe
  rod([0, 1.0, -1.9], [0, 1.35, -1.6], 0.015, materials.ink, airframe, 3); // antennas
  rod([0, -1.04, 1.9], [0, -1.28, 2.1], 0.015, materials.ink, airframe, 3);

  // ── Thick high wing on a roof fairing, slightly swept forward, with flaperon gaps; the nacelles sit at its tips ──────
  ellipsoid([0, 1.0, -0.35], [0.8, 0.36, 1.7], materials.body);
  for (const side of [-1, 1]) {
    const wing = { thick: 0.21, camber: 0.02, side, section: t => ({ x: mix(0, D.span / 2 - 0.32, t), y: D.wingY + t * 0.04, z: -1.0 - t * 0.15, chord: 1.75 }) };
    part(surfaceGeometry(wing, 0, 1, 0, 1, 16, 32), materials.body);
    part(surfaceGeometry({ ...wing, thick: 0.214 }, 0.2, 0.98, 0.69, 0.71, 6, 16), materials.ink); // flaperon gap
    part(surfaceGeometry({ ...wing, thick: 0.214 }, 0.95, 1, 0, 1, 2, 24), materials.accent); // tip rib
  }
  // ── H-tail: a stabiliser on the upswept tail with twin teal fins and orange tips ───────────────────────────────────
  for (const side of [-1, 1]) {
    part(surfaceGeometry({ thick: 0.1, side, section: t => ({ x: mix(0, 2.15, t), y: 0.72, z: 5.5 + t * 0.12, chord: mix(1.1, 0.95, t) }) }, 0, 1, 0, 1, 6, 24), materials.body);
    const fin = { thick: 0.1, vertical: true, side, section: t => ({ x: 2.15, y: 0.35 + t * 1.6, z: 5.45 + t * 0.4, chord: mix(1.25, 0.8, t) }) };
    part(surfaceGeometry(fin, 0, 0.88, 0, 1, 6, 24), materials.accent);
    part(surfaceGeometry(fin, 0.88, 1, 0, 1, 2, 24), materials.stripe);
  }

  // ── Nacelles pivot at the wingtips (upright for hover). Each: a lofted engine pod with intake and exhaust, a big
  // spinner and three twisted, tapered proprotor blades with signal tips ────────────────────────────────────────────
  const nacelles = [], rotors = [];
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.36, -0.2); bladeShape.lineTo(1.1, -0.26); bladeShape.lineTo(D.rotorRadius - 0.3, -0.16); bladeShape.quadraticCurveTo(D.rotorRadius, -0.12, D.rotorRadius, 0);
  bladeShape.quadraticCurveTo(D.rotorRadius, 0.1, D.rotorRadius - 0.3, 0.12); bladeShape.lineTo(1.1, 0.18); bladeShape.lineTo(0.36, 0.14); bladeShape.closePath();
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'tilting nacelle'; pivot.position.set(side * D.span / 2, D.wingY, D.wingZ); airframe.add(pivot);
    kit.pod({ z0: -1.35, z1: 1.3, w: 0.5, top: 0.52, bottom: 0.52, nose: 0.12, tail: 0.3, open: 0.62, rows: 30, cols: 28 }, materials.accent, pivot).geometry.rotateX(Math.PI / 2);
    kit.pod({ z0: -1.36, z1: -0.9, w: 0.505, top: 0.525, bottom: 0.525, nose: 0.3, tail: 0.02, open: 0.63, rows: 6, cols: 28 }, materials.body, pivot).geometry.rotateX(Math.PI / 2);
    ellipsoid([side * 0.44, 0.45, 0], [0.12, 0.32, 0.2], materials.ink, pivot, [12, 8]); // intake
    ellipsoid([0, -1.22, 0], [0.24, 0.08, 0.24], materials.ink, pivot, [16, 8]); // exhaust
    part(new THREE.BoxGeometry(0.035, 0.55, 0.06).translate(side * 0.51, 0.1, 0), materials.stripe, pivot);
    batchStaticMeshes(pivot);
    const rotor = new THREE.Group(); rotor.name = 'proprotor'; rotor.position.y = D.hubAbove; pivot.add(rotor);
    part(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2(0.4 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.0005, t * 0.75 - 0.2); }), 24), materials.body, rotor);
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group(); arm.rotation.y = i * Math.PI * 2 / 3; rotor.add(arm);
      const blade = part(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.05, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.025).rotateX(Math.PI / 2), materials.blades, arm);
      blade.rotation.x = 0.16 * side;
      const tip = part(new THREE.BoxGeometry(0.32, 0.06, 0.26), materials.signal, arm); tip.position.x = D.rotorRadius - 0.2; tip.rotation.x = 0.16 * side;
    }
    nacelles.push({ pivot, side }); rotors.push({ rotor, side });
  }

  // ── Fixed tricycle wheels: a nose wheel and two under the sponsons; tyres meet the runway top exactly ──────────────
  const datum = -type.flight.groundClearance;
  function wheel(x, z, radius, top) {
    const hub = new THREE.Group(); hub.name = 'fixed wheel'; hub.position.set(x, datum + radius, z); airframe.add(hub);
    part(new THREE.CylinderGeometry(radius, radius, radius * 0.6, 24).rotateZ(Math.PI / 2), materials.rubber, hub, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, radius * 0.64, 16).rotateZ(Math.PI / 2), materials.metal, hub);
    rod([x, datum + radius, z], [x, top, z - 0.05], 0.06, materials.metal);
  }
  wheel(0, D.noseZ, D.wheel * 0.8, -0.85);
  for (const side of [-1, 1]) wheel(side * D.mainX, D.mainZ, D.wheel, -0.85);

  // ── Lights: red and green on the wingtips, a white tail light and a red beacon on the wing fairing ─────────────────
  const rig = createLightRig(airframe, D.span);
  rig.light('nav', '#ff4534', -(D.span / 2 - 0.3), D.wingY + 0.04, 0.6);
  rig.light('nav', '#56ff8a', D.span / 2 - 0.3, D.wingY + 0.04, 0.6);
  rig.light('nav', '#fff6df', 0, 0.6, 6.45, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 1.4, 0.6, 1.5);
  addLiveryDecals(kit, airframe, { registration: type.registration, color: '#0f3b4a', marks: [{ text: 'registration', z: 3.9, height: 0.45, angle: 0.22 }] });
  batchStaticMeshes(airframe);

  // The flight state positions the root. A forward cyclic tilt goes mostly into the nacelles: the cabin counter-rotates
  // about the wing spar so it keeps only (1 − NACELLE_SHARE) of the nose-down pitch, while the discs keep the full tilt.
  const root = new THREE.Group(); root.name = `${type.name} — ${type.registration}`; airframe.name = 'airframe'; root.add(airframe);
  const spar = new THREE.Vector3(0, D.wingY, D.wingZ), turned = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  let tilt = 0, rotorAngle = 0;
  return {
    group: root, materials, paint: createAircraftPaint({ body: [materials.body], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.6, state = {}) {
      rig.update(dt, state);
      const target = state.grounded || state.crashed ? 0 : Math.max(0, -(state.pitch ?? 0)) * NACELLE_SHARE;
      tilt = (state.flightTime ?? 1) < 0.05 ? target : mix(tilt, target, 1 - Math.exp(-6 * dt));
      airframe.rotation.x = tilt;
      turned.copy(spar).applyAxisAngle(X, tilt); airframe.position.subVectors(spar, turned);
      for (const { pivot } of nacelles) pivot.rotation.x = -tilt;
      // The two proprotors turn in opposite directions at the rotor speed the flight model reports.
      rotorAngle += dt * 26 * clamp(state.rotorSpeed ?? 1, 0, 1);
      for (const { rotor, side } of rotors) rotor.rotation.y = rotorAngle * side;
    },
    get nacelleTilt() { return tilt; },
    get lights() { return rig.lights; },
    get gearPosition() { return 1; },
    get surfaces() { return { ailerons: [], elevators: [], rudder: [], flaps: [] }; },
    setCockpit(enabled) { root.visible = !enabled; },
    dispose() { disposeObject(root); },
  };
}

/** Camera-local deck: airspeed, altitude and VSI, with collective, rotor speed and nacelle angle. */
export function createTiltrotorCockpit(id = 'tiltrotor') {
  const type = aircraftType(id), airship = id === 'airship';
  const cockpit = new THREE.Group(); cockpit.name = `${type.name} — cockpit`;
  const ink = new THREE.MeshStandardMaterial({ color: palette.ink, roughness: 0.8 }), metal = new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.3, metalness: 0.65 });
  const panel = new THREE.Group(); cockpit.add(panel);
  const part = (geo, mat, x, y, z, parent = cockpit) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.frustumCulled = false; parent.add(m); return m; };
  part(new THREE.BoxGeometry(1.5, 0.57, 0.24), ink, 0, -0.53, -2.1, panel);
  part(new THREE.BoxGeometry(1.62, 0.055, 0.38), ink, 0, -0.22, -2.1, panel);
  for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.06, 2.6, 0.06), metal, side * 1.9, 0.2, -2.35).rotation.z = side * 0.18;
  let texture, ctx, lastText = '';
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 360; ctx = canvas.getContext('2d');
    texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    part(new THREE.PlaneGeometry(1.4, 0.44), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), 0, -0.52, -1.97, panel);
  }
  cockpit.userData.fit = aspect => { panel.scale.x = Math.min(1, Math.max(0.5, aspect / 0.9)); panel.position.y = aspect < 0.8 ? 0.18 : 0; };
  cockpit.userData.update = state => {
    if (!ctx) return;
    const nacelle = Math.round(90 - Math.max(0, -(state.pitch ?? 0)) * NACELLE_SHARE * 180 / Math.PI);
    const values = [Math.round(state.speed * 1.94384), Math.round(state.position.y * 3.28084), Math.round(state.verticalSpeed * 196.85),
      Math.round(state.throttle * 100), Math.round((state.rotorSpeed ?? 0) * 100), nacelle, state.autopilot];
    if (values.join() === lastText) return; lastText = values.join();
    ctx.fillStyle = palette.ink; ctx.fillRect(0, 0, 1024, 360);
    ctx.textAlign = 'left'; ctx.fillStyle = palette.shell; ctx.font = '500 25px "DM Sans", sans-serif'; ctx.fillText(`${type.name.toUpperCase()}   /   ${type.registration}`, 28, 44);
    ctx.fillStyle = palette.signal; ctx.textAlign = 'right'; ctx.font = '500 26px "DM Sans", sans-serif'; ctx.fillText(state.autopilot ? 'HOVER HOLD' : 'MANUAL', 995, 44);
    ['AIRSPEED / KT', 'ALTITUDE / FT', 'VSI / FT/MIN'].forEach((label, i) => {
      const x = 28 + i * 333; ctx.textAlign = 'left'; ctx.fillStyle = palette.muted; ctx.font = '24px "DM Sans", sans-serif'; ctx.fillText(label, x, 105);
      ctx.fillStyle = palette.shell; ctx.font = '500 74px "Barlow Condensed", sans-serif'; ctx.fillText(String(values[i]), x, 197);
    });
    ctx.fillStyle = palette.muted; ctx.font = '25px "DM Sans", sans-serif'; ctx.fillText(`COLL ${values[3]}%    NR ${values[4]}%    ${airship ? 'PROPS' : 'NACELLES'} ${values[5]}°`, 28, 267);
    ctx.fillStyle = palette.signal; ctx.font = '23px "DM Sans", sans-serif'; ctx.fillText(`${Math.round(type.flight.hoverCollective * 100)}% HOVER   ·   ${airship ? 'W SWIVELS THE PROPELLERS FORWARD' : 'W TILTS THE NACELLES FORWARD'}`, 28, 326);
    texture.needsUpdate = true;
  };
  return cockpit;
}
