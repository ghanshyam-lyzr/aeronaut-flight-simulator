import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { addCockpitExterior } from './cockpit-exterior.js';

// The open-frame machines, the Sova U1 ultralight and the Ardea G2 autogyro, from the pilot's seat: an instrument
// pod on a mast ahead with four round gauges drawn from the flight state (airspeed, altimeter, vertical speed and the
// engine's tachometer, a rotor/engine tachometer on the gyro), the airframe's tubes around the seat, a small
// windscreen, and a stick, throttle and pedals that move with the controls. Camera-local, near plane at 1 m.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85;
const deg = d => d * Math.PI / 180;

/** The pod: its centre ahead of the eye, its face size and tilt; the resting head looks down at it over the nose. */
export const OPEN_POD = { x: 0, y: -0.5, z: -1.5, width: 0.6, height: 0.42, tilt: -0.3, eyePitch: -0.12 };
/** Control travel: stick tilt (rad), throttle slide (m), pedal slide (m). */
export const OPEN_TRAVEL = { stick: 0.3, throttle: 0.14, pedal: 0.05 };

/** Gauge values from the flight state; nothing here changes it. */
export function openReadout(state = {}, extras = {}, type = aircraftType('ultralight')) {
  const sys = extras.systems ?? null, engineOut = !!sys?.failures?.engine, spool = clamp(num(state.spool), 0, 1), speed = num(state.airspeed ?? state.speed);
  const rotor = type.id === 'gyro' ? clamp(0.15 + Math.min(1, speed / 25) * 0.85, 0, 1.1) : 0;
  const messages = [];
  if (state.crashed) messages.push(['CRASHED', 'red']);
  if (state.stalled) messages.push(['STALL', 'red']);
  if (engineOut) messages.push([sys.restarting ? 'RESTART' : 'ENG FAIL', 'red']);
  if (sys && clamp(num(sys.fuel, 1), 0, 1) < 0.2) messages.push(['LOW FUEL', 'amber']);
  return {
    airspeedKt: Math.round(clamp(speed * KT, 0, type.speedScale ?? 100)), altitudeFt: Math.round(num(state.position?.y) * FT / 5) * 5,
    verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -2000, 2000) / 10) * 10,
    headingDeg: Math.round(((num(state.heading) * 180 / Math.PI) % 360 + 360) % 360) % 360,
    rpm: Math.round((state.crashed || engineOut ? spool * 0.2 : 0.18 + spool * 0.82) * 6500 / 10) * 10, rotorPct: Math.round(rotor * 100),
    throttle: Math.round(clamp(num(state.throttle), 0, 1) * 100), fuel: sys ? Math.round(clamp(num(sys.fuel, 1), 0, 1) * 100) : 100,
    assist: !!state.autopilot, grounded: !!state.grounded, crashed: !!state.crashed, stalled: !!state.stalled, engineOut,
    minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60), messages,
    stallKt: Math.round(num(type.flight?.stallSpeed, 16) * KT), vrefKt: Math.round(num(type.landing?.speed, 26) * KT),
  };
}

/** Where the stick, throttle and pedals sit for a readout and the pilot's inputs. */
export function openControlPose(readout, inputs = {}) {
  const t = OPEN_TRAVEL;
  return {
    stickPitch: clamp(num(inputs.pitch), -1, 1) * t.stick, stickRoll: -clamp(num(inputs.roll), -1, 1) * t.stick,
    throttle: -readout.throttle / 100 * t.throttle, leftPedal: -clamp(num(inputs.yaw), -1, 1) * t.pedal, rightPedal: clamp(num(inputs.yaw), -1, 1) * t.pedal,
  };
}

const colors = { pod: '#1d2124', podLight: '#292e32', bezel: '#0c0e10', face: '#0a0b0c', faceRing: '#17191b', ink: '#f2f1ea', muted: '#9aa3a6', green: '#78c850', yellow: '#f0c93c', red: '#e04a3a', white: '#f7f6f0', lit: '#c7f26a', dim: '#2a2f32', screw: '#5b6267' };

