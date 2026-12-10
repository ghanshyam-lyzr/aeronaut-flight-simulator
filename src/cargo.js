import { createAircraftPaint } from './aircraft-paint.js';
import * as THREE from 'three';
import { cargo as type } from './cargo-type.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { hdMaterials, createHdKit, createSurfaceAnimator, gearDoorOpening, createPropDrive } from './hd-kit.js';
import { addLiveryDecals } from './livery-decals.js';

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;

// Montis C90, modelled in metres; the nose points down local -Z. Original geometry, not a real type.
export const CARGO_DESIGN = Object.freeze({
  length: 30, span: 40.4, wingY: 2.35, rootChord: 4.9, tipChord: 2.5, rootLE: -3.4, tipLE: -2.3,
  // Inner and outer nacelles; the propeller discs clear the cabin and each other.
  engineX: [5.7, 11.2], engineY: 1.65, propRadius: 2.05, blades: 4,
  mainWheel: 0.62, noseWheel: 0.45, mainX: 2.05, mainZ: 0.5, tandem: 0.75, noseZ: -11.3,
  gearTravel: 0.83, // main gear rises straight up into the sponsons
});
const D = CARGO_DESIGN;
// Hull stations [z, half width, half height, centre height]: blunt nose, constant hold, upswept ramp and tail cone.
const STATIONS = [
  [-15, 0.05, 0.05, -0.35], [-14.4, 0.95, 0.9, -0.3], [-13.3, 1.6, 1.6, -0.15], [-11.6, 2, 2.05, -0.03],
  [-10, 2.15, 2.2, 0], [3.5, 2.15, 2.2, 0], [6.5, 2.05, 1.95, 0.3], [10, 1.6, 1.35, 1], [13.2, 0.9, 0.75, 1.6], [15, 0.15, 0.18, 1.95],
];

