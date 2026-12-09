import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aircraftType } from './fleet.js';
import { createAircraftPaint } from './aircraft-paint.js';
import { disposeObject } from './helicopter.js';
import { createLightRig } from './aircraft-lights.js';
import { createBladeCone } from './rotor-cone.js';

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const colors = {
  body: 'hsl(14, 62%, 48%)', frame: 'hsl(210, 14%, 24%)', stripe: 'hsl(44, 38%, 88%)',
  dark: 'hsl(210, 15%, 12%)', metal: 'hsl(200, 12%, 65%)', tips: 'hsl(77, 70%, 59%)', glass: 'hsl(196, 30%, 78%)',
  panel: 'hsl(210, 8%, 9%)', ink: 'hsl(60, 9%, 96%)', muted: 'hsl(200, 10%, 65%)', signal: 'hsl(77, 88%, 67%)',
};
/** Rotor speed in rpm: airflow through the disc drives it in flight; the pre-rotator and the roll spin it up on the ground. */
export function gyroRotorRpm(state = {}) {
  const speed = Math.max(0, state.airspeed ?? state.speed ?? 0);
  if (state.crashed) return 0;
  return Math.round(Math.min(420, (state.grounded ? 60 + clamp(state.throttle ?? 0, 0, 1) * 120 : 220) + speed * 5.5));
}

