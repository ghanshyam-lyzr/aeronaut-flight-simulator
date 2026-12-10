import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { addCockpitExterior } from './cockpit-exterior.js';

// The Velaro Z12's gondola bridge from the helmsman's place: a wide windscreen between mullions sloping down to the
// chin glass, a rudder wheel that turns with the helm, an elevator wheel at the left hand that turns with pitch,
// two engine telegraphs that swing with power, a console of brass-ringed instruments (airspeed, altimeter, vertical
// speed, compass card, envelope pressure, ballast and gas temperature) drawn from the flight state, and a chart
// table. Camera-local; the eye is 0.4 m left of the gondola's centreline; near plane at 1 m.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85;
const deg = d => d * Math.PI / 180;

/** The console: its top edge below and ahead of the eye; the bridge looks a little down over it to the chin glass. */
export const AIRSHIP_PANEL = { y: -0.42, z: -1.7, tilt: -0.12, eyePitch: -0.1 };
/** Control travel: rudder wheel turn (rad per full helm), elevator wheel turn, telegraph swing (rad). */
export const AIRSHIP_TRAVEL = { helm: 1.4, elevator: 1.2, telegraph: 0.8, telegraphIdle: -0.4 };

/** Bridge instrument values from the flight state and the systems snapshot; nothing here changes them. */
export function airshipReadout(state = {}, extras = {}, type = aircraftType('airship')) {
  const sys = extras.systems ?? null, engineOut = !!sys?.failures?.engine, spool = clamp(num(state.spool), 0, 1), speed = num(state.airspeed ?? state.speed);
  const altitude = num(state.position?.y), fuel = sys ? clamp(num(sys.fuel, 1), 0, 1) : 1;
  const messages = [];
  if (state.crashed) messages.push(['CRASHED', 'red']);
  if (engineOut) messages.push([sys.restarting ? 'ENG RESTART' : 'ENGINE FAIL', 'red']);
  if (fuel < 0.2) messages.push(['LOW FUEL', 'amber']);
  if (altitude > 2500) messages.push(['PRESSURE HEIGHT', 'amber']);
  return {
    airspeedKt: Math.round(clamp(speed * KT, 0, type.speedScale ?? 70)), altitudeFt: Math.round(altitude * FT / 5) * 5,
    verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -1500, 1500) / 10) * 10,
    headingDeg: Math.round(((num(state.heading) * 180 / Math.PI) % 360 + 360) % 360) % 360, headingExact: ((num(state.heading) * 180 / Math.PI) % 360 + 360) % 360,
    power: Math.round(clamp(num(state.throttle), 0, 1) * 100), rpm: Math.round((engineOut ? spool * 0.2 : 0.3 + spool * 0.7) * 100),
    // Envelope pressure and the ballast and gas readings are the ship's own: pressure sags a little with height, the
    // helium warms with power and daylight, ballast drains with fuel burned.
    pressure: Math.round(clamp(2.6 - altitude / 3000 * 0.9 + spool * 0.15, 1.2, 3.2) * 100) / 100, ballast: Math.round(42 + fuel * 18), gasTemp: Math.round(14 + spool * 9),
    fuel: Math.round(fuel * 100), hover: !!state.autopilot, headingHold: !!state.headingHold, grounded: !!state.grounded, crashed: !!state.crashed, engineOut,
    minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60), messages,
  };
}

/** Where the helm, the elevator wheel and the telegraphs sit for a readout and the pilot's inputs. */
export function airshipControlPose(readout, inputs = {}) {
  const t = AIRSHIP_TRAVEL, helm = clamp(num(inputs.yaw) + num(inputs.roll) * 0.6, -1, 1);
  return { helm: -helm * t.helm, elevator: -clamp(num(inputs.pitch), -1, 1) * t.elevator, telegraph: t.telegraphIdle + readout.power / 100 * t.telegraph };
}

const colors = { console: '#2a2320', consoleLight: '#3a302a', brass: '#b08d57', face: '#f1e9d6', faceDim: '#e4dcc8', ink: '#1b1a17', muted: '#6a6258', red: '#b8362a', green: '#4e7d3a', blue: '#2f5f8a', white: '#fbfaf5', lit: '#c7f26a', dim: '#4a4038' };

