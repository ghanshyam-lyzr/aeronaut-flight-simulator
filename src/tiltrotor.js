import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tiltrotor as type } from './tiltrotor-type.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const palette = {
  body: 'hsl(210, 14%, 88%)', accent: 'hsl(196, 52%, 32%)', stripe: 'hsl(28, 78%, 56%)', ink: 'hsl(205, 21%, 13%)',
  glass: 'hsl(205, 22%, 30%)', metal: 'hsl(200, 11%, 63%)', rubber: 'hsl(210, 15%, 9%)', signal: 'hsl(77, 88%, 67%)',
  muted: 'hsl(200, 10%, 65%)', shell: 'hsl(60, 9%, 96%)',
};
// Metres; nose -Z. The wing sits on the cabin roof; its tips carry the tilting nacelles whose pivot is the wing spar.
export const D = { span: 10.2, wingY: 1.05, wingZ: -0.4, rotorRadius: 3.9, hubAbove: 1.55, wheel: 0.32, noseZ: -3.9, mainX: 1.25, mainZ: 0.9 };
/** How much of a forward (nose-down) cyclic tilt the nacelles take, so the cabin keeps only the rest. */
export const NACELLE_SHARE = 0.8;

/** Original procedural Corvara V2; no textures, assets or model downloads. */
export function createTiltrotor() {
  const airframe = new THREE.Group();
  const standard = (color, roughness = 0.35, metalness = 0.15) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const materials = {
    body: new THREE.MeshPhysicalMaterial({ color: palette.body, roughness: 0.3, metalness: 0.12, clearcoat: 0.8, side: THREE.DoubleSide }),
    accent: standard(palette.accent), stripe: standard(palette.stripe), ink: standard(palette.ink, 0.5, 0.4),
    metal: standard(palette.metal, 0.25, 0.85), rubber: standard(palette.rubber, 0.88), blades: standard(palette.ink, 0.45, 0.3),
    signal: standard(palette.signal, 0.45),
    glass: new THREE.MeshPhysicalMaterial({ color: palette.glass, roughness: 0.06, metalness: 0.55, clearcoat: 1, side: THREE.DoubleSide }),
  };
  function part(geometry, material, parent = airframe, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function ellipsoid(at, scale, material, parent = airframe) {
    const m = part(new THREE.SphereGeometry(1, 28, 16), material, parent); m.position.set(...at); m.scale.set(...scale); return m;
  }
  function box(size, at, material, parent = airframe, name = '') {
    const m = part(new THREE.BoxGeometry(...size), material, parent, name); m.position.set(...at); return m;
  }
  function rod(a, b, radius, material = materials.metal, parent = airframe) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const m = part(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 8), material, parent);
    m.position.copy(start).add(end).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()); return m;
  }

  // Cabin, glazed nose, tapering tail cone and a belly stripe.
  ellipsoid([0, 0, -0.6], [0.98, 1.05, 4.6], materials.body);
  ellipsoid([0, 0.32, 3.4], [0.55, 0.58, 3], materials.body);
  ellipsoid([0, 0.38, -3.75], [0.78, 0.62, 1.45], materials.glass);
  for (const side of [-1, 1]) {
    box([0.02, 0.12, 6.4], [side * 0.97, -0.2, -0.6], materials.stripe);
    for (let i = 0; i < 4; i++) ellipsoid([side * 0.95, 0.25, -2.1 + i * 0.95], [0.03, 0.26, 0.32], materials.glass);
    ellipsoid([side * 1.05, -0.62, D.mainZ], [0.42, 0.34, 1.5], materials.accent); // gear sponsons
  }
  // Straight high wing with accent tips; an H-tail with twin fins.
  box([D.span - 0.6, 0.26, 1.7], [0, D.wingY, D.wingZ], materials.body);
  box([0.3, 0.27, 1.7], [-(D.span / 2 - 0.45), D.wingY, D.wingZ], materials.accent);
  box([0.3, 0.27, 1.7], [D.span / 2 - 0.45, D.wingY, D.wingZ], materials.accent);
  box([0.4, 0.5, 1.6], [0, D.wingY - 0.25, D.wingZ], materials.body); // wing fairing
  box([4.2, 0.14, 1.05], [0, 0.72, 6.1], materials.body);
  for (const side of [-1, 1]) box([0.12, 1.55, 1.15], [side * 2.1, 1.15, 6.15], materials.accent);

  // Nacelles pivot at the wingtips: upright for hover, tilting forward with the cyclic. Each carries a proprotor.
  const nacelles = [], rotors = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'tilting nacelle'; pivot.position.set(side * D.span / 2, D.wingY, D.wingZ); airframe.add(pivot);
    const shell = part(new THREE.CylinderGeometry(0.4, 0.46, 2.6, 20), materials.accent, pivot); shell.position.y = 0.15;
    ellipsoid([0, -1.15, 0], [0.46, 0.35, 0.46], materials.accent, pivot);
    box([0.04, 0.5, 0.06], [side * 0.47, 0.4, 0], materials.stripe, pivot);
    const rotor = new THREE.Group(); rotor.name = 'proprotor'; rotor.position.y = D.hubAbove; pivot.add(rotor);
    const spinner = part(new THREE.ConeGeometry(0.32, 0.6, 16), materials.metal, rotor); spinner.position.y = 0.22;
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Group(); blade.rotation.y = i * Math.PI * 2 / 3; rotor.add(blade);
      box([D.rotorRadius - 0.35, 0.05, 0.36], [(D.rotorRadius + 0.35) / 2, 0, 0], materials.blades, blade).rotation.x = 0.18;
      box([0.3, 0.06, 0.37], [D.rotorRadius - 0.15, 0, 0], materials.signal, blade);
    }
    nacelles.push({ pivot, side }); rotors.push({ rotor, side });
  }

  // Fixed tricycle wheels: a nose wheel and two on the sponsons; tyres meet the runway top exactly.
  const datum = -type.flight.groundClearance;
  function wheel(x, z, radius) {
    const hub = new THREE.Group(); hub.name = 'fixed wheel'; hub.position.set(x, datum + radius, z); airframe.add(hub);
    const tyre = part(new THREE.CylinderGeometry(radius, radius, radius * 0.6, 16), materials.rubber, hub, 'tyre'); tyre.rotation.z = Math.PI / 2;
    const cap = part(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, radius * 0.64, 12), materials.metal, hub); cap.rotation.z = Math.PI / 2;
    rod([x, datum + radius, z], [x * 0.85, -0.55, z], 0.06);
  }
  wheel(0, D.noseZ, D.wheel * 0.8);
  for (const side of [-1, 1]) wheel(side * D.mainX, D.mainZ, D.wheel);

  // Position lights on the wing tips and tail, a red beacon on the roof, through the shared rig.
  const bulbs = [];
  for (const [x, y, z, color] of [[-D.span / 2 + 0.3, D.wingY, D.wingZ + 0.86, '#ff4534'], [D.span / 2 - 0.3, D.wingY, D.wingZ + 0.86, '#56ff8a'],
    [0, 0.62, 6.45, '#fff6df'], [0, 1.08, 1.2, '#ff3a2a']]) {
    bulbs.push(ellipsoid([x, y, z], [0.07, 0.06, 0.09], new THREE.MeshBasicMaterial({ color, toneMapped: false })));
  }
  const rig = createLightRig(airframe, D.span); rig.fromBulbs(bulbs);

  // Batch only immutable root meshes. Nacelles, rotors, wheels and light bulbs keep their own nodes.
  const batches = new Map(); airframe.updateMatrixWorld(true);
  for (const m of [...airframe.children]) if (m.isMesh && !bulbs.includes(m)) {
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld), flat = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== flat) geo.dispose(); flat.deleteAttribute('uv');
    const list = batches.get(m.material) ?? []; list.push(flat); batches.set(m.material, list);
    airframe.remove(m); m.geometry.dispose();
  }
  for (const [mat, geometries] of batches) { part(mergeGeometries(geometries), mat, airframe, 'fixed airframe'); geometries.forEach(g => g.dispose()); }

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
export function createTiltrotorCockpit() {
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
    ctx.fillStyle = palette.muted; ctx.font = '25px "DM Sans", sans-serif'; ctx.fillText(`COLL ${values[3]}%    NR ${values[4]}%    NACELLES ${values[5]}°`, 28, 267);
    ctx.fillStyle = palette.signal; ctx.font = '23px "DM Sans", sans-serif'; ctx.fillText(`${Math.round(type.flight.hoverCollective * 100)}% HOVER   ·   W TILTS THE NACELLES FORWARD`, 28, 326);
    texture.needsUpdate = true;
  };
  return cockpit;
}