/** The open deck for 'ultralight' (Sova U1) and 'gyro' (Ardea G2). */
export function createOpenCockpit(id = 'ultralight') {
  const type = aircraftType(id), P = OPEN_POD, gyro = id === 'gyro';
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  root.userData.eyePitch = P.eyePitch;
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.4, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: colors.pod, roughness: 0.8, metalness: 0.1 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.6, metalness: 0.2 });
  const grip = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.95 });
  const fabric = new THREE.MeshStandardMaterial({ color: type.id === 'gyro' ? '#b8362a' : '#e0b422', roughness: 0.9, side: THREE.DoubleSide });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.25, metalness: 0.9 });
  function part(geometry, material, parent, name) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh; }
  function tube(points, radius, material, parent = root, name) { const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); return part(new THREE.TubeGeometry(curve, 20, radius, 8, false), material, parent, name); }

  // The airframe's tubes: a keel under the seat running forward to the nose, a mast up to the wing (ultralight) or
  // the rotor pylon's forward brace (gyro), side struts, and a nose wheel fork ahead.
  tube([[0, -1.75, -1.05], [0, -1.6, -1.8], [0, -1.35, -2.6]], 0.03, tubeMat, root, 'keel tube');
  for (const side of [-1, 1]) {
    tube([[side * 0.5, -1.7, -1.1], [side * 0.65, -1.2, -1.8], [side * 0.5, -0.45, -1.6]], 0.024, tubeMat, root, 'side strut');
    tube([[side * 0.3, -0.45, -1.6], [side * 0.12, -0.45, -1.55]], 0.02, tubeMat, root, 'pod brace');
  }
  if (gyro) {
    tube([[0, -0.26, -1.62], [0, 0.6, -1.9], [0, 1.45, -1.75]], 0.03, tubeMat, root, 'mast');
    const pylon = part(new THREE.BoxGeometry(0.08, 0.4, 0.1), dark, root, 'rotor pylon'); pylon.position.set(0, 1.6, -1.7);
  } else {
    tube([[0, -0.26, -1.62], [0, 0.9, -1.75], [0, 1.6, -1.65]], 0.03, tubeMat, root, 'kingpost');
    const wing = part(new THREE.BoxGeometry(5.2, 0.04, 1.3), fabric, root, 'wing root'); wing.position.set(0, 1.62, -1.75);
    for (const side of [-1, 1]) tube([[side * 0.55, -1.2, -1.8], [side * 1.6, 0.5, -1.7], [side * 2.4, 1.6, -1.65]], 0.02, tubeMat, root, 'wing strut');
  }
  const fork = part(new THREE.BoxGeometry(0.06, 0.6, 0.06), tubeMat, root, 'nose wheel fork'); fork.position.set(0, -1.65, -2.55); fork.rotation.x = 0.25;
  const seatBack = part(new THREE.BoxGeometry(0.6, 0.08, 0.5), grip, root, 'seat pan'); seatBack.position.set(0, -1.75, -1.3);
  // A small windscreen ahead of the pod, raked back.
  const glass = addCockpitGlass(root, { width: 1.1, topWidth: 0.7, height: 0.8, y: -0.45, z: -1.62, tilt: -0.5 }, []);
  const exterior = addCockpitExterior(root, { kind: id === 'gyro' ? 'gyro' : 'trike' });

  // The pod: a shallow box with a canvas of four gauges, tilted up at the pilot.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(P.x, P.y, P.z); panel.rotation.x = P.tilt; root.add(panel);
  part(new THREE.BoxGeometry(P.width + 0.06, P.height + 0.06, 0.12), dark, panel, 'pod shell').position.z = -0.065;
  part(new THREE.BoxGeometry(P.width + 0.1, 0.03, 0.16), black, panel, 'pod hood').position.set(0, P.height / 2 + 0.03, -0.04);
  const bezelGeometry = new THREE.TorusGeometry(0.085, 0.008, 8, 36);
  for (const [x, y] of [[-0.15, 0.1], [0.15, 0.1], [-0.15, -0.1], [0.15, -0.1]]) part(bezelGeometry, black, panel, 'bezel').position.set(x, y, 0.006);
  for (const [i, m] of [new THREE.MeshStandardMaterial({ color: '#b8362a', roughness: 0.5 }), chrome, chrome].entries()) { const sw = part(new THREE.BoxGeometry(0.025, 0.035, 0.015), m, panel, 'switch'); sw.position.set(-0.25 + i * 0.04, -0.17, 0.008); }
  // Stick between the knees, throttle at the left hand, pedals at the nose.
  const stick = new THREE.Group(); stick.name = 'stick'; stick.position.set(0, -1.75, -1.3); root.add(stick);
  part(new THREE.CylinderGeometry(0.013, 0.016, 0.55, 8), chrome, stick, 'stick shaft').position.y = 0.27;
  part(new THREE.CylinderGeometry(0.022, 0.026, 0.14, 10), grip, stick, 'stick grip').position.y = 0.6;
  const throttle = new THREE.Group(); throttle.name = 'throttle'; throttle.position.set(-0.42, -1.35, -1.25); root.add(throttle);
  part(new THREE.BoxGeometry(0.02, 0.14, 0.02), black, throttle, 'throttle lever').position.y = 0.07;
  part(new THREE.SphereGeometry(0.025, 10, 8), grip, throttle, 'throttle knob').position.y = 0.15;
  const slot = part(new THREE.BoxGeometry(0.04, 0.26, 0.01), black, root, 'throttle slot'); slot.position.set(-0.42, -1.35, -1.33); slot.rotation.x = Math.PI / 2;
  const pedals = [];
  for (const side of [-1, 1]) { const pedal = new THREE.Group(); pedal.name = side < 0 ? 'left pedal' : 'right pedal'; pedal.position.set(side * 0.16, -1.55, -2.05); root.add(pedal); part(new THREE.BoxGeometry(0.09, 0.12, 0.02), black, pedal, 'pedal plate').rotation.x = -0.5; pedals.push(pedal); }

  const pilot = addPilotHands(root, [
    { parent: stick, position: [0, 0.62, 0.02], rotation: [-Math.PI / 2, 0, 0], elbow: [0.25, -1.45, -1.06], name: 'pilot right hand' },
    { parent: throttle, position: [0, 0.17, 0.02], rotation: [-Math.PI / 2, 0, 0], elbow: [-0.4, -1.45, -1.06], mirror: -1, name: 'pilot left hand' },
  ], { skin: '#d4a57c', sleeve: '#c94a2a' });
  const faces = {};
  const screens = { pod: { width: P.width, height: P.height, x: 0, y: 0, pixels: [600, 420] } };
  let lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens;
  root.userData.fit = aspect => { panel.scale.setScalar(clamp(aspect / 1.3, 0.75, 1)); panel.position.y = aspect < 0.8 ? P.y + 0.12 : P.y; };
  root.userData.fit(16 / 9);
  function pose(readout, inputs) {
    const c = openControlPose(readout, inputs);
    stick.rotation.x = c.stickPitch; stick.rotation.z = c.stickRoll; throttle.position.z = -1.25 + c.throttle;
    pedals[0].position.z = -2.05 + c.leftPedal; pedals[1].position.z = -2.05 + c.rightPedal;
    root.userData.pose = c;
  }
  const lighting = addCockpitLighting(root, { posts: [[-0.28, P.y + 0.24, P.z + 0.02], [0.28, P.y + 0.24, P.z + 0.02]] });
  root.userData.update = (state, inputs, extras) => { pose(openReadout(state, extras ?? {}, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), panel, `${name} screen`); mesh.position.set(s.x, s.y, 0.003);
    faces[name] = { ctx, texture, canvas };
  }
  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) { ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y); }
  function line(ctx, x1, y1, x2, y2, color = colors.white, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function dialFace(ctx, cx, cy, r) { const ring = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r); ring.addColorStop(0, colors.faceRing); ring.addColorStop(1, colors.bezel); ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = colors.face; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.fill(); }
  function ticks(ctx, cx, cy, r, from, to, count, major, length) { for (let i = 0; i <= count; i++) { const a = from + (to - from) * i / count, long = i % major === 0, len = long ? length : length * 0.55; line(ctx, cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len), cx + Math.cos(a) * r, cy + Math.sin(a) * r, colors.white, long ? 3 : 1.5); } }
  function arc(ctx, cx, cy, r, from, to, color, width = 6) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(cx, cy, r, from, to); ctx.stroke(); }
  function needle(ctx, cx, cy, a, length, width = 4, color = colors.white) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-length * 0.18, -width); ctx.lineTo(length, -1); ctx.lineTo(length, 1); ctx.lineTo(-length * 0.18, width); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.fillStyle = '#2d3135'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill(); }
  const sweep = (value, min, max, start, span) => start + span * clamp((value - min) / (max - min), 0, 1);
  function airspeed(ctx, cx, cy, r, v) {
    const max = type.speedScale ?? 100, a = val => sweep(val, 0, max, deg(120), deg(300));
    dialFace(ctx, cx, cy, r); arc(ctx, cx, cy, r * 0.8, a(v.stallKt * 1.1), a(max * 0.8), colors.green); arc(ctx, cx, cy, r * 0.8, a(max * 0.8), a(max * 0.95), colors.yellow); arc(ctx, cx, cy, r * 0.8, a(max * 0.95), a(max), colors.red, 8);
    ticks(ctx, cx, cy, r * 0.88, a(0), a(max), max / 5, 2, 12);
    for (let s = 20; s <= max; s += 20) { const t = a(s); text(ctx, s, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 17); }
    text(ctx, 'AIRSPEED', cx, cy - r * 0.34, 11, colors.muted, 'center', 500, false); text(ctx, 'KNOTS', cx, cy + r * 0.4, 10, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.airspeedKt), r * 0.78);
  }
  function altimeter(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r); ticks(ctx, cx, cy, r * 0.88, deg(-90), deg(270), 50, 5, 12);
    for (let i = 0; i < 10; i++) { const t = deg(-90 + i * 36); text(ctx, i, cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 18); }
    text(ctx, 'ALTITUDE', cx, cy - r * 0.34, 11, colors.muted, 'center', 500, false); text(ctx, 'FEET', cx, cy + r * 0.3, 10, colors.muted, 'center', 500, false);
    const ft = Math.max(0, v.altitudeFt); needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 1000) % 1), r * 0.55, 5); needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 100) % 1), r * 0.8, 3);
  }
  function verticalSpeed(ctx, cx, cy, r, v) {
    const a = fpm => Math.PI + deg(85) * clamp(fpm / 1000, -2, 2);
    dialFace(ctx, cx, cy, r); ticks(ctx, cx, cy, r * 0.88, a(-2000), a(2000), 40, 5, 12);
    for (const f of [-20, -10, 0, 10, 20]) { const t = a(f * 100); text(ctx, Math.abs(f), cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 17); }
    text(ctx, 'VERT SPEED', cx, cy - r * 0.36, 10, colors.muted, 'center', 500, false); text(ctx, '100 FT/MIN', cx, cy + r * 0.36, 10, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.verticalFpm), r * 0.78);
  }
  function tachometer(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    if (gyro) {
      const a = pct => sweep(pct, 0, 120, deg(135), deg(270));
      arc(ctx, cx, cy, r * 0.82, a(80), a(110), colors.green, 7); arc(ctx, cx, cy, r * 0.82, a(0), a(60), colors.red, 4);
      ticks(ctx, cx, cy, r * 0.9, a(0), a(120), 24, 2, 11);
      for (let p = 0; p <= 120; p += 40) { const t = a(p); text(ctx, p, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 15); }
      text(ctx, 'ROTOR / ENG', cx, cy - r * 0.34, 10, colors.muted, 'center', 500, false); text(ctx, '% RPM', cx, cy + r * 0.4, 10, colors.muted, 'center', 500, false);
      needle(ctx, cx, cy, a(v.rpm / 65), r * 0.6, 5, colors.yellow); needle(ctx, cx, cy, a(v.rotorPct), r * 0.78);
    } else {
      const a = rpm => sweep(rpm, 0, 7000, deg(135), deg(270));
      arc(ctx, cx, cy, r * 0.82, a(4800), a(6300), colors.green, 7); arc(ctx, cx, cy, r * 0.82, a(6300), a(7000), colors.red, 8);
      ticks(ctx, cx, cy, r * 0.9, a(0), a(7000), 14, 2, 11);
      for (let k = 0; k <= 7; k += 1) { const t = a(k * 1000); text(ctx, k, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 16); }
      text(ctx, 'RPM', cx, cy - r * 0.34, 11, colors.muted, 'center', 500, false); text(ctx, '×1000', cx, cy + r * 0.4, 10, colors.muted, 'center', 500, false);
      needle(ctx, cx, cy, a(v.rpm), r * 0.78);
    }
  }
  function drawPod(v) {
    const { ctx, canvas } = faces.pod, w = canvas.width, h = canvas.height, r = 86;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colors.podLight); g.addColorStop(1, colors.pod); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    text(ctx, `${type.name.toUpperCase()}  /  ${type.registration}`, 14, 16, 13, colors.muted, 'left'); text(ctx, `HDG ${String(v.headingDeg).padStart(3, '0')}°`, w - 14, 16, 15, colors.white, 'right');
    const cells = [[airspeed, 150, 110], [altimeter, 450, 110], [verticalSpeed, 150, 310], [tachometer, 450, 310]];
    for (const [draw, cx, cy] of cells) { for (const [sx, sy] of [[cx - 95, cy - 95], [cx + 95, cy - 95], [cx - 95, cy + 95], [cx + 95, cy + 95]]) { ctx.fillStyle = colors.screw; ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill(); } draw(ctx, cx, cy, r, v); }
    const lamps = [['ASSIST', v.assist, colors.lit], ['GROUND', v.grounded && !v.crashed, colors.white], ...v.messages.map(([m, tone]) => [m, true, tone === 'red' ? colors.red : colors.yellow])];
    lamps.slice(0, 4).forEach(([label, on, color], i) => { const lx = 250 + (i % 2) * 52, ly = 180 + Math.floor(i / 2) * 30; ctx.fillStyle = on ? color : colors.dim; ctx.beginPath(); ctx.roundRect(lx, ly, 48, 22, 3); ctx.fill(); text(ctx, label, lx + 24, ly + 11, 9, on ? '#0b0d0f' : '#5c6468', 'center', 600, false); });
    text(ctx, `FUEL ${v.fuel}%`, 300, 262, 13, v.fuel < 20 ? colors.yellow : colors.white); text(ctx, `${String(v.minutes).padStart(2, '0')}:${String(v.seconds).padStart(2, '0')}`, 300, 282, 13, colors.muted);
  }
  const painters = { pod: v => [v.airspeedKt, v.altitudeFt, v.verticalFpm, v.headingDeg, v.rpm, v.rotorPct, v.fuel, v.assist, v.grounded, v.minutes, v.seconds, JSON.stringify(v.messages)] };
  const draw = { pod: drawPod };
  root.userData.update = (state, inputs, extras, force = false) => {
    const v = openReadout(state, extras ?? {}, type);
    pose(v, inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs);
    if (!root.visible && !force) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const moving = state.flightTime !== lastFlightTime; lastFlightTime = state.flightTime;
    if (moving && now - lastDraw < 66 && !force) return;
    let painted = false;
    for (const name of Object.keys(faces)) { const key = JSON.stringify(painters[name](v)); if (key === keys[name] && !force) continue; keys[name] = key; draw[name](v); faces[name].texture.needsUpdate = true; painted = true; }
    if (painted) lastDraw = now;
  };
  return root;
}
