import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { addCockpitExterior } from './cockpit-exterior.js';
import { addCabinInterior } from './cabin-interior.js';

// The Laret H4's bubble cabin from the pilot's seat: a narrow centre console of round instruments (airspeed, attitude,
// altimeter, dual tachometer, torque, vertical speed) and an engine strip drawn to a canvas from the flight state,
// chin windows open below it, a cyclic between the knees that tilts with the stick, a collective lever that rises
// with power, pedals that slide with yaw, and a roof console of switches overhead. Camera-local; near plane 1 m.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85;
const deg = d => d * Math.PI / 180;

/** Console geometry: the top edge sits this far below and ahead of the eye; the resting head looks down at it over the chin windows. */
export const LARET_PANEL = { x: 0, y: -0.36, z: -1.7, tilt: -0.14, eyePitch: -0.14 };
/** Control travel: cyclic tilt (rad), collective swing (rad) from its rest angle, pedal slide (m). */
export const LARET_TRAVEL = { cyclic: 0.28, collectiveRest: 0.08, collective: 0.5, pedal: 0.05 };

/** Gauge values from the rotorcraft flight state and the systems snapshot; nothing here changes them. */
export function laretReadout(state = {}, extras = {}, type = aircraftType('helicopter')) {
  const sys = extras.systems ?? null, engineOut = !!sys?.failures?.engine;
  const rotor = clamp(num(state.rotorSpeed, 1), 0, 1.2), spool = clamp(num(state.spool), 0, 1), collective = clamp(num(state.throttle), 0, 1);
  const fuel = sys ? clamp(num(sys.fuel, 1), 0, 1) : 1;
  const messages = [];
  if (state.crashed) messages.push(['CRASHED', 'red']);
  if (engineOut) messages.push([sys.restarting ? `ENG RESTART ${Math.round(clamp(num(sys.restartProgress), 0, 1) * 100)}%` : 'ENG FAIL', 'red']);
  if (rotor < 0.9 && !state.grounded && !state.crashed) messages.push(['LOW ROTOR RPM', 'red']);
  if (fuel <= 0) messages.push(['FUEL EMPTY', 'red']); else if (fuel < 0.2) messages.push(['LOW FUEL', 'amber']);
  if (!engineOut && spool > 0.97 && !state.grounded) messages.push(['TORQUE LIMIT', 'amber']);
  return {
    airspeedKt: Math.round(clamp(num(state.airspeed ?? state.speed) * KT, 0, type.speedScale ?? 100)),
    altitudeFt: Math.round(num(state.position?.y) * FT / 5) * 5,
    verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -2000, 2000) / 10) * 10,
    headingDeg: Math.round(((num(state.heading) * 180 / Math.PI) % 360 + 360) % 360) % 360,
    bank: Math.round(num(state.bank) * 100) / 100, pitch: Math.round(num(state.pitch) * 100) / 100,
    rotorPct: Math.round(rotor * 100), enginePct: Math.round((engineOut ? spool * 0.3 : 0.6 + spool * 0.42) * 100),
    torquePct: Math.round((engineOut ? 0 : spool * 1.08) * 100), collectivePct: Math.round(collective * 100),
    hoverPct: Math.round(num(type.flight?.hoverCollective, 0.58) * 100),
    tempC: engineOut ? 120 : Math.round(420 + spool * 300), fuel: Math.round(fuel * 100),
    hoverHold: !!state.autopilot, headingHold: !!state.headingHold, grounded: !!state.grounded, crashed: !!state.crashed, engineOut,
    minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60),
    messages,
  };
}

/** Where the cyclic, collective and pedals sit for a readout and the pilot's inputs. */
export function laretControlPose(readout, inputs = {}) {
  const t = LARET_TRAVEL;
  return {
    cyclicPitch: clamp(num(inputs.pitch), -1, 1) * t.cyclic, cyclicRoll: -clamp(num(inputs.roll), -1, 1) * t.cyclic,
    collective: t.collectiveRest + readout.collectivePct / 100 * t.collective,
    leftPedal: -clamp(num(inputs.yaw), -1, 1) * t.pedal, rightPedal: clamp(num(inputs.yaw), -1, 1) * t.pedal,
  };
}

