import { createAircraftPaint } from './aircraft-paint.js';
import { createBladeCone } from './rotor-cone.js';
import * as THREE from 'three';
import { createLightRig } from './aircraft-lights.js';
import { batchStaticMeshes } from './static-batch.js';
import { createHdKit } from './hd-kit.js';

const mix = THREE.MathUtils.lerp;

const palette = {
  shell: 'hsl(48, 18%, 89%)', rescue: 'hsl(9, 73%, 48%)', ink: 'hsl(205, 21%, 13%)',
  glass: 'hsl(197, 32%, 22%)', metal: 'hsl(200, 11%, 63%)', signal: 'hsl(77, 88%, 67%)',
};
const material = (color, roughness = 0.35, metalness = 0.25) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Fuselage stations: z, half width, top height, bottom depth, centre height, exponent. A rounded glazed nose, a wide
// five-seat cabin, the engine deck behind it and a waist that narrows into the tail boom.
const HULL = [
  [-2.95, 0.05, 0.05, 0.05, -0.15, 2], [-2.75, 0.55, 0.6, 0.55, -0.05, 2], [-2.2, 0.95, 1.0, 0.82, 0.05, 2.2],
  [-1.3, 1.18, 1.15, 0.9, 0.1, 2.4], [0.2, 1.2, 1.2, 0.9, 0.12, 2.5], [1.2, 1.05, 1.15, 0.75, 0.2, 2.4],
  [2.0, 0.6, 0.85, 0.4, 0.45, 2.2], [2.6, 0.33, 0.36, 0.3, 0.6, 2], [2.8, 0.31, 0.32, 0.29, 0.6, 2],
];