/** Hull cross-section at z: a superellipse that is round at the nose and boxy along the cargo hold. */
export function cargoSection(z) {
  let i = 0;
  while (i < STATIONS.length - 2 && z > STATIONS[i + 1][0]) i++;
  const a = STATIONS[i], b = STATIONS[i + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
  return { hw: mix(a[1], b[1], u), hh: mix(a[2], b[2], u), cy: mix(a[3], b[3], u), n: 2 + 0.6 * clamp((z + 15) / 5, 0, 1) };
}

/** Procedural airframe: four propellers, moving surfaces, sponson-retracting tandem main gear and twin nose wheels. */
export function createCargo() {
  const group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const hd = hdMaterials({ white: 'hsl(80, 8%, 90%)', accent: 'hsl(84, 24%, 29%)', stripe: 'hsl(44, 62%, 60%)', tips: 'hsl(48, 92%, 56%)' });
  const materials = { paint: hd.paint, accent: hd.accent, stripe: hd.stripe, rubber: hd.rubber, metal: hd.metal, dark: hd.dark, glass: hd.glass, blades: hd.blades, tips: hd.tips };
  hd.disc.dispose();
  // The kit lofts the same hold the cargoSection stations describe: top and bottom equal, boxier aft of the nose.
  const kit = createHdKit(group, STATIONS.map(([z, hw, hh, cy]) => [z, hw, hh, hh, cy, cargoSection(z).n]));
  const { surfaces, part, skin, rod, ellipsoid, porthole, surfaceGeometry, liftingSurface } = kit;

  // ── Hull: light grey loft, an olive band with a gold edge sweeping up the tail, a darker belly, flight deck ──────────
  kit.fuselage(materials.paint, 80, 40);
  const belly = new THREE.MeshPhysicalMaterial({ color: 'hsl(85, 8%, 62%)', roughness: 0.45, metalness: 0.2, clearcoat: 0.4, side: THREE.DoubleSide });
  part(skin(-14.2, 14.4, Math.PI + 0.42, Math.PI * 2 - 0.42, 0.006, 60, 10), belly);
  const band = z => -0.18 + smooth(z, 4, 14) * 0.5;
  kit.stripe(-12.6, 14.6, band, 0.11, 0.008, materials.accent, 90);
  kit.stripe(-12.6, 14.6, z => band(z) - 0.09, 0.028, 0.008, materials.stripe, 90);
  part(skin(-14.0, -12.75, 0.32, Math.PI - 0.32, 0.014, 10, 24), materials.glass);
  for (const a of [0.32, 0.78, 1.2, Math.PI / 2, Math.PI - 1.2, Math.PI - 0.78, Math.PI - 0.32]) part(skin(-14.02, -12.73, a - 0.025, a + 0.025, 0.022, 4, 2), materials.dark);
  part(skin(-14.6, -14.05, 0.95, Math.PI - 0.95, 0.01, 4, 8), materials.dark); // anti-glare panel
  rod([0.5, 0.2, -14.2], [0.6, 0.35, -15.6], 0.05, materials.metal); // refuelling probe
  const outline = (z0, z1, a0, a1, at) => {
    for (const [s0, s1, b0, b1] of [[z0, z0 + 0.05, a0, a1], [z1 - 0.05, z1, a0, a1], [z0, z1, a1 - 0.03, a1], [z0, z1, a0, a0 + 0.03]]) {
      part(skin(s0, s1, Math.min(at(b0), at(b1)), Math.max(at(b0), at(b1)), 0.01, 2, 2), materials.dark);
    }
  };
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-12.35, at(0.3), 0.32, 0.16, 0.014, 3), materials.glass); // flight-deck side window
    part(porthole(-12.9, at(0.82), 0.22, 0.08, 0.014, 3), materials.glass); // eyebrow window
    for (const z of [-7.2, -4.6, -2.0, 0.6, 3.2]) { part(porthole(z, at(0.16), 0.17, 0.08, 0.012, 2.2), materials.glass); part(porthole(z, at(0.16), 0.22, 0.105, 0.006, 2.2), materials.dark); }
    outline(4.3, 5.3, -0.42, 0.3, at); // paratroop door
    if (side < 0) outline(-10.3, -9.3, -0.5, 0.35, at); // crew door
    part(skin(6.0, 12.9, at(-0.66) - 0.012, at(-0.66) + 0.012, 0.012, 30, 2), materials.dark); // ramp seams
    // Main-gear sponsons along the lower hull.
    kit.pod({ x: side * 1.95, y: -1.55, z0: -4.4, z1: 5.4, w: 0.86, top: 0.82, bottom: 0.84, nose: 0.2, tail: 0.3, open: 0.2, rows: 30, cols: 24 }, materials.paint);
  }
  part(skin(5.95, 6.05, Math.PI + 0.66, Math.PI * 2 - 0.66, 0.012, 2, 12), materials.dark); // ramp hinge
  part(skin(12.85, 12.95, Math.PI + 0.66, Math.PI * 2 - 0.66, 0.012, 2, 12), materials.dark);
  ellipsoid([0, 2.3, -1.0], [1.6, 0.55, 4.6], materials.paint, group, [32, 14]); // wing-root fairing above the hold

  // ── High wing: flaps and ailerons, de-icing boots, olive tips; four nacelles slung under it ────────────────────────
  const half = D.span / 2, rotors = [];
  for (const side of [-1, 1]) {
    const wing = { thick: 0.15, camber: 0.02, fowler: 0.55, side, section: t => ({ x: mix(0, half, t), y: D.wingY + 0.1 * t, z: D.rootLE + t * (D.tipLE - D.rootLE), chord: mix(D.rootChord, D.tipChord, t) }) };
    liftingSurface(wing, [['flap', 0.07, 0.6], ['aileron', 0.62, 0.96, side]], materials.paint, materials.paint, 0.72);
    part(surfaceGeometry({ ...wing, thick: 0.156 }, 0.07, 1, 0, 0.08, 16, 12), materials.metal);
    part(surfaceGeometry({ ...wing, thick: 0.157 }, 0.965, 1, 0, 1, 2, 24), materials.accent);
    for (const x of D.engineX) {
      const t = x / half, le = D.rootLE + t * (D.tipLE - D.rootLE), y = D.engineY, nx = side * x;
      kit.pod({ x: nx, y, z0: le - 3.75, z1: le + 3.9, w: 0.7, top: 0.86, bottom: 0.86, nose: 0.15, tail: 0.35, open: 0.45, rise: 0.6, rows: 22, cols: 24 }, materials.paint);
      kit.pod({ x: nx, y: y + 0.004, z0: le - 3.76, z1: le - 2.9, w: 0.706, top: 0.866, bottom: 0.866, nose: 0.6, tail: 0.02, open: 0.455, rows: 6, cols: 24 }, materials.accent);
      ellipsoid([nx, y - 0.62, le - 3.0], [0.34, 0.2, 0.6], materials.paint, group, [14, 8]); // chin intake lip
      ellipsoid([nx, y - 0.64, le - 3.45], [0.24, 0.11, 0.08], materials.dark, group, [12, 6]);
      ellipsoid([nx + side * 0.62, y + 0.3, le + 0.6], [0.14, 0.2, 0.7], materials.dark, group, [12, 8]); // exhaust
      // Six scimitar blades (tapered, swept boxes) with yellow tips around an olive spinner.
      const rotor = new THREE.Group(); rotor.name = 'propeller'; rotor.position.set(nx, y, le - 3.95); group.add(rotor); rotors.push(rotor);
      const r = D.propRadius;
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6, g = new THREE.BoxGeometry(r * 0.2, r * 0.8, 0.06, 1, 6, 1), p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const s = p.getY(k) / (r * 0.8) + 0.5; p.setX(k, p.getX(k) * mix(1, 0.45, s) + r * 0.1 * s * s); }
        g.computeVertexNormals();
        const blade = part(g, materials.blades, rotor, 'blade');
        blade.position.set(-Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, 0); blade.rotation.set(0, 0.35, a);
        const tip = part(new THREE.BoxGeometry(r * 0.1, r * 0.08, 0.065), materials.tips, rotor, 'blade tip');
        tip.position.set(-Math.sin(a) * r * 0.9 + Math.cos(a) * r * 0.1, Math.cos(a) * r * 0.9 + Math.sin(a) * r * 0.1, 0); tip.rotation.z = a;
      }
      part(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return new THREE.Vector2(0.46 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.0005, -u * 0.95); }), 24).rotateX(Math.PI / 2), materials.accent, rotor);
    }
  }

  // ── T-tail: olive fin with a gold band, rudder, dorsal fillet, a tailplane with elevators on top ───────────────────
  const fin = { thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: mix(1.9, 9, t), z: mix(8.2, 12, t), chord: mix(6.2, 3.2, t) }) };
  liftingSurface(fin, [['rudder', 0.06, 0.94]], materials.accent, materials.accent, 0.68);
  part(surfaceGeometry({ ...fin, thick: 0.125 }, 0.3, 0.36, 0, 0.68, 2, 24), materials.stripe);
  part(surfaceGeometry({ thick: 0.14, vertical: true, side: 1, section: t => ({ x: 0, y: 1.9 + t * 0.9, z: mix(4.4, 8.6, t), chord: mix(4.4, 1.0, t) }) }, 0, 1, 0, 1, 6, 20), materials.accent);
  for (const side of [-1, 1]) {
    const stab = { thick: 0.11, side, section: t => ({ x: mix(0.05, 8, t), y: 9.06 + t * 0.05, z: 11.8 + t * 1.5, chord: mix(3.2, 1.8, t) }) };
    liftingSurface(stab, [['elevator', 0.03, 1, side]], materials.paint, materials.paint, 0.64);
  }
  ellipsoid([0, 9.06, 13.3], [0.32, 0.3, 2.0], materials.accent, group, [16, 10]);

  // ── Gear: tandem main wheels rise straight up into the sponsons, twin nose wheels fold forward ──────────────────────
  const tyreDatum = 0.925 - type.groundClearance, gears = [];
  function wheel(x, y, z, radius, parent) {
    part(new THREE.CylinderGeometry(radius, radius, radius * 0.72, 24).rotateZ(Math.PI / 2).translate(x, y, z), materials.rubber, parent, 'tyre');
    part(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, radius * 0.76, 16).rotateZ(Math.PI / 2).translate(x, y, z), materials.metal, parent);
  }
  const mainY = tyreDatum + D.mainWheel; // axle height with the gear down
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.name = 'retractable main gear'; pivot.position.set(side * D.mainX, mainY, D.mainZ); group.add(pivot);
    for (const z of [-D.tandem, D.tandem]) wheel(0, 0, z, D.mainWheel, pivot);
    rod([0, 0, -D.tandem], [0, 0, D.tandem], 0.09, materials.dark, pivot);
    rod([0, 0, 0], [0, 1.35, 0], 0.11, materials.metal, pivot);
    batchStaticMeshes(pivot);
    gears.push({ pivot, side, y: mainY });
  }
  const nose = new THREE.Group(); nose.name = 'retractable nose gear'; nose.position.set(0, -1.45, D.noseZ); group.add(nose);
  const noseY = tyreDatum + D.noseWheel - nose.position.y;
  rod([0, 0, 0], [0, noseY, 0], 0.08, materials.metal, nose);
  rod([-0.32, noseY, 0], [0.32, noseY, 0], 0.06, materials.dark, nose);
  for (const x of [-0.32, 0.32]) wheel(x, noseY, 0, D.noseWheel, nose);
  batchStaticMeshes(nose);
  gears.push({ pivot: nose, side: 0 });
  // Nose-well doors: open first, shut once the leg is home (the mains rise into their sponsons).
  for (const side of [-1, 1]) kit.gearDoor({ hinge: [-side * 0.4, -1.85, -12.5], length: 1.3, width: 0.4, side, material: materials.paint });

  // ── Lights: wingtip position lights with strobes beside them, a white tail light, beacons above and below ───────────
  const rig = createLightRig(group, D.span), tipZ = D.tipLE + 0.6, tipY = D.wingY + 0.12;
  for (const side of [-1, 1]) {
    rig.light('nav', side < 0 ? '#ff4534' : '#56ff8a', side * (half + 0.05), tipY, tipZ);
    rig.light('strobe', '#f4fbff', side * (half + 0.05), tipY, tipZ + 1.2, 2.2);
  }
  rig.light('nav', '#fff6df', 0, 1.95, 15.05, 0.8);
  rig.light('beacon', '#ff3a2a', 0, 2.88, 1.5, 1.5);
  rig.light('beacon', '#ff3a2a', 0, -2.3, -6, 1);

  addLiveryDecals(kit, group, { registration: type.registration, emblem: { color: '#3c4d24', ring: '#e2c068', letter: 'M' }, color: '#2c3520', marks: [{ text: 'registration', z: 8.5, height: 1.1, angle: 0.38 }, { text: 'emblem', fin: { x: 0.3, y: 5.45, z: 12.1, height: 2.2 } }] });
  batchStaticMeshes(group);
  const animate = createSurfaceAnimator(surfaces);
  let gearPosition = 0;
  const drive = createPropDrive(rotors, { featherAxis: 'y' });
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.accent], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      rig.update(dt, state);
      const spool = clamp(state.spool ?? throttle, 0, 1);
      // All four propellers turn the same way, at the shared turbine spool.
      drive.update(dt, state, 6 + spool * 140, spool); // a dead engine's prop windmills, then feathers
      const target = state.gearDown ? 1 : 0;
      if (state.grounded || (state.flightTime ?? 1) < 0.05) gearPosition = target;
      else gearPosition += clamp(target - gearPosition, -dt / 4, dt / 4);
      for (const { pivot, angle } of kit.doors) pivot.rotation.z = angle * gearDoorOpening(gearPosition);
      for (const g of gears) {
        g.pivot.visible = gearPosition > 0.001;
        if (g.side) g.pivot.position.y = g.y + (1 - gearPosition) * D.gearTravel;
        else g.pivot.rotation.x = (1 - gearPosition) * 1.6; // nose leg folds forward into the nose
      }
      animate(dt, state);
    },
    get gearPosition() { return gearPosition; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}

