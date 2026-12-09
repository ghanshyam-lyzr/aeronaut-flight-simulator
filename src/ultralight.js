import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const colors = {
  fabric: 'hsl(48, 24%, 90%)', frame: 'hsl(176, 40%, 25%)', stripe: 'hsl(34, 45%, 62%)',
  dark: 'hsl(210, 15%, 12%)', metal: 'hsl(200, 12%, 65%)', tips: 'hsl(77, 70%, 59%)',
  panel: 'hsl(210, 8%, 9%)', ink: 'hsl(60, 9%, 96%)', muted: 'hsl(200, 10%, 65%)', signal: 'hsl(77, 88%, 67%)',
};

/** Original 9.6 m parasol pusher, in metres, nose towards -Z. No downloaded assets. */
export function createUltralight() {
  const type = aircraftType('ultralight'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const standard = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const materials = { fabric: standard(colors.fabric), frame: standard(colors.frame, 0.35), stripe: standard(colors.stripe),
    dark: standard(colors.dark), metal: standard(colors.metal, 0.3), tips: standard(colors.tips) };
  const surfaces = { ailerons: [], elevators: [], rudder: [] }, wheels = [];
  function part(geometry, material, parent = group, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function box(size, at, material, parent = group, name = '') {
    const m = part(new THREE.BoxGeometry(...size), material, parent, name); m.position.set(...at); return m;
  }
  function rod(a, b, radius = 0.025, material = materials.frame) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    const m = part(new THREE.CylinderGeometry(radius, radius, delta.length(), 8), material);
    m.position.copy(start).add(end).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()); return m;
  }
  // Tapered, lightly cambered fabric aerofoil. Moving trailing edges keep their own pivots.
  function foil(span, chord, thickness, at, material, name, kind = null, side = 1, vertical = false) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.quadraticCurveTo(chord * 0.2, thickness, chord, 0);
    shape.quadraticCurveTo(chord * 0.3, -thickness * 0.45, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 8 });
    // Extrusion Z becomes span X; shape X becomes aft Z; thickness remains Y.
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    geo.translate(-span / 2, 0, 0);
    if (vertical) geo.rotateZ(Math.PI / 2);
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(...at); group.add(pivot);
    part(geo, material, pivot, `${name} fabric`);
    if (kind) surfaces[kind].push({ pivot, side, angle: 0, axis: vertical ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0) });
    return pivot;
  }
  foil(9.6, 1.15, 0.13, [0, 0.95, -0.8], materials.fabric, 'parasol wing');
  foil(3.8, 0.35, 0.025, [0, 0.95, 0.35], materials.fabric, 'fixed centre trailing edge');
  for (const side of [-1, 1]) {
    foil(2.85, 0.35, 0.025, [side * 3.3, 0.95, 0.35], materials.frame, 'aileron', 'ailerons', side);
    box([0.12, 0.018, 1.35], [side * 4.65, 1.015, -0.1], materials.stripe);
    rod([side * 0.28, -0.25, 0.05], [side * 3.2, 0.94, -0.6]);
    rod([side * 0.28, -0.25, 0.05], [side * 3.2, 0.94, 0.4]);
    rod([side * 0.28, -0.25, -0.9], [side * 0.65, 0.94, -0.6]);
    rod([side * 0.28, -0.25, 0.35], [side * 0.65, 0.94, 0.4]);
    // Booms leave the entire prop disc clear. Twin fins keep the open centreline visible.
    rod([side * 0.9, 0.12, 0.3], [side * 0.9, 0.27, 3.55], 0.035);
    rod([side * 0.9, 0.27, 3.55], [side * 2.2, 0.95, 0.15], 0.014, materials.metal);
    foil(0.8, 0.52, 0.07, [side * 0.9, 0.64, 3.0], materials.fabric, 'fin', null, side, true);
    foil(0.8, 0.25, 0.02, [side * 0.9, 0.64, 3.52], materials.frame, 'rudder', 'rudder', side, true);
  }
  foil(2.2, 0.5, 0.07, [0, 0.28, 3.0], materials.fabric, 'tailplane');
  foil(2.2, 0.28, 0.02, [0, 0.28, 3.5], materials.frame, 'elevator', 'elevators');

  // Exposed seat, harness, shallow foot pod and a small instrument board; no enclosed cabin.
  rod([0, -0.32, -1.75], [0, -0.32, 0.65], 0.055);
  const pod = part(new THREE.SphereGeometry(1, 20, 10), materials.fabric); pod.scale.set(0.32, 0.17, 0.7); pod.position.set(0, -0.22, -1.05);
  box([0.5, 0.1, 0.52], [0, -0.03, -0.2], materials.dark);
  box([0.5, 0.62, 0.1], [0, 0.25, 0.09], materials.dark);
  for (const side of [-1, 1]) rod([side * 0.17, 0.51, 0.015], [side * 0.08, 0.02, -0.14], 0.018, materials.stripe);
  box([0.52, 0.24, 0.05], [0, 0.2, -0.95], materials.frame);
  rod([0, -0.1, -0.65], [0, 0.15, -0.65], 0.018, materials.dark);
  // Small air-cooled engine behind the seat, driving a two-blade pusher behind the wing.
  rod([0, -0.2, 0.55], [0, 0.7, 0.7], 0.045);
  box([0.36, 0.25, 0.35], [0, 0.65, 0.7], materials.metal);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) box([0.12, 0.022, 0.18], [side * 0.22, 0.6 + i * 0.045, 0.7], materials.dark);
  const prop = new THREE.Group(); prop.name = 'pusher propeller'; prop.position.set(0, 0.7, 1.12); group.add(prop);
  for (const side of [-1, 1]) {
    const blade = box([0.085, 0.55, 0.025], [0, side * 0.32, 0], materials.dark, prop); blade.rotation.y = side * 0.3;
    box([0.09, 0.06, 0.03], [0, side * 0.59, 0], materials.tips, prop);
  }
  const hub = part(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12), materials.metal, prop); hub.rotation.x = Math.PI / 2;
  const datum = 0.925 - type.groundClearance;
  for (const [x, z, radius] of [[-1.05, 0.2, 0.24], [1.05, 0.2, 0.24], [0, -1.45, 0.17]]) {
    const y = datum + radius; rod([x * 0.2, -0.28, z < 0 ? -1.2 : 0.1], [x, y, z], 0.035);
    const wheel = new THREE.Group(); wheel.name = 'fixed wheel'; wheel.position.set(x, y, z); group.add(wheel); wheels.push({ wheel, radius });
    for (const [r, width, mat] of [[radius, 0.13, materials.dark], [radius * 0.5, 0.14, materials.metal]]) {
      const m = part(new THREE.CylinderGeometry(r, r, width, 16), mat, wheel); m.rotation.z = Math.PI / 2;
    }
  }
  // Only immutable root meshes are batched. Prop, wheels and control pivots retain their geometry and names.
  // Ultralight position lights: red and green at the wingtips and white at the tail; no strobes or beacon.
  const bulbs = [[-4.82, 1.0, -0.25, '#ff4534'], [4.82, 1.0, -0.25, '#56ff8a'], [0, 0.3, 3.8, '#fff6df']].map(([x, y, z, color]) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    bulb.position.set(x, y, z); bulb.scale.set(0.05, 0.045, 0.065); group.add(bulb); return bulb;
  });
  const rig = createLightRig(group, 9.6); rig.fromBulbs(bulbs, { strobes: false });
  const batches = new Map(); group.updateMatrixWorld(true);
  for (const m of [...group.children]) if (m.isMesh) {
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld), flat = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== flat) geo.dispose(); flat.deleteAttribute('uv');
    const list = batches.get(m.material) ?? []; list.push(flat); batches.set(m.material, list);
    group.remove(m); m.geometry.dispose();
  }
  for (const [mat, geometries] of batches) { part(mergeGeometries(geometries), mat, group, 'fixed frame'); geometries.forEach(g => g.dispose()); }
  let previous = null, previousTime = 0;
  const deflection = { ailerons: 0, elevators: 0, rudder: 0 };
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.fabric], accent: [materials.frame], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      rig.update(dt, state);
      prop.rotation.z -= dt * (20 + clamp(state.spool ?? throttle, 0, 1) * 150);
      if (state.grounded) for (const { wheel, radius } of wheels) wheel.rotation.x -= dt * (state.speed ?? 0) / radius;
      if (dt > 0) {
        const now = { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
        const time = state.flightTime ?? previousTime;
        if (!previous || time < previousTime) {
          previous = now;
          for (const key of Object.keys(deflection)) deflection[key] = 0;
        }
        const rate = key => Math.atan2(Math.sin(now[key] - previous[key]), Math.cos(now[key] - previous[key])) / dt;
        const live = state.grounded || state.crashed ? 0 : 1, smooth = (a, b) => mix(a, b, 1 - Math.exp(-7 * dt));
        deflection.ailerons = smooth(deflection.ailerons, clamp(rate('bank') * 0.6, -0.35, 0.35) * live);
        deflection.elevators = smooth(deflection.elevators, clamp(-rate('pitch') * 1.6, -0.35, 0.35) * live);
        deflection.rudder = smooth(deflection.rudder, clamp((rate('heading') - 9.81 * Math.tan(now.bank) / Math.max(state.speed ?? 0, 24)) * 2, -0.35, 0.35) * live);
        previous = now; previousTime = time;
      }
      for (const [kind, list] of Object.entries(surfaces)) for (const s of list) {
        s.angle = kind === 'ailerons' ? -deflection.ailerons * s.side : deflection[kind];
        s.pivot.quaternion.setFromAxisAngle(s.axis, s.angle);
      }
    },
    get gearPosition() { return 1; },
    get surfaces() { return { ...Object.fromEntries(Object.entries(surfaces).map(([k, list]) => [k, list.map(s => s.angle)])), flaps: [] }; },
    get lights() { return rig.lights; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}