/** Original Laret H4 light helicopter, high-detail. Metres; nose -Z, rotor axis +Y, tail +Z. */
export function createHelicopter() {
  const group = new THREE.Group();
  group.name = 'Laret H4 — A-LH04';
  const physical = (color, roughness) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  const materials = {
    paint: physical(palette.shell, 0.28), rescue: physical(palette.rescue, 0.3),
    glass: new THREE.MeshPhysicalMaterial({ color: palette.glass, roughness: 0.05, metalness: 0.55, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }),
    ink: material(palette.ink), metal: material(palette.metal, 0.25, 0.85), signal: material(palette.signal),
  };
  for (const m of [materials.ink, materials.metal, materials.signal]) m.side = THREE.DoubleSide;
  const kit = createHdKit(group, HULL), { part, skin, grid, rod, ellipsoid, porthole, surfaceGeometry } = kit;

  // ── Cabin: white upper loft over a rescue-red lower half; wrap-around glazing, chin windows and door windows ────────
  kit.fuselage(materials.paint, 56, 40);
  part(skin(-2.85, 2.75, Math.PI + 0.12, Math.PI * 2 - 0.12, 0.006, 40, 16), materials.rescue);
  part(skin(-2.92, -1.2, 0.08, Math.PI - 0.08, 0.012, 12, 24), materials.glass);
  part(skin(-2.94, -1.18, Math.PI / 2 - 0.03, Math.PI / 2 + 0.03, 0.02, 6, 2), materials.ink); // centre post
  part(skin(-1.24, -1.16, 0.08, Math.PI - 0.08, 0.02, 2, 20), materials.ink); // windscreen frame
  for (const side of [-1, 1]) {
    const at = a => side > 0 ? a : Math.PI - a;
    part(porthole(-2.3, at(-0.45), 0.32, 0.22, 0.012, 3), materials.glass); // chin window
    part(porthole(-0.6, at(0.3), 0.42, 0.34, 0.012, 5), materials.glass); // front door
    part(porthole(0.45, at(0.3), 0.36, 0.3, 0.012, 5), materials.glass); // rear door
    for (const [z0, z1] of [[-1.1, -0.1], [-0.05, 0.9]]) for (const [s0, s1, a0, a1] of [[z0, z0 + 0.03, -0.6, 0.75], [z1 - 0.03, z1, -0.6, 0.75], [z0, z1, 0.72, 0.75], [z0, z1, -0.6, -0.57]]) {
      part(skin(s0, s1, Math.min(at(a0), at(a1)), Math.max(at(a0), at(a1)), 0.009, 2, 2), materials.ink); // door seams
    }
    rod([side * 1.2, -0.45, -0.45], [side * 1.2, -0.45, 0.3], 0.025, materials.metal); // step
  }

  // ── Engine deck: a cowling hump with intake grilles, an exhaust, the mast fairing and a swashplate ───────────────────
  kit.pod({ y: 1.18, z0: -0.5, z1: 2.4, w: 0.62, top: 0.42, bottom: 0.2, nose: 0.25, tail: 0.4, open: 0.2, rows: 24, cols: 20 }, materials.paint);
  for (const side of [-1, 1]) ellipsoid([side * 0.6, 1.25, 0.6], [0.05, 0.16, 0.42], materials.ink, group, [12, 8]);
  rod([0.25, 1.35, 1.9], [0.32, 1.5, 2.55], 0.13, materials.metal); // exhaust
  ellipsoid([0, 1.62, 0], [0.32, 0.22, 0.45], materials.paint, group, [16, 10]);
  rod([0, 1.6, 0], [0, 2.1, 0], 0.09, materials.metal);
  part(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20).translate(0, 1.9, 0), materials.metal);

  // ── Tapered tail boom with a red band, swept fin with a tail skid, stabiliser with red endplates ────────────────────
  part(grid(20, 20, (u, v) => {
    const z = mix(2.4, 6.75, u), r = mix(0.32, 0.13, u), a = v * Math.PI * 2;
    return new THREE.Vector3(r * Math.cos(a), mix(0.62, 0.92, u) + r * Math.sin(a), z);
  }), materials.paint);
  part(grid(4, 20, (u, v) => {
    const z = mix(4.2, 4.6, u), r = mix(0.24, 0.225, u) + 0.006, a = v * Math.PI * 2;
    return new THREE.Vector3(r * Math.cos(a), mix(0.8, 0.83, u) + r * Math.sin(a), z);
  }), materials.rescue);
  const fin = { thick: 0.12, vertical: true, side: 1, section: t => ({ x: 0, y: 0.75 + t * 1.55, z: 5.85 + t * 0.7, chord: mix(0.95, 0.5, t) }) };
  part(surfaceGeometry(fin, 0, 1, 0, 1, 8, 24), materials.rescue);
  part(surfaceGeometry({ ...fin, section: t => ({ x: 0, y: 0.8 - t * 0.6, z: 6.0 + t * 0.25, chord: mix(0.75, 0.45, t) }) }, 0, 1, 0, 1, 4, 20), materials.rescue);
  rod([0, 0.2, 6.35], [0, 0.0, 6.6], 0.025, materials.metal); // tail skid
  for (const side of [-1, 1]) {
    part(surfaceGeometry({ thick: 0.12, side, section: t => ({ x: mix(0.1, 1.25, t), y: 0.78, z: 5.15 + t * 0.08, chord: 0.62 }) }, 0, 1, 0, 1, 4, 20), materials.paint);
    part(surfaceGeometry({ thick: 0.1, vertical: true, side, section: t => ({ x: 1.27, y: 0.55 + t * 0.55, z: 5.1 + t * 0.12, chord: 0.7 }) }, 0, 1, 0, 1, 2, 20), materials.rescue);
  }

  // ── Skids: soles 1.6 m below the origin, curling up at the front, on two arched cross tubes ───────────────────────
  for (const side of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3([[1.18, -1.28, -2.3], [1.27, -1.48, -1.95], [1.28, -1.54, -1.4], [1.28, -1.54, 0.6], [1.28, -1.54, 1.75]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
    part(new THREE.TubeGeometry(path, 32, 0.06, 10, false), materials.ink);
    for (const z of [-1.05, 0.95]) {
      const arch = new THREE.CatmullRomCurve3([[0.55, -0.72, z], [1.05, -0.95, z + 0.02], [1.28, -1.5, z + 0.06]].map(([x, y, zz]) => new THREE.Vector3(side * x, y, zz)));
      part(new THREE.TubeGeometry(arch, 12, 0.055, 8, false), materials.metal);
    }
  }
  ellipsoid([0, -0.88, -0.3], [0.55, 0.08, 0.5], materials.ink, group, [12, 6]); // cargo hook fairing

  // ── Main rotor: hub, three tapered blades with signal tips, and the faint sweep disc; a two-by-two tail rotor ──────
  const mainRotor = new THREE.Group(); mainRotor.name = 'main rotor'; mainRotor.position.set(0, 2.15, 0); group.add(mainRotor);
  part(new THREE.CylinderGeometry(0.24, 0.3, 0.22, 16), materials.metal, mainRotor);
  part(new THREE.SphereGeometry(0.16, 12, 8).scale(1, 0.8, 1).translate(0, 0.14, 0), materials.metal, mainRotor);
  const planform = new THREE.Shape();
  planform.moveTo(0.25, -0.1); planform.lineTo(0.8, -0.16); planform.lineTo(5.0, -0.15); planform.lineTo(5.3, -0.06); planform.lineTo(5.3, 0.1); planform.lineTo(0.8, 0.13); planform.lineTo(0.25, 0.08); planform.closePath();
  const mainBlades = [];
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group(); blade.name = 'main blade'; blade.rotation.y = i * Math.PI * 2 / 3; mainRotor.add(blade); mainBlades.push(blade);
    part(new THREE.ExtrudeGeometry(planform, { depth: 0.045, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -0.022).rotateX(Math.PI / 2).rotateX(-0.06), materials.ink, blade);
    const tip = part(new THREE.BoxGeometry(0.3, 0.05, 0.26), materials.signal, blade); tip.position.x = 5.12;
  }
  const sweep = part(new THREE.RingGeometry(0.8, 5.3, 64), new THREE.MeshBasicMaterial({ color: palette.ink, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), group, 'rotor sweep');
  sweep.rotation.x = -Math.PI / 2; sweep.position.y = 2.15; sweep.castShadow = false;
  const tailRotor = new THREE.Group(); tailRotor.name = 'tail rotor'; tailRotor.position.set(0.35, 0.95, 6.45); group.add(tailRotor);
  rod([-0.25, 0, 0], [0.12, 0, 0], 0.08, materials.metal, tailRotor);
  for (let i = 0; i < 4; i++) {
    const blade = part(new THREE.BoxGeometry(0.04, 0.88, 0.13), i % 2 ? materials.ink : materials.ink, tailRotor);
    blade.rotation.x = i * Math.PI / 2;
    blade.position.set(0.1, Math.cos(blade.rotation.x) * 0.45, Math.sin(blade.rotation.x) * 0.45);
  }

  // ── Lights: red and green on the stabiliser endplates, a white tail light and a red beacon on the cowling ──────────
  const rig = createLightRig(group, 4);
  rig.light('nav', '#ff4534', -1.33, 0.85, 5.2, 0.8);
  rig.light('nav', '#56ff8a', 1.33, 0.85, 5.2, 0.8);
  rig.light('nav', '#fff6df', 0, 0.95, 6.8, 0.6);
  rig.light('beacon', '#ff3a2a', 0, 1.64, 1.7, 1.2);

  batchStaticMeshes(group);
  group.children.find(o => o.isMesh && o.material === materials.glass).name = 'cabin glazing';
  const cone = createBladeCone(mainBlades, 0.58); // the Laret H4's hover collective
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.paint], accent: [materials.rescue] }), mainRotor, tailRotor,
    get bladeCone() { return cone.angle; },
    get lights() { return rig.lights; },
    update(dt, collective = 0.58, state = {}) {
      const rpm = Math.max(0, Math.min(1, state.rotorSpeed ?? 1));
      cone.update(dt, collective, state);
      rig.update(dt, state);
      if (!state.crashed) { mainRotor.rotation.y = (mainRotor.rotation.y + dt * rpm * 38) % (2 * Math.PI); tailRotor.rotation.x = (tailRotor.rotation.x + dt * rpm * 130) % (2 * Math.PI); }
      sweep.material.opacity = state.crashed ? 0 : rpm * 0.055;
    },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}