/** Original 8.4 m-rotor tandem gyroplane, in metres, nose towards -Z. No downloaded assets. */
export function createGyro() {
  const type = aircraftType('gyro'), group = new THREE.Group(); group.name = `${type.name} — ${type.registration}`;
  const standard = (color, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const materials = { body: standard(colors.body, 0.4), frame: standard(colors.frame, 0.35), stripe: standard(colors.stripe),
    dark: standard(colors.dark), metal: standard(colors.metal, 0.3), tips: standard(colors.tips), blades: standard(colors.dark, 0.45),
    glass: new THREE.MeshStandardMaterial({ color: colors.glass, roughness: 0.1, transparent: true, opacity: 0.42, side: THREE.DoubleSide }) };
  const wheels = [], rudders = [];
  function part(geometry, material, parent = group, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function box(size, at, material, parent = group, name = '') {
    const m = part(new THREE.BoxGeometry(...size), material, parent, name); m.position.set(...at); return m;
  }
  function ellipsoid(at, scale, material, parent = group) {
    const m = part(new THREE.SphereGeometry(1, 24, 14), material, parent); m.position.set(...at); m.scale.set(...scale); return m;
  }
  function rod(a, b, radius = 0.03, material = materials.frame) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    const m = part(new THREE.CylinderGeometry(radius, radius, delta.length(), 8), material);
    m.position.copy(start).add(end).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()); return m;
  }
  // Symmetric aerofoil slab, span along X (or Y when vertical), chord running aft from the pivot.
  function foil(span, chord, thickness, at, material, name, vertical = false) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.quadraticCurveTo(chord * 0.25, thickness, chord, 0); shape.quadraticCurveTo(chord * 0.25, -thickness, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 8 });
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    geo.translate(-span / 2, 0, 0);
    if (vertical) geo.rotateZ(Math.PI / 2);
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(...at); group.add(pivot);
    part(geo, material, pivot, `${name} skin`);
    return pivot;
  }

  // Streamlined tandem pod with two open seats, a windscreen each and a stripe along the flank.
  ellipsoid([0, -0.35, -0.55], [0.5, 0.6, 1.45], materials.body);
  ellipsoid([0, 0.14, -0.6], [0.3, 0.13, 0.78], materials.dark);
  for (const side of [-1, 1]) box([0.02, 0.09, 1.9], [side * 0.47, -0.32, -0.55], materials.stripe);
  for (const z of [-1.05, -0.25]) {
    box([0.42, 0.42, 0.08], [0, 0.32, z + 0.22], materials.dark);
    const screen = box([0.46, 0.26, 0.02], [0, 0.34, z - 0.2], materials.glass); screen.rotation.x = -0.5;
  }
  // Mast, keel and engine behind the rear seat; the keel runs under the pusher disc to the tail.
  rod([0, 0.15, 0.15], [0, 1.6, 0.32], 0.055);
  rod([0, -0.82, 0.35], [0, -0.58, 2.95], 0.05);
  box([0.5, 0.42, 0.42], [0, -0.05, 0.78], materials.metal);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) box([0.1, 0.02, 0.3], [side * 0.3, -0.15 + i * 0.07, 0.78], materials.dark);
  rod([0, -0.05, 0.95], [0, -0.05, 1.08], 0.06, materials.metal);
  // Tall fin and rudder for directional control, a fixed stabiliser with endplate rudders; pitch and roll come from the rotor head.
  foil(1.35, 0.8, 0.09, [0, 0.12, 2.6], materials.frame, 'fin', true);
  const rudder = foil(1.35, 0.34, 0.035, [0, 0.12, 3.4], materials.body, 'rudder', true); rudders.push(rudder);
  foil(1.7, 0.45, 0.06, [0, -0.58, 2.75], materials.frame, 'stabiliser');
  for (const side of [-1, 1]) rudders.push(foil(0.42, 0.4, 0.03, [side * 0.85, -0.5, 2.78], materials.stripe, 'endplate rudder', true));

  const prop = new THREE.Group(); prop.name = 'pusher propeller'; prop.position.set(0, -0.05, 1.12); group.add(prop);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group(); blade.rotation.z = i * Math.PI * 2 / 3; prop.add(blade);
    box([0.1, 0.68, 0.025], [0, 0.42, 0], materials.blades, blade).rotation.y = 0.28;
    box([0.1, 0.07, 0.03], [0, 0.73, 0], materials.tips, blade);
  }
  const spinner = part(new THREE.ConeGeometry(0.1, 0.22, 12), materials.metal, prop); spinner.rotation.x = Math.PI / 2; spinner.position.z = 0.1;

  // Teetering two-blade rotor on a tilting head: the head pivot carries the pilot's pitch and roll, the rotor spins inside it.
  const head = new THREE.Group(); head.name = 'rotor head'; head.position.set(0, 1.65, 0.32); group.add(head);
  const rotor = new THREE.Group(); rotor.name = 'main rotor'; head.add(rotor);
  const hub = part(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 12), materials.metal, rotor); hub.position.y = 0.02;
  // Each blade hangs in its own group, turned to its azimuth, so it can droop at rest and cone under lift.
  const blades = [];
  for (const side of [-1, 1]) {
    const blade = new THREE.Group(); blade.name = 'main blade'; blade.rotation.y = side < 0 ? Math.PI : 0; rotor.add(blade); blades.push(blade);
    box([4.05, 0.035, 0.2], [2.15, 0.09, 0], materials.blades, blade);
    box([0.25, 0.04, 0.21], [4.07, 0.09, 0], materials.tips, blade);
  }
  const cone = createBladeCone(blades, 1);

  const datum = 0.925 - type.groundClearance;
  for (const [x, z, radius] of [[-0.95, 0.05, 0.22], [0.95, 0.05, 0.22], [0, -1.7, 0.16]]) {
    const y = datum + radius;
    if (x) { rod([x * 0.3, -0.72, -0.25], [x, y, z], 0.03); rod([x * 0.3, -0.72, 0.35], [x, y, z], 0.03); }
    else rod([0, -0.8, -1.55], [0, y, z], 0.035);
    if (x) ellipsoid([x, y + 0.08, z], [0.09, 0.2, 0.38], materials.body);
    const wheel = new THREE.Group(); wheel.name = 'fixed wheel'; wheel.position.set(x, y, z); group.add(wheel); wheels.push({ wheel, radius });
    for (const [r, width, mat] of [[radius, 0.12, materials.dark], [radius * 0.5, 0.13, materials.metal]]) {
      const m = part(new THREE.CylinderGeometry(r, r, width, 16), mat, wheel); m.rotation.z = Math.PI / 2;
    }
  }
  // Only immutable root meshes are batched. Rotor, prop, wheels and control pivots retain their geometry and names.
  // No wings: red and green sit on the stabiliser endplates, white aft of the keel, and a red beacon tops the fin.
  const bulbs = [[-0.88, -0.5, 3.0, '#ff4534'], [0.88, -0.5, 3.0, '#56ff8a'], [0, -0.58, 3.24, '#fff6df'], [0, 0.84, 2.9, '#ff3a2a']].map(([x, y, z, color]) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    bulb.position.set(x, y, z); bulb.scale.set(0.05, 0.045, 0.065); group.add(bulb); return bulb;
  });
  const rig = createLightRig(group, 3.6); rig.fromBulbs(bulbs, { strobes: false });
  const batches = new Map(); group.updateMatrixWorld(true);
  for (const m of [...group.children]) if (m.isMesh) {
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld), flat = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== flat) geo.dispose(); flat.deleteAttribute('uv');
    const list = batches.get(m.material) ?? []; list.push(flat); batches.set(m.material, list);
    group.remove(m); m.geometry.dispose();
  }
  for (const [mat, geometries] of batches) { part(mergeGeometries(geometries), mat, group, 'fixed frame'); geometries.forEach(g => g.dispose()); }

  let previous = null, previousTime = 0, rpm = 0;
  const deflection = { pitch: 0, roll: 0, rudder: 0 }, REST_TILT = 0.12;
  return {
    group, materials, paint: createAircraftPaint({ body: [materials.body], accent: [materials.frame], stripe: [materials.stripe] }),
    update(dt, throttle = 0.72, state = {}) {
      rig.update(dt, state);
      prop.rotation.z -= dt * (20 + clamp(state.spool ?? throttle, 0, 1) * 150);
      // The rotor eases towards its autorotation speed rather than following power, as a free rotor does.
      const target = gyroRotorRpm({ ...state, throttle });
      rpm = (state.flightTime ?? 1) < 0.05 ? target : mix(rpm, target, 1 - Math.exp(-1.2 * dt));
      rotor.rotation.y -= dt * rpm * Math.PI / 30;
      // Blades droop when stopped, run flat on the ground and cone up once they carry the aircraft.
      cone.update(dt, state.grounded ? 0 : 1, { ...state, rotorSpeed: Math.min(1, rpm / 420) });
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
        deflection.pitch = smooth(deflection.pitch, clamp(rate('pitch') * 1.2, -0.2, 0.2) * live);
        deflection.roll = smooth(deflection.roll, clamp(rate('bank') * 0.4, -0.2, 0.2) * live);
        deflection.rudder = smooth(deflection.rudder, clamp((rate('heading') - 9.81 * Math.tan(now.bank) / Math.max(state.speed ?? 0, 15)) * 2, -0.35, 0.35) * live);
        previous = now; previousTime = time;
      }
      // Stick back tilts the disc aft (+X rotation lifts the front edge); stick right tilts it right.
      head.rotation.set(REST_TILT + deflection.pitch, 0, -deflection.roll);
      for (const r of rudders) r.rotation.y = deflection.rudder;
    },
    get gearPosition() { return 1; },
    get rotorRpm() { return rpm; },
    get bladeCone() { return cone.angle; },
    get surfaces() {
      return { ailerons: [], elevators: [], flaps: [], rudder: rudders.map(r => r.rotation.y), rotor: [head.rotation.x - REST_TILT, -head.rotation.z] };
    },
    get lights() { return rig.lights; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() { disposeObject(group); },
  };
}