/** Camera-local transport flight deck: narrow mullions, a low glass panel and four live power levers. */
export function createCargoCockpit() {
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  const panel = new THREE.Group(); panel.position.set(0, 0.25, -0.45); root.add(panel);
  const dark = new THREE.MeshStandardMaterial({ color: 'hsl(205, 20%, 13%)', roughness: 0.8 });
  const trim = new THREE.MeshStandardMaterial({ color: 'hsl(205, 12%, 30%)', metalness: 0.5, roughness: 0.4 });
  const knob = new THREE.MeshStandardMaterial({ color: 'hsl(60, 9%, 90%)', roughness: 0.5 });
  function part(g, m = dark, parent = root) { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; parent.add(mesh); return mesh; }
  function bar(a, b, r = 0.035, mat = dark, parent = root) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), mesh = part(new THREE.CylinderGeometry(r, r, start.distanceTo(end), 8), mat, parent);
    mesh.position.copy(start).add(end).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
    return mesh;
  }
  // The left seat sits 0.62 m off the centreline; the centre mullion and pedestal sit on it.
  for (const side of [-1, 1]) bar([side * 1.6, -0.9, -1.6], [side * 1.6, -0.75, -2.65], 0.05);
  for (const x of [-1.5, 0.62, 1.95]) bar([x, -0.38, -2.2], [x * 0.92, 1.55, -2.3], 0.022);
  bar([-1.55, 1.5, -2.25], [2.05, 1.5, -2.25], 0.045); // eyebrow-window frame
  const shell = part(new THREE.BoxGeometry(3.1, 0.54, 0.18), dark, panel); shell.position.set(0.1, -0.94, -1.9);
  const hood = part(new THREE.BoxGeometry(3.2, 0.06, 0.42), trim, panel); hood.position.set(0.1, -0.65, -1.96);
  const yoke = x => { bar([x, -1.42, -1.4], [x, -1.05, -1.5], 0.035, trim); bar([x - 0.17, -0.98, -1.5], [x + 0.17, -0.98, -1.5], 0.028, trim); };
  yoke(-0.02); yoke(1.26);
  const quadrant = part(new THREE.BoxGeometry(0.5, 0.12, 0.42), trim); quadrant.position.set(0.62, -1.3, -1.8);
  const levers = [-0.18, -0.06, 0.06, 0.18].map(dx => {
    const pivot = new THREE.Group(); pivot.position.set(0.62 + dx, -1.26, -1.8); root.add(pivot);
    bar([0, 0, 0], [0, 0.22, 0], 0.012, trim, pivot);
    const grip = part(new THREE.BoxGeometry(0.07, 0.045, 0.06), knob, pivot); grip.position.y = 0.23;
    return pivot;
  });
  root.userData.levers = levers;
  root.userData.fit = aspect => { panel.scale.x = Math.min(1, Math.max(0.43, aspect / 1.05)); panel.position.y = aspect < 0.8 ? 0.3 : 0.25; };
  const moveLevers = state => { for (const lever of levers) lever.rotation.x = -0.65 + clamp(state.throttle ?? 0, 0, 1) * 1.05; };
  root.userData.update = moveLevers;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 250;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const screen = part(new THREE.PlaneGeometry(2.92, 0.48), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), panel);
    screen.position.set(0.1, -0.94, -1.801);
    const colors = { background: 'hsl(205 20% 10%)', ink: 'hsl(60 9% 96%)', muted: 'hsl(200 10% 65%)', signal: 'hsl(77 88% 67%)', sky: 'hsl(201 32% 31%)', earth: 'hsl(39 24% 30%)', track: 'hsl(205 15% 22%)' };
    const text = (label, x, y, size = 18, color = colors.ink) => { ctx.fillStyle = color; ctx.font = `${size}px monospace`; ctx.textAlign = 'center'; ctx.fillText(label, x, y); };
    let last = -1;
    root.userData.update = state => {
      moveLevers(state);
      const tick = Math.floor((state.flightTime ?? 0) * 8); if (tick === last) return; last = tick;
      ctx.fillStyle = colors.background; ctx.fillRect(0, 0, 1200, 250);
      text(`${type.name.toUpperCase()} / ${type.registration}`, 600, 24, 18, colors.muted);
      const knots = state.speed * 1.94384, altitude = state.position.y * 3.28084;
      text(`${Math.round(knots)} KT`, 130, 100, 30, colors.signal); text(`${Math.round(altitude)} FT`, 130, 145, 24);
      text(`HDG ${String(Math.round(state.heading * 180 / Math.PI) % 360).padStart(3, '0')}`, 130, 185, 18);
      text(`VS ${Math.round(state.verticalSpeed * 196.85 / 10) * 10}`, 130, 215, 16, colors.muted);
      // One shared spool drives all four engines in this model, so the four columns always agree.
      const power = clamp(state.spool ?? 0, 0, 1);
      text('ENGINE POWER %', 900, 55, 14, colors.muted);
      for (let i = 0; i < 4; i++) {
        const x = 810 + i * 60;
        ctx.fillStyle = colors.track; ctx.fillRect(x - 12, 70, 24, 110);
        ctx.fillStyle = colors.signal; ctx.fillRect(x - 12, 180 - power * 110, 24, power * 110);
        text(String(i + 1), x, 200, 15, colors.muted); text(String(Math.round(power * 100)), x, 225, 17);
      }
      text(`FLAPS ${state.flaps * 15}°`, 1105, 115, 18); text(`GEAR ${state.gearDown ? 'DOWN' : 'UP'}`, 1105, 155, 18);
      text(type.badge, 1105, 200, 18, colors.muted);
      ctx.save(); ctx.beginPath(); ctx.rect(435, 50, 330, 180); ctx.clip(); ctx.translate(600, 140); ctx.rotate(-state.bank); ctx.translate(0, state.pitch * 120);
      ctx.fillStyle = colors.sky; ctx.fillRect(-260, -300, 520, 300); ctx.fillStyle = colors.earth; ctx.fillRect(-260, 0, 520, 300);
      ctx.strokeStyle = colors.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-250, 0); ctx.lineTo(250, 0); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = colors.signal; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(550, 140); ctx.lineTo(585, 140); ctx.lineTo(600, 148); ctx.lineTo(615, 140); ctx.lineTo(650, 140); ctx.stroke();
      texture.needsUpdate = true;
    };
  }
  return root;
}