export function createHelicopterCockpit() {
  const cockpit = new THREE.Group(); cockpit.name = 'Laret H4 — cockpit';
  const ink = material(palette.ink, 0.8, 0.1), metal = material(palette.metal, 0.3, 0.65);
  const panel = new THREE.Group(); cockpit.add(panel);
  const part = (geo, mat, x, y, z, parent = cockpit) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  // A narrow central pedestal leaves downward visibility through the bubble cabin.
  part(new THREE.BoxGeometry(1.36, 0.57, 0.24), ink, 0, -0.53, -2.1, panel);
  part(new THREE.BoxGeometry(1.48, 0.055, 0.38), ink, 0, -0.22, -2.1, panel);
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[side * 2, -1.6, -2], [side * 1.85, 0, -2.25], [side * 1.35, 1.3, -2.5], [side * 0.4, 1.75, -2.5]].map(p => new THREE.Vector3(...p)));
    part(new THREE.TubeGeometry(curve, 24, 0.036, 8, false), ink, 0, 0, 0);
    part(new THREE.BoxGeometry(0.04, 0.04, 1), metal, side * 1.8, -1.2, -1.8);
  }
  // Canvas instruments show the actual flight state, rather than painted cruise values.
  let texture, canvas, ctx, lastText = '';
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 360; ctx = canvas.getContext('2d');
    texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    part(new THREE.PlaneGeometry(1.26, 0.44), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), 0, -0.52, -1.97, panel);
  }
  cockpit.userData.fit = aspect => { panel.scale.x = Math.min(1, Math.max(0.5, aspect / 0.9)); panel.position.y = aspect < 0.8 ? 0.18 : 0; };
  cockpit.userData.update = state => {
    if (!ctx) return;
    const values = [Math.round(state.speed * 1.94384), Math.round(state.position.y * 3.28084), Math.round(state.verticalSpeed * 196.85), Math.round(state.throttle * 100), Math.round(state.rotorSpeed * 100), state.autopilot];
    if (values.join() === lastText) return; lastText = values.join();
    ctx.fillStyle = palette.ink; ctx.fillRect(0, 0, 1024, 360);
    ctx.textAlign = 'left'; ctx.fillStyle = palette.shell; ctx.font = '500 25px "DM Sans", sans-serif'; ctx.fillText('LARET H4   /   A-LH04', 28, 44);
    ctx.fillStyle = palette.signal; ctx.font = '500 26px "DM Sans", sans-serif'; ctx.textAlign = 'right'; ctx.fillText(state.autopilot ? 'HOVER HOLD' : 'MANUAL', 995, 44);
    for (let i = 0; i < 3; i++) {
      const x = 28 + i * 333; ctx.textAlign = 'left'; ctx.fillStyle = palette.metal; ctx.font = '24px "DM Sans", sans-serif'; ctx.fillText(['AIRSPEED / KT', 'ALTITUDE / FT', 'VSI / FT/MIN'][i], x, 105);
      ctx.fillStyle = palette.shell; ctx.font = '500 74px "Barlow Condensed", sans-serif'; ctx.fillText(String(values[i]), x, 197);
    }
    ctx.fillStyle = palette.metal; ctx.font = '25px "DM Sans", sans-serif'; ctx.fillText(`COLL ${values[3]}%    NR ${values[4]}%    FIXED SKIDS`, 28, 267);
    ctx.fillStyle = palette.signal; ctx.font = '23px "DM Sans", sans-serif'; ctx.fillText('58% HOVER   ·   SPACE: HOVER HOLD', 28, 326); texture.needsUpdate = true;
  };
  return cockpit;
}

export function disposeObject(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => { if (o.geometry) geometries.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { materials.add(m); if (m.map) textures.add(m.map); } });
  geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose());
}