/** A low, open instrument board: power/configuration on phones, additional live flight values on desktops. */
export function createUltralightCockpit() {
  const root = new THREE.Group(); root.name = 'Sova U1 — cockpit';
  const dark = new THREE.MeshStandardMaterial({ color: colors.dark, roughness: 0.8 });
  const panels = {};
  for (const [name, width, height, x, y, pixels] of [
    ['wide', 1.95, 0.29, 0, -0.39, [1170, 174]], ['compact', 0.9, 0.18, -0.05, 0.12, [720, 144]],
  ]) {
    const group = new THREE.Group(); group.name = `${name} board`; group.position.set(x, y, -1.84); root.add(group);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, height + 0.04, 0.07), dark); shell.position.z = -0.04; group.add(shell);
    panels[name] = { group, width, height, pixels };
  }
  let layout, lastKey, state;
  root.userData.panels = panels;
  root.userData.fit = aspect => {
    const next = aspect < 0.8 ? 'compact' : 'wide', changed = next !== layout; layout = next;
    for (const [name, p] of Object.entries(panels)) p.group.visible = name === layout;
    if (changed && state) root.userData.update(state);
  };
  root.userData.fit(16 / 9); root.userData.update = () => {};
  if (typeof document === 'undefined') {
    root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    return root;
  }
  for (const p of Object.values(panels)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = p.pixels;
    p.ctx = canvas.getContext('2d'); p.texture = new THREE.CanvasTexture(canvas); p.texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.height), new THREE.MeshBasicMaterial({ map: p.texture, toneMapped: false }));
    screen.position.z = 0.001; p.group.add(screen);
  }
  const number = (value, scale = 1) => Number.isFinite(value) ? String(Math.round(value * scale)) : '—';
  root.userData.update = current => {
    state = current;
    const values = [number(state.airspeed ?? state.speed, 1.94384), number(state.position?.y, 3.28084), number(state.verticalSpeed, 196.85), number(state.spool, 100),
      state.crashed ? 'Crashed' : state.stalled ? 'Stall' : state.grounded ? 'On ground' : state.autopilot ? 'Flight assist' : 'Manual'];
    const key = `${layout}|${values.join('|')}`; if (key === lastKey) return; lastKey = key;
    const p = panels[layout], ctx = p.ctx, [w, h] = p.pixels;
    ctx.fillStyle = colors.panel; ctx.fillRect(0, 0, w, h);
    const text = (value, x, y, size, numeric = false, color = colors.ink) => { ctx.font = `500 ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y); };
    text('Sova U1', 22, 26, 25, false, colors.muted); text(values[4], w - 210, 26, 25, false, colors.signal);
    const columns = layout === 'wide' ? [['Airspeed / kt', values[0]], ['Altitude / ft', values[1]], ['VSI / fpm', values[2]], ['Engine spool / %', values[3]]] : [['Engine spool / %', values[3]]];
    columns.forEach(([label, value], i) => { const x = 22 + i * 286; text(label, x, 70, 23, false, colors.muted); text(value, x, 111, 39, true); });
    text('Fixed gear · No flaps', layout === 'wide' ? 22 : 300, layout === 'wide' ? 153 : 100, 23, false, colors.muted);
    p.texture.needsUpdate = true;
  };
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return root;
}