/** The airship deck. */
export function createAirshipCockpit(id = 'airship') {
  const type = aircraftType(id), P = AIRSHIP_PANEL, C = -(type.cockpitOffset?.[0] ?? 0);
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  root.userData.eyePitch = P.eyePitch;
  const wood = new THREE.MeshStandardMaterial({ color: '#4a342a', roughness: 0.6, metalness: 0.05 });
  const walnut = new THREE.MeshStandardMaterial({ color: colors.console, roughness: 0.55, metalness: 0.05 });
  const brass = new THREE.MeshStandardMaterial({ color: colors.brass, roughness: 0.35, metalness: 0.8 });
  const frame = new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: 0.6, metalness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.6, metalness: 0.2 });
  const cloth = new THREE.MeshStandardMaterial({ color: '#2d3a2e', roughness: 0.95 });
  function part(geometry, material, parent, name) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh; }
  function tube(points, radius, material, parent = root, name) { const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); return part(new THREE.TubeGeometry(curve, 16, radius, 8, false), material, parent, name); }

  // The gondola's front: a sloping windscreen between five mullions, a sill, a roof edge, and the chin glass below.
  for (const i of [-2, -1, 0, 1, 2]) tube([[C + i * 0.95, -0.9, -1.95], [C + i * 0.95, 0.3, -2.2], [C + i * 0.95, 1.45, -2.35]], 0.035, frame, root, 'mullion');
  tube([[C - 2.1, -0.9, -1.95], [C, -0.9, -1.95], [C + 2.1, -0.9, -1.95]], 0.04, frame, root, 'window sill');
  tube([[C - 2.1, 1.45, -2.35], [C, 1.45, -2.35], [C + 2.1, 1.45, -2.35]], 0.05, frame, root, 'roof edge');
  const roof = part(new THREE.BoxGeometry(4.4, 0.06, 1.2), cloth, root, 'roof'); roof.position.set(C, 1.5, -1.85);
  for (const i of [-2, -1, 0, 1, 2]) tube([[C + i * 0.95, -0.9, -1.95], [C + i * 0.95, -1.5, -1.75], [C + i * 0.95, -1.9, -1.4]], 0.03, frame, root, 'chin mullion');
  const floor = part(new THREE.BoxGeometry(4.4, 0.05, 0.9), wood, root, 'deck floor'); floor.position.set(C, -1.95, -1.5);
  const glass = addCockpitGlass(root, { width: 4.2, topWidth: 4.2, height: 2.35, y: -0.9, z: -1.95, tilt: -0.17, centre: C }, [{ x: -0.5, length: 0.6, rest: 0.15 }, { x: 0.5, length: 0.6, rest: 0.15 }]);
  const exterior = addCockpitExterior(root, { kind: 'airship', C });

  // The console, walnut with a brass rail, carrying the instruments and the chart table on the right.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(C, P.y, P.z); panel.rotation.x = P.tilt; root.add(panel);
  part(new THREE.BoxGeometry(2.6, 0.9, 0.2), walnut, panel, 'console shell').position.set(0, -0.45, -0.1);
  part(new THREE.BoxGeometry(2.7, 0.03, 0.24), brass, panel, 'brass rail').position.set(0, 0.015, -0.08);
  part(new THREE.BoxGeometry(0.9, 0.02, 0.5), wood, panel, 'chart table').position.set(0.85, -0.92, 0.2);
  const telegraphs = [];
  for (const side of [-1, 1]) {
    const quadrant = part(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16, 1, false, 0, Math.PI), brass, panel, 'telegraph quadrant'); quadrant.rotation.z = Math.PI / 2; quadrant.position.set(1.0 + side * 0.16, -0.5, 0.03);
    const lever = new THREE.Group(); lever.name = 'engine telegraph'; lever.position.set(1.0 + side * 0.16, -0.5, 0.06); panel.add(lever);
    part(new THREE.BoxGeometry(0.014, 0.18, 0.014), brass, lever, 'telegraph arm').position.y = 0.09; part(new THREE.SphereGeometry(0.022, 10, 8), black, lever, 'telegraph knob').position.y = 0.19;
    telegraphs.push(lever);
  }
  // The rudder wheel stands at the helm on a column; the elevator wheel lies on its side at the left hand.
  const helm = new THREE.Group(); helm.name = 'helm'; helm.position.set(C, -1.2, -1.32); root.add(helm);
  part(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 12), frame, helm, 'helm column').position.y = -0.3;
  const wheel = new THREE.Group(); wheel.name = 'rudder wheel'; helm.add(wheel);
  part(new THREE.TorusGeometry(0.3, 0.025, 10, 40), wood, wheel, 'rudder wheel rim');
  for (let i = 0; i < 8; i++) { const spoke = part(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), wood, wheel, 'wheel spoke'); spoke.rotation.z = i * Math.PI / 8; const handle = part(new THREE.CylinderGeometry(0.014, 0.012, 0.09, 6), brass, wheel, 'wheel handle'); handle.rotation.z = i * Math.PI / 8; handle.position.set(Math.sin(i * Math.PI / 8) * -0.38, Math.cos(i * Math.PI / 8) * 0.38, 0); if (i >= 4) handle.position.multiplyScalar(-1); }
  part(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), brass, wheel, 'wheel hub').rotation.x = Math.PI / 2;
  const elevator = new THREE.Group(); elevator.name = 'elevator wheel'; elevator.position.set(C - 0.75, -1.25, -1.32); elevator.rotation.z = Math.PI / 2; root.add(elevator);
  part(new THREE.TorusGeometry(0.2, 0.02, 10, 32), wood, elevator, 'elevator wheel rim');
  for (let i = 0; i < 6; i++) { const spoke = part(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), wood, elevator, 'elevator spoke'); spoke.rotation.z = i * Math.PI / 6; }
  part(new THREE.BoxGeometry(0.06, 0.5, 0.06), frame, root, 'elevator pedestal').position.set(C - 0.75, -1.55, -1.32);

  const pilot = addPilotHands(root, [
    { parent: wheel, position: [-0.21, 0.21, 0.04], rotation: [-Math.PI / 2, 0, Math.PI / 4], elbow: [C - 0.4, -1.55, -1.06], mirror: -1, name: 'pilot left hand' },
    { parent: wheel, position: [0.21, 0.21, 0.04], rotation: [-Math.PI / 2, 0, -Math.PI / 4], elbow: [C + 0.4, -1.55, -1.06], name: 'pilot right hand' },
  ], { skin: '#d4a57c', sleeve: '#1f2a44' });
  const faces = {};
  const screens = { console: { width: 2.4, height: 0.76, x: 0, y: -0.42, pixels: [1440, 456] }, chart: { width: 0.84, height: 0.46, x: 0.85, y: -0.925, z: 0.012, pixels: [420, 230], flat: true } };
  let lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens;
  root.userData.fit = aspect => { panel.scale.x = clamp(aspect / 1.5, 0.5, 1); panel.position.y = aspect < 0.8 ? P.y + 0.1 : P.y; };
  root.userData.fit(16 / 9);
  function pose(readout, inputs) {
    const c = airshipControlPose(readout, inputs);
    wheel.rotation.z = c.helm; elevator.rotation.x = c.elevator; for (const lever of telegraphs) lever.rotation.x = c.telegraph;
    root.userData.pose = c;
  }
  const lighting = addCockpitLighting(root, { posts: [[C - 1.1, P.y + 0.04, P.z + 0.06], [C, P.y + 0.04, P.z + 0.06], [C + 1.1, P.y + 0.04, P.z + 0.06]] });
  root.userData.update = (state, inputs, extras) => { pose(airshipReadout(state, extras ?? {}, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), panel, `${name} screen`); mesh.position.set(s.x, s.y, s.z ?? 0.003); if (s.flat) mesh.rotation.x = -Math.PI / 2 + 0.02;
    faces[name] = { ctx, texture, canvas };
  }
  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) { ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y); }
  function line(ctx, x1, y1, x2, y2, color = colors.ink, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  // Brass-ringed cream dials, the ship's own style.
  function dialFace(ctx, cx, cy, r) { ctx.fillStyle = colors.brass; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); const g = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 0.9); g.addColorStop(0, colors.face); g.addColorStop(1, colors.faceDim); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.fill(); }
  function ticks(ctx, cx, cy, r, from, to, count, major, length) { for (let i = 0; i <= count; i++) { const a = from + (to - from) * i / count, long = i % major === 0, len = long ? length : length * 0.55; line(ctx, cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len), cx + Math.cos(a) * r, cy + Math.sin(a) * r, colors.ink, long ? 2.5 : 1.2); } }
  function arc(ctx, cx, cy, r, from, to, color, width = 6) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(cx, cy, r, from, to); ctx.stroke(); }
  function needle(ctx, cx, cy, a, length, width = 4, color = colors.ink) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-length * 0.2, -width); ctx.lineTo(length, -1); ctx.lineTo(length, 1); ctx.lineTo(-length * 0.2, width); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.fillStyle = colors.brass; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill(); }
  const sweep = (value, min, max, start, span) => start + span * clamp((value - min) / (max - min), 0, 1);
  function gauge(ctx, cx, cy, r, label, unit, value, min, max, bands = [], labels = 5) {
    const a = val => sweep(val, min, max, deg(135), deg(270));
    dialFace(ctx, cx, cy, r);
    for (const [from, to, color] of bands) arc(ctx, cx, cy, r * 0.8, a(from), a(to), color, 5);
    ticks(ctx, cx, cy, r * 0.86, a(min), a(max), labels * 4, 4, 12);
    for (let i = 0; i <= labels; i++) { const val = min + (max - min) * i / labels, t = a(val); text(ctx, Math.round(val * 100) / 100, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 15); }
    text(ctx, label, cx, cy - r * 0.34, 11, colors.muted, 'center', 600, false); text(ctx, unit, cx, cy + r * 0.42, 10, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(value), r * 0.76);
  }
  function compass(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-deg(v.headingExact));
    for (let d = 0; d < 360; d += 10) { const a = deg(d - 90), long = d % 30 === 0; line(ctx, Math.cos(a) * (r * 0.86 - (long ? 14 : 7)), Math.sin(a) * (r * 0.86 - (long ? 14 : 7)), Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, colors.ink, long ? 2 : 1); if (d % 90 === 0) { ctx.save(); ctx.translate(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58); ctx.rotate(deg(d)); text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d], 0, 0, 22, d === 0 ? colors.red : colors.ink, 'center', 700); ctx.restore(); } }
    ctx.restore(); line(ctx, cx, cy - r * 0.9, cx, cy - r * 0.66, colors.red, 3); text(ctx, 'COMPASS', cx, cy + r * 0.4, 10, colors.muted, 'center', 600, false);
  }
  function drawConsole(v) {
    const { ctx, canvas } = faces.console, w = canvas.width, h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colors.consoleLight); g.addColorStop(1, colors.console); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    text(ctx, `${type.name.toUpperCase()}  ·  ${type.registration}`, 20, 22, 16, colors.brass, 'left', 600);
    text(ctx, `${String(v.minutes).padStart(2, '0')}:${String(v.seconds).padStart(2, '0')}`, w - 20, 22, 16, colors.brass, 'right');
    const r = 88, cy = 150;
    gauge(ctx, 110, cy, r, 'AIRSPEED', 'KNOTS', v.airspeedKt, 0, type.speedScale ?? 70, [[0, (type.speedScale ?? 70) * 0.85, colors.green], [(type.speedScale ?? 70) * 0.85, type.speedScale ?? 70, colors.red]], 7);
    gauge(ctx, 320, cy, r, 'ALTITUDE', 'FEET', v.altitudeFt, 0, 10000, [], 5);
    gauge(ctx, 530, cy, r, 'RISE / FALL', 'FT/MIN', v.verticalFpm, -1500, 1500, [[-1500, -800, colors.red], [800, 1500, colors.red]], 6);
    compass(ctx, 740, cy, r, v);
    gauge(ctx, 950, cy, r, 'ENVELOPE', 'IN H₂O', v.pressure, 1, 3.5, [[1, 1.6, colors.red], [1.9, 2.9, colors.green], [3.1, 3.5, colors.red]], 5);
    gauge(ctx, 1160, cy, r, 'ENGINES', '% RPM', v.rpm, 0, 110, [[95, 110, colors.red]], 11);
    const by = 300;
    const bar = (x, label, value, max, color) => { text(ctx, label, x, by - 16, 11, colors.muted, 'left', 600, false); ctx.fillStyle = colors.dim; ctx.fillRect(x, by - 6, 220, 12); ctx.fillStyle = color; ctx.fillRect(x, by - 6, 220 * clamp(value / max, 0, 1), 12); text(ctx, value, x + 232, by, 15, colors.face, 'left'); };
    bar(40, 'BALLAST · % OF LIFT', v.ballast, 100, colors.blue); bar(340, 'HELIUM · °C', v.gasTemp, 40, colors.green); bar(640, 'FUEL · %', v.fuel, 100, v.fuel < 20 ? colors.red : colors.brass); bar(940, 'POWER · %', v.power, 100, colors.brass);
    const lamps = [['HOVER HOLD', v.hover, colors.lit], ['HDG HOLD', v.headingHold, colors.lit], ['MOORED', v.grounded && !v.crashed, colors.white], ...v.messages.map(([m, tone]) => [m, true, tone === 'red' ? colors.red : '#f0c93c'])];
    lamps.slice(0, 6).forEach(([label, on, color], i) => { const lx = 40 + i * 230; ctx.fillStyle = on ? color : colors.dim; ctx.beginPath(); ctx.roundRect(lx, 340, 210, 30, 4); ctx.fill(); text(ctx, label, lx + 105, 355, 13, on ? '#1b1a17' : '#8a7f72', 'center', 600, false); });
    text(ctx, 'SEMI-RIGID AIRSHIP · TWO VECTORED ENGINES · HELIUM', w / 2, 420, 12, colors.muted, 'center', 500, false);
  }
  function drawChart(v) {
    const { ctx, canvas } = faces.chart, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#e9e1cc'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b9ae95'; ctx.lineWidth = 1; for (let x = 0; x < w; x += 42) line(ctx, x, 0, x, h, '#cfc5ac', 1); for (let y = 0; y < h; y += 42) line(ctx, 0, y, w, y, '#cfc5ac', 1);
    ctx.strokeStyle = '#6f8fb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(30, 180); ctx.bezierCurveTo(120, 120, 180, 200, 260, 140); ctx.bezierCurveTo(330, 90, 370, 120, 400, 60); ctx.stroke();
    ctx.strokeStyle = '#7a6a4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(60, 60); ctx.lineTo(160, 40); ctx.lineTo(250, 90); ctx.stroke();
    text(ctx, 'ALPINE VALLEY CHART', 12, 16, 12, '#4a3f30', 'left', 700, false); text(ctx, `HDG ${String(v.headingDeg).padStart(3, '0')}  ·  ${v.airspeedKt} KT`, w - 12, 16, 13, '#4a3f30', 'right');
    ctx.save(); ctx.translate(w / 2, h * 0.62); ctx.rotate(deg(v.headingExact)); ctx.fillStyle = '#b8362a'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  const painters = { console: v => [v.airspeedKt, v.altitudeFt, v.verticalFpm, v.headingDeg, v.pressure, v.rpm, v.ballast, v.gasTemp, v.fuel, v.power, v.hover, v.headingHold, v.grounded, v.minutes, v.seconds, JSON.stringify(v.messages)], chart: v => [v.headingDeg, v.airspeedKt] };
  const draw = { console: drawConsole, chart: drawChart };
  root.userData.update = (state, inputs, extras, force = false) => {
    const v = airshipReadout(state, extras ?? {}, type);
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