const colors = {
  panel: '#1b1f22', panelLight: '#262b2f', bezel: '#0c0e10', face: '#0a0b0c', faceRing: '#17191b', ink: '#f2f1ea', muted: '#9aa3a6',
  orange: '#ff8a3d', green: '#78c850', yellow: '#f0c93c', red: '#e04a3a', white: '#f7f6f0', sky: '#4a7fb5', earth: '#8a5a2f', lit: '#c7f26a', dim: '#2a2f32', screw: '#5b6267',
};

/** The Laret H4 deck. `update(state, inputs, { systems })` paints the console and moves the controls. */
export function createLaretCockpit(id = 'helicopter') {
  const type = aircraftType(id), P = LARET_PANEL, C = -(type.cockpitOffset?.[0] ?? 0);
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  root.userData.eyePitch = P.eyePitch;
  const charcoal = new THREE.MeshStandardMaterial({ color: colors.panel, roughness: 0.82, metalness: 0.08 });
  const frame = new THREE.MeshStandardMaterial({ color: '#1e2327', roughness: 0.6, metalness: 0.2 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.6, metalness: 0.2 });
  const grip = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: '#4c555a', roughness: 0.35, metalness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.25, metalness: 0.9 });
  const redKnob = new THREE.MeshStandardMaterial({ color: '#b8362a', roughness: 0.5 });
  const seat = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.95 });
  function part(geometry, material, parent, name) {
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh;
  }
  function tube(points, radius, material, parent = root, name) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return part(new THREE.TubeGeometry(curve, 28, radius, 8, false), material, parent, name);
  }

  // Bubble cabin: two canopy bows sweeping from the chin to the roof, a centre bow splitting the chin windows,
  // door frames at the sides, a roof beam, and the floor edge below the chin glass.
  for (const side of [-1, 1]) {
    tube([[C + side * 1.05, -1.75, -1.7], [C + side * 1.25, -0.9, -2.05], [C + side * 1.3, 0.1, -2.25], [C + side * 1.05, 1.15, -2.25], [C + side * 0.5, 1.7, -2.0], [C + side * 0.2, 1.8, -1.6]], 0.036, frame, root, 'canopy bow');
    tube([[C + side * 1.38, -1.6, -1.15], [C + side * 1.42, -0.2, -1.3], [C + side * 1.3, 1.1, -1.5], [C + side * 0.9, 1.65, -1.55]], 0.04, frame, root, 'door frame');
    const sill = part(new THREE.BoxGeometry(0.08, 0.05, 0.3), frame, root, 'door sill'); sill.position.set(C + side * 1.4, -1.65, -1.22);
  }
  tube([[C, -1.85, -1.55], [C, -1.3, -1.9], [C, -0.85, -2.0]], 0.03, frame, root, 'chin bow');
  tube([[C - 0.9, 1.65, -1.55], [C - 0.4, 1.78, -1.6], [C, 1.82, -1.62], [C + 0.4, 1.78, -1.6], [C + 0.9, 1.65, -1.55]], 0.045, frame, root, 'roof beam');
  const floor = part(new THREE.BoxGeometry(2.6, 0.04, 0.72), charcoal, root, 'cabin floor'); floor.position.set(C, -1.85, -1.4); // the chin glass is forward of it
  const glass = addCockpitGlass(root, { width: 2.5, topWidth: 1.0, height: 3.1, y: -1.8, z: -1.62, tilt: -0.12, centre: C }, [{ x: 0.34, y: -0.95, z: -1.92, length: 0.72, rest: 0.35 }]);
  const exterior = addCockpitExterior(root, { kind: 'rotorcraft', C });
  addCabinInterior(root, exterior.group, { style: 'rotorcraft', C });
  for (const side of [-1, 1]) { const cushion = part(new THREE.BoxGeometry(0.5, 0.08, 0.3), seat, root, 'seat cushion'); cushion.position.set(C + side * 0.55, -1.62, -1.2); }

  // Roof console: a small switch panel hanging from the roof beam, read by looking up.
  const roofConsole = new THREE.Group(); roofConsole.name = 'roof console'; roofConsole.position.set(C, 1.5, -1.45); roofConsole.rotation.x = -0.9; root.add(roofConsole);
  part(new THREE.BoxGeometry(0.8, 0.05, 0.36), charcoal, roofConsole, 'roof console shell');

  // Centre console: a narrow pedestal so the chin windows stay open either side of it.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(P.x + C, P.y, P.z); panel.rotation.x = P.tilt; root.add(panel);
  const shell = part(new THREE.BoxGeometry(1.0, 0.82, 0.18), charcoal, panel, 'console shell'); shell.position.set(0, -0.41, -0.09);
  const hood = part(new THREE.BoxGeometry(1.08, 0.05, 0.3), black, panel, 'glareshield'); hood.position.set(0, 0.02, -0.08);
  part(new THREE.BoxGeometry(0.3, 0.6, 0.3), charcoal, panel, 'console base').position.set(0, -1.1, 0.0);
  const bezelGeometry = new THREE.TorusGeometry(0.118, 0.01, 8, 40);
  const dials = [[-0.3, -0.19], [0, -0.19], [0.3, -0.19], [-0.3, -0.47], [0, -0.47], [0.3, -0.47]];
  for (const [x, y] of dials) part(bezelGeometry, black, panel, 'bezel').position.set(x, y, 0.008);
  for (const [i, m] of [redKnob, trim, trim, trim].entries()) { const sw = part(new THREE.BoxGeometry(0.03, 0.045, 0.02), m, panel, 'rocker switch'); sw.position.set(-0.42 + i * 0.065, -0.74, 0.01); sw.rotation.x = -0.3; }
  const hoverLamp = part(new THREE.BoxGeometry(0.11, 0.04, 0.015), new THREE.MeshStandardMaterial({ color: '#2b3236', emissive: new THREE.Color(colors.lit), emissiveIntensity: 0 }), panel, 'hover hold lamp');
  hoverLamp.position.set(0.3, -0.74, 0.01);

  // Cyclic between the pilot's knees: a stick from the floor with a grip, tilting with pitch and roll inputs.
  const cyclic = new THREE.Group(); cyclic.name = 'cyclic'; cyclic.position.set(C, -1.9, -1.32); root.add(cyclic);
  part(new THREE.CylinderGeometry(0.014, 0.018, 0.62, 10), chrome, cyclic, 'cyclic stick').position.y = 0.31;
  part(new THREE.CylinderGeometry(0.022, 0.026, 0.14, 12), grip, cyclic, 'cyclic grip').position.y = 0.68;
  part(new THREE.BoxGeometry(0.016, 0.01, 0.012), redKnob, cyclic, 'cyclic trigger').position.set(0, 0.73, 0.024);
  part(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 12), black, cyclic, 'cyclic boot').position.y = 0.02;
  // Collective at the pilot's left: a lever pivoted behind the seat whose grip rises with power, with a twist throttle.
  const collective = new THREE.Group(); collective.name = 'collective'; collective.position.set(C - 0.62, -1.3, -1.02); root.add(collective);
  const collectiveArm = part(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 10), black, collective, 'collective arm'); collectiveArm.rotation.x = Math.PI / 2; collectiveArm.position.z = -0.28;
  const twist = part(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12), grip, collective, 'twist throttle'); twist.rotation.x = Math.PI / 2; twist.position.z = -0.5;
  part(new THREE.BoxGeometry(0.03, 0.03, 0.04), chrome, collective, 'collective switch').position.set(0, 0.03, -0.46);
  // Anti-torque pedals under the console.
  const pedals = [];
  for (const side of [-1, 1]) {
    const pedal = new THREE.Group(); pedal.name = side < 0 ? 'left pedal' : 'right pedal'; pedal.position.set(C + side * 0.2, -1.8, -1.55); root.add(pedal);
    part(new THREE.BoxGeometry(0.1, 0.16, 0.02), black, pedal, 'pedal plate').rotation.x = -0.5; pedals.push(pedal);
  }

  const pilot = addPilotHands(root, [
    { parent: cyclic, position: [0, 0.7, 0.02], rotation: [-Math.PI / 2, 0, 0], elbow: [C + 0.3, -1.4, -1.06], name: 'pilot right hand' },
    { parent: collective, position: [0, 0.03, -0.5], rotation: [0, -Math.PI / 2, 0], elbow: [C - 0.55, -1.45, -1.06], mirror: -1, name: 'pilot left hand' },
  ], { skin: '#d4a57c', sleeve: '#2f3e4a' });
  const faces = {};
  const screens = {
    console: { width: 0.9, height: 0.7, x: 0, y: -0.39, pixels: [720, 560] },
    roof: { width: 0.72, height: 0.28, x: 0, y: -0.03, pixels: [720, 280], parent: roofConsole, rotateX: Math.PI / 2 },
  };
  let lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens;
  root.userData.fit = aspect => { panel.scale.x = clamp(aspect / 1.1, 0.55, 1); panel.position.y = aspect < 0.8 ? P.y + 0.14 : P.y; };
  root.userData.fit(16 / 9);
  function pose(readout, inputs) {
    const c = laretControlPose(readout, inputs);
    cyclic.rotation.x = c.cyclicPitch; cyclic.rotation.z = c.cyclicRoll;
    collective.rotation.x = c.collective;
    pedals[0].position.z = -1.55 + c.leftPedal; pedals[1].position.z = -1.55 + c.rightPedal;
    hoverLamp.material.emissiveIntensity = readout.hoverHold ? 1 : 0;
    root.userData.pose = c;
  }
  const lighting = addCockpitLighting(root, { posts: [[C - 0.38, P.y + 0.03, P.z + 0.08], [C + 0.38, P.y + 0.03, P.z + 0.08]] });
  root.userData.update = (state, inputs, extras) => { pose(laretReadout(state, extras ?? {}, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), s.parent ?? panel, `${name} screen`);
    mesh.position.set(s.x, s.y, s.z ?? 0.004); if (s.rotateX) mesh.rotation.x = s.rotateX;
    faces[name] = { ctx, texture, canvas };
  }

  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) {
    ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
  }
  function line(ctx, x1, y1, x2, y2, color = colors.white, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function dialFace(ctx, cx, cy, r) {
    const ring = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r); ring.addColorStop(0, colors.faceRing); ring.addColorStop(1, colors.bezel);
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colors.face; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  function ticks(ctx, cx, cy, r, from, to, count, major, length, color = colors.white) {
    for (let i = 0; i <= count; i++) {
      const a = from + (to - from) * i / count, long = i % major === 0, len = long ? length : length * 0.55;
      line(ctx, cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len), cx + Math.cos(a) * r, cy + Math.sin(a) * r, color, long ? 3 : 1.5);
    }
  }
  function arc(ctx, cx, cy, r, from, to, color, width = 7) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(cx, cy, r, from, to); ctx.stroke(); }
  function needle(ctx, cx, cy, a, length, width = 4, color = colors.white, tail = 0.18) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(-length * tail, -width); ctx.lineTo(length, -1); ctx.lineTo(length, 1); ctx.lineTo(-length * tail, width); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function hub(ctx, cx, cy, r = 7) { ctx.fillStyle = '#2d3135'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
  function screws(ctx, x, y, w, h) {
    for (const [sx, sy] of [[x + 12, y + 12], [x + w - 12, y + 12], [x + 12, y + h - 12], [x + w - 12, y + h - 12]]) { ctx.fillStyle = colors.screw; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill(); }
  }
  const sweep = (value, min, max, start, span) => start + span * clamp((value - min) / (max - min), 0, 1);

  function airspeed(ctx, cx, cy, r, v) {
    const max = type.speedScale ?? 100, a = val => sweep(val, 0, max, deg(120), deg(300));
    dialFace(ctx, cx, cy, r);
    arc(ctx, cx, cy, r * 0.82, a(0), a(max * 0.85), colors.green); arc(ctx, cx, cy, r * 0.82, a(max * 0.85), a(max * 0.96), colors.yellow); arc(ctx, cx, cy, r * 0.82, a(max * 0.96), a(max), colors.red, 9);
    ticks(ctx, cx, cy, r * 0.88, a(0), a(max), max / 5, 2, 14);
    for (let s = 20; s <= max; s += 20) { const t = a(s); text(ctx, s, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 18); }
    text(ctx, 'AIRSPEED', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false); text(ctx, 'KNOTS', cx, cy + r * 0.4, 11, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.airspeedKt), r * 0.8); hub(ctx, cx, cy);
  }
  function attitude(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    const R = r * 0.9, ppd = R / 32;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip(); ctx.translate(cx, cy); ctx.rotate(-v.bank); ctx.translate(0, v.pitch * 180 / Math.PI * ppd);
    ctx.fillStyle = colors.sky; ctx.fillRect(-3 * R, -4 * R, 6 * R, 4 * R); ctx.fillStyle = colors.earth; ctx.fillRect(-3 * R, 0, 6 * R, 4 * R);
    line(ctx, -3 * R, 0, 3 * R, 0);
    for (const d of [-20, -10, 10, 20]) { const y = -d * ppd; line(ctx, -R * 0.3, y, R * 0.3, y); text(ctx, Math.abs(d), -R * 0.3 - 12, y, 12); text(ctx, Math.abs(d), R * 0.3 + 12, y, 12); }
    ctx.restore();
    ctx.save(); ctx.translate(cx, cy);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = deg(d - 90), len = d === 0 ? 14 : Math.abs(d) % 30 === 0 ? 11 : 7; line(ctx, Math.cos(a) * (R - len), Math.sin(a) * (R - len), Math.cos(a) * R, Math.sin(a) * R, colors.white, d === 0 ? 3 : 2); }
    ctx.rotate(-v.bank); ctx.fillStyle = colors.white; ctx.beginPath(); ctx.moveTo(0, -R + 16); ctx.lineTo(-7, -R + 30); ctx.lineTo(7, -R + 30); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.strokeStyle = colors.orange; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx - R * 0.6, cy); ctx.lineTo(cx - R * 0.22, cy); ctx.lineTo(cx - R * 0.1, cy + 10); ctx.lineTo(cx, cy); ctx.lineTo(cx + R * 0.1, cy + 10); ctx.lineTo(cx + R * 0.22, cy); ctx.lineTo(cx + R * 0.6, cy); ctx.stroke();
  }
  function altimeter(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r); ticks(ctx, cx, cy, r * 0.88, deg(-90), deg(270), 50, 5, 14);
    for (let i = 0; i < 10; i++) { const t = deg(-90 + i * 36); text(ctx, i, cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 20); }
    text(ctx, 'ALTITUDE', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false); text(ctx, 'FEET', cx, cy + r * 0.3, 11, colors.muted, 'center', 500, false);
    const ft = Math.max(0, v.altitudeFt);
    needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 10000) % 1), r * 0.5, 7); needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 1000) % 1), r * 0.62, 5); needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 100) % 1), r * 0.84, 3); hub(ctx, cx, cy);
  }
  function dualTach(ctx, cx, cy, r, v) {
    const a = pct => sweep(pct, 0, 120, deg(135), deg(270));
    dialFace(ctx, cx, cy, r);
    arc(ctx, cx, cy, r * 0.84, a(95), a(105), colors.green, 8); arc(ctx, cx, cy, r * 0.84, a(0), a(90), colors.red, 4); arc(ctx, cx, cy, r * 0.84, a(108), a(120), colors.red, 8);
    ticks(ctx, cx, cy, r * 0.9, a(0), a(120), 24, 2, 12);
    for (let p = 0; p <= 120; p += 20) { const t = a(p); text(ctx, p, cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 16); }
    text(ctx, 'ROTOR / ENG', cx, cy - r * 0.34, 11, colors.muted, 'center', 500, false); text(ctx, '% RPM', cx, cy + r * 0.4, 11, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.enginePct), r * 0.62, 5, colors.yellow); needle(ctx, cx, cy, a(v.rotorPct), r * 0.8, 4, colors.white); hub(ctx, cx, cy);
    text(ctx, 'NR', cx - 22, cy + r * 0.22, 11, colors.white); text(ctx, 'ENG', cx + 22, cy + r * 0.22, 11, colors.yellow);
  }
  function torque(ctx, cx, cy, r, v) {
    const a = pct => sweep(pct, 0, 120, deg(135), deg(270));
    dialFace(ctx, cx, cy, r);
    arc(ctx, cx, cy, r * 0.82, a(0), a(100), colors.green); arc(ctx, cx, cy, r * 0.82, a(100), a(110), colors.yellow); arc(ctx, cx, cy, r * 0.82, a(110), a(120), colors.red, 9);
    ticks(ctx, cx, cy, r * 0.88, a(0), a(120), 12, 2, 14);
    for (let p = 0; p <= 120; p += 20) { const t = a(p); text(ctx, p, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 16); }
    text(ctx, 'TORQUE', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false); text(ctx, '%', cx, cy + r * 0.4, 11, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.torquePct), r * 0.8); hub(ctx, cx, cy);
  }
  function verticalSpeed(ctx, cx, cy, r, v) {
    const a = fpm => Math.PI + deg(85) * clamp(fpm / 1000, -2, 2);
    dialFace(ctx, cx, cy, r); ticks(ctx, cx, cy, r * 0.88, a(-2000), a(2000), 40, 5, 14);
    for (const f of [-20, -15, -10, -5, 0, 5, 10, 15, 20]) { const t = a(f * 100); text(ctx, Math.abs(f), cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 18); }
    text(ctx, 'VERTICAL SPEED', cx, cy - r * 0.36, 10, colors.muted, 'center', 500, false); text(ctx, '100 FT/MIN', cx, cy + r * 0.36, 10, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.verticalFpm), r * 0.8); hub(ctx, cx, cy);
  }
  function drawConsole(v) {
    const { ctx, canvas } = faces.console, w = canvas.width, h = canvas.height, t = 224, r = 100;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colors.panelLight); g.addColorStop(1, colors.panel); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    text(ctx, `${type.name.toUpperCase()}  /  ${type.registration}`, 16, 16, 13, colors.muted, 'left');
    text(ctx, `HDG ${String(v.headingDeg).padStart(3, '0')}°`, w - 16, 16, 15, colors.white, 'right');
    [airspeed, attitude, altimeter, dualTach, torque, verticalSpeed].forEach((draw, i) => { const cx = 24 + (i % 3) * t + t / 2, cy = 30 + Math.floor(i / 3) * t + t / 2; screws(ctx, cx - t / 2, cy - t / 2, t, t); draw(ctx, cx, cy, r, v); });
    // Engine strip: collective with the hover mark, turbine temperature, fuel; then the annunciators.
    const sy = 492;
    const bar = (x, label, value, max, color, mark = null) => {
      text(ctx, label, x, sy - 10, 11, colors.muted, 'left', 500, false); ctx.fillStyle = colors.dim; ctx.fillRect(x, sy, 150, 10); ctx.fillStyle = color; ctx.fillRect(x, sy, 150 * clamp(value / max, 0, 1), 10);
      if (mark !== null) { ctx.fillStyle = colors.white; ctx.fillRect(x + 150 * mark / max - 1, sy - 4, 2, 18); }
      text(ctx, value, x + 150 + 8, sy + 5, 14, colors.white, 'left');
    };
    bar(24, `COLLECTIVE %  ·  HOVER ${v.hoverPct}`, v.collectivePct, 100, colors.lit, v.hoverPct);
    bar(244, 'TURBINE °C', v.tempC, 800, v.tempC > 700 ? colors.red : colors.green);
    bar(464, 'FUEL %', v.fuel, 100, v.fuel < 20 ? colors.yellow : colors.green);
    const lamps = [['HOVER HOLD', v.hoverHold, colors.lit], ['HDG HOLD', v.headingHold, colors.lit], ['ON GROUND', v.grounded && !v.crashed, colors.white], ...v.messages.map(([m, tone]) => [m, true, tone === 'red' ? colors.red : colors.yellow])];
    lamps.slice(0, 5).forEach(([label, on, color], i) => { const lx = 24 + i * 136; ctx.fillStyle = on ? color : colors.dim; ctx.beginPath(); ctx.roundRect(lx, 520, 126, 26, 3); ctx.fill(); text(ctx, label, lx + 63, 533, 12, on ? '#0b0d0f' : '#5c6468', 'center', 600, false); });
  }
  function drawRoof(v) {
    const { ctx, canvas } = faces.roof, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#23282c'; ctx.fillRect(0, 0, w, h);
    const switches = ['BATT', 'GEN', 'FUEL PUMP', 'HYD', 'AVIONICS', 'PITOT HT', 'NAV LT', 'STROBE', 'LANDING LT'];
    switches.forEach((label, i) => { const sx = 24 + i * 76; ctx.fillStyle = '#0f1214'; ctx.fillRect(sx, 40, 24, 48); const on = !(label === 'LANDING LT' && !v.grounded); ctx.fillStyle = on ? '#d9d6cc' : '#6b7378'; ctx.fillRect(sx + 3, on ? 43 : 64, 18, 21); text(ctx, label, sx + 12, 108, 11, colors.muted, 'center', 500, false); });
    text(ctx, 'START', 60, 190, 12, colors.muted, 'center', 500, false); ctx.fillStyle = v.engineOut ? colors.red : '#2f3a2f'; ctx.beginPath(); ctx.arc(60, 160, 14, 0, Math.PI * 2); ctx.fill();
    const lamps = [['ENG OUT', v.engineOut, colors.red], ['LOW NR', v.messages.some(([m]) => m === 'LOW ROTOR RPM'), colors.red], ['LOW FUEL', v.fuel < 20, colors.yellow], ['HOVER', v.hoverHold, colors.lit]];
    lamps.forEach(([label, on, color], i) => { const lx = 140 + i * 130; ctx.fillStyle = on ? color : '#15191b'; ctx.fillRect(lx, 146, 110, 30); text(ctx, label, lx + 55, 161, 12, on ? '#0b0d0f' : '#596267', 'center', 600, false); });
    text(ctx, `FLIGHT ${String(v.minutes).padStart(2, '0')}:${String(v.seconds).padStart(2, '0')}`, w - 24, 240, 16, colors.white, 'right');
  }
  const painters = {
    console: v => [v.airspeedKt, v.altitudeFt, v.verticalFpm, v.headingDeg, v.bank, v.pitch, v.rotorPct, v.enginePct, v.torquePct, v.collectivePct, v.tempC, v.fuel, v.hoverHold, v.headingHold, v.grounded, JSON.stringify(v.messages)],
    roof: v => [v.engineOut, v.fuel < 20, v.hoverHold, v.grounded, v.minutes, v.seconds, JSON.stringify(v.messages)],
  };
  const draw = { console: drawConsole, roof: drawRoof };
  root.userData.update = (state, inputs, extras, force = false) => {
    const v = laretReadout(state, extras ?? {}, type);
    pose(v, inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs);
    if (!root.visible && !force) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const moving = state.flightTime !== lastFlightTime; lastFlightTime = state.flightTime;
    if (moving && now - lastDraw < 66 && !force) return;
    let painted = false;
    for (const name of Object.keys(faces)) {
      const key = JSON.stringify(painters[name](v));
      if (key === keys[name] && !force) continue;
      keys[name] = key; draw[name](v); faces[name].texture.needsUpdate = true; painted = true;
    }
    if (painted) lastDraw = now;
  };
  return root;
}