/** A low tandem-seat instrument board: rotor and power on phones, additional live flight values on desktops. */
export function createGyroCockpit() {
  const root = new THREE.Group(); root.name = 'Ardea G2 — cockpit';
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
    const values = [number(state.airspeed ?? state.speed, 1.94384), number(state.position?.y, 3.28084), number(state.verticalSpeed, 196.85),
      number(state.spool, 100), Number.isFinite(state.airspeed ?? state.speed) ? String(gyroRotorRpm(state)) : '—',
      state.crashed ? 'Crashed' : state.stalled ? 'Stall' : state.grounded ? 'On ground' : state.autopilot ? 'Flight assist' : 'Manual'];
    const key = `${layout}|${values.join('|')}`; if (key === lastKey) return; lastKey = key;
    const p = panels[layout], ctx = p.ctx, [w, h] = p.pixels;
    ctx.fillStyle = colors.panel; ctx.fillRect(0, 0, w, h);
    const text = (value, x, y, size, numeric = false, color = colors.ink) => { ctx.font = `500 ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y); };
    text('Ardea G2', 22, 26, 25, false, colors.muted); text(values[5], w - 210, 26, 25, false, colors.signal);
    const columns = layout === 'wide'
      ? [['Airspeed / kt', values[0]], ['Altitude / ft', values[1]], ['VSI / fpm', values[2]], ['Rotor / rpm', values[4]], ['Engine / %', values[3]]]
      : [['Rotor / rpm', values[4]], ['Engine / %', values[3]]];
    const spacing = layout === 'wide' ? 228 : 300;
    columns.forEach(([label, value], i) => { const x = 22 + i * spacing; text(label, x, 70, 23, false, colors.muted); text(value, x, 111, 39, true); });
    if (layout === 'wide') text('Fixed gear · No flaps · Free rotor', 22, 153, 23, false, colors.muted);
    p.texture.needsUpdate = true;
  };
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return root;
}
