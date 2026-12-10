import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { approachGeometry, LOC_FULL_SCALE, GS_FULL_SCALE } from './autopilot.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { MovingMap } from './moving-map.js';
import { addCockpitExterior } from './cockpit-exterior.js';
import { addCabinInterior } from './cabin-interior.js';

// The Vela J8 glass flight deck, seen from between the two seats: a primary flight display and navigation
// display per pilot's side, an engine display, a mode control panel on the glareshield, a standby horizon, an
// overhead panel, two linked yokes, thrust levers, flap, speedbrake and gear levers and trim wheels that move with
// the controls. Displays are canvas textures painted from the flight state, the autopilot's snapshot and the
// systems' snapshot (`update(state, inputs, { autopilot, systems })`). Camera-local with the near plane at 1 m.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85, NM = 1852;
const deg = d => d * Math.PI / 180;
const wrapDeg = d => ((d % 360) + 360) % 360;

/** Panel geometry: the glareshield's front edge sits this far below and ahead of the eye point; the resting head looks a little down. */
export const GLASS_PANEL = { x: 0, y: -0.3, z: -1.85, tilt: -0.1, eyePitch: -0.12 };
/** Display placement on the panel (panel-local metres): pilot PFD, ND, engine display, copilot PFD. */
export const GLASS_DISPLAYS = { width: 0.7, height: 0.54, y: -0.42, x: [-1.11, -0.37, 0.37, 1.11] };
/**
 * Per-type layout, in metres from the aircraft's centreline. The Vela's eye point is on the centreline between two
 * seats; the 737's is in the captain's seat, 0.65 m left of it, so its deck sits to the right of the camera with the
 * captain's PFD a little left of straight ahead, the ND dead ahead and the centre post, pedestal and upper display on
 * the centreline. `mirror` lists screens that reuse another's texture (the copilot's PFD, the 737's second ND).
 */
export const GLASS_LAYOUTS = {
  jet: { centre: 0, displays: GLASS_DISPLAYS, mirror: [[3, 'pfd']], centrePost: false, halfWidth: 1.6, yokeX: [-0.74, 0.74], gearX: 0.76, mcpWidth: 2.64, overhead: { width: 1.5, depth: 0.62, rows: 2 }, post: 1.62 },
  airliner: { centre: 0.65, displays: { width: 0.56, height: 0.5, y: -0.4, x: [-1.2, -0.6, 0, 0.6, 1.2] }, mirror: [[3, 'nd'], [4, 'pfd']], centrePost: true, halfWidth: 1.85, yokeX: [-0.65, 0.65], gearX: 0.42, mcpWidth: 3.2, overhead: { width: 1.7, depth: 0.9, rows: 3 }, post: 1.7 },
};
/** The layout for a type: its own, or the jet's or airliner's with the centreline offset read from its eye point. */
export function glassLayout(id) {
  if (GLASS_LAYOUTS[id]) return GLASS_LAYOUTS[id];
  const centre = -(aircraftType(id).cockpitOffset?.[0] ?? 0);
  return { ...(centre > 0.45 ? GLASS_LAYOUTS.airliner : GLASS_LAYOUTS.jet), centre };
}
/** Control travel: yoke turn (rad) and column swing (rad), thrust lever swing (rad), flap lever per stage, gear lever, trim wheel. */
export const GLASS_TRAVEL = { yokeTurn: 1.2, yokePull: 0.16, thrust: 0.6, thrustIdle: 0.25, flapStep: 0.22, gear: 0.45, trimTurn: 2.2 };

/** Everything the displays show, from the flight state and the autopilot/systems snapshots; nothing here changes them. */
export function glassReadout(state = {}, extras = {}, type = aircraftType('jet')) {
  const ap = extras.autopilot ?? null, sys = extras.systems ?? null;
  const speed = num(state.airspeed ?? state.speed), heading = wrapDeg(num(state.heading) * 180 / Math.PI);
  const wind = state.windVelocity ?? { x: 0, z: 0 }, wx = num(wind.x), wz = num(wind.z), windKt = Math.hypot(wx, wz) * KT;
  const windFrom = windKt > 0.5 ? wrapDeg(Math.atan2(wx, -wz) * 180 / Math.PI + 180) : null;
  const spool = clamp(num(state.spool), 0, 1), engineOut = !!sys?.failures?.engine;
  const n1 = engineOut ? Math.round(spool * 100 * 0.25) : Math.round(22 + spool * 78);
  const position = state.position ?? { x: 0, y: 0, z: 0 };
  let ils = null;
  if (ap?.runway && finite(position.x) && finite(position.z) && finite(position.y)) {
    const g = approachGeometry(position, ap.runway);
    ils = { localizer: clamp(g.localizer / LOC_FULL_SCALE, -1.2, 1.2), glideslope: clamp(g.glideslope / GS_FULL_SCALE, -1.2, 1.2), distanceNm: g.distance / NM };
  }
  let destination = null;
  if (ap?.destination && finite(position.x) && finite(position.z)) {
    const dx = ap.destination.x - position.x, dz = ap.destination.z - position.z;
    destination = { name: ap.destination.name || 'WPT', distanceNm: Math.hypot(dx, dz) / NM, bearing: Math.round(wrapDeg(Math.atan2(dx, -dz) * 180 / Math.PI)) % 360, dx, dz };
  }
  const fuel = sys ? clamp(num(sys.fuel, 1), 0, 1) : 1;
  const messages = [];
  if (state.crashed) messages.push(['CRASHED', 'red']);
  if (state.stalled) messages.push(['STALL', 'red']);
  if (engineOut) messages.push([sys.restarting ? `ENG RESTART ${Math.round(clamp(num(sys.restartProgress), 0, 1) * 100)}%` : 'ENG FAIL', 'red']);
  if (fuel <= 0) messages.push(['FUEL EMPTY', 'red']); else if (fuel < 0.2) messages.push(['LOW FUEL', 'amber']);
  if (sys?.failures?.flaps) messages.push(['FLAP FAIL', 'amber']);
  if (!state.gearDown && position.y !== undefined && finite(state.verticalSpeed) && state.verticalSpeed < -2 && speed < 70 && !state.grounded) messages.push(['GEAR NOT DOWN', 'amber']);
  if (ap?.lastEvent === 'override' || ap?.lastEvent === 'disconnect') messages.push(['A/P DISC', 'amber']);
  return {
    airspeedKt: Math.round(clamp(speed * KT, 0, 999)), groundKt: Math.round(num(state.speed) * KT),
    altitudeFt: Math.round(num(position.y) * FT), verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -6000, 6000) / 20) * 20,
    heading: Math.round(heading) % 360, headingExact: heading,
    bank: Math.round(num(state.bank) * 200) / 200, pitch: Math.round(num(state.pitch) * 200) / 200,
    director: ap?.engaged && extras.director ? { bank: num(extras.director.bank), pitch: num(extras.director.pitch) } : null,
    stallKt: Math.round(num(type.flight?.stallSpeed, 42) * KT), vrefKt: Math.round(num(type.landing?.speed, 56) * KT), vmoKt: Math.round(num(type.flight?.maxSpeed, 150) * KT * 0.92),
    ap: ap ? { engaged: !!ap.engaged, lateral: ap.lateral ?? 'HDG', vertical: ap.vertical ?? 'ALT', autothrottle: !!ap.autothrottle, glideslopeArmed: !!ap.glideslopeArmed,
      heading: Math.round(wrapDeg(num(ap.targets?.heading) * 180 / Math.PI)) % 360, altitude: Math.round(num(ap.targets?.altitude) * FT / 100) * 100,
      verticalSpeed: Math.round(num(ap.targets?.verticalSpeed) * FPM / 100) * 100, speed: Math.round(num(ap.targets?.speed) * KT) } : null,
    assist: !!state.autopilot, ils, destination, windKt: Math.round(windKt), windFrom: windFrom === null ? null : Math.round(windFrom) % 360,
    n1, egt: engineOut ? 180 : Math.round(380 + spool * 420), n2: engineOut ? Math.round(spool * 30) : Math.round(58 + spool * 40), fuelFlow: engineOut ? 0 : Math.round(90 + spool * 520),
    fuel: Math.round(fuel * 100), throttle: Math.round(clamp(num(state.throttle), 0, 1) * 100),
    flapsDeg: [0, 1, 2].includes(state.flaps) ? state.flaps * 15 : 0, gearDown: !!state.gearDown, trim: Math.round(clamp(num(state.pitchTrim), -1, 1) * 100) / 100,
    gForce: Math.round(num(state.gForce, 1) * 10) / 10, minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60),
    stalled: !!state.stalled, crashed: !!state.crashed, grounded: !!state.grounded, engineOut, messages,
  };
}

/** Where each control sits for a readout and the pilot's inputs. */
export function glassControlPose(readout, inputs = {}) {
  const t = GLASS_TRAVEL;
  return {
    yokeTurn: -clamp(num(inputs.roll), -1, 1) * t.yokeTurn, yokePull: clamp(num(inputs.pitch), -1, 1) * t.yokePull,
    thrust: t.thrustIdle - readout.throttle / 100 * t.thrust,
    flapLever: readout.flapsDeg / 15 * t.flapStep, gearLever: readout.gearDown ? t.gear : -t.gear, trimWheel: readout.trim * t.trimTurn,
    leftPedal: -clamp(num(inputs.yaw), -1, 1) * 0.05, rightPedal: clamp(num(inputs.yaw), -1, 1) * 0.05,
  };
}

const colors = {
  panel: '#1c2023', panelLight: '#272c30', bezel: '#0b0d0f', screen: '#05070a', ink: '#f2f1ea', muted: '#8f989c', dim: '#3a4247',
  green: '#4ee07a', magenta: '#ff5ddc', cyan: '#5ad7ff', amber: '#ffb545', red: '#ff4b3a', white: '#fbfaf5', sky: '#2a7bd1', earth: '#8c5a2b',
  lit: '#c7f26a',
};

/** The Vela J8 glass deck. */
export function createGlassCockpit(id = 'jet') {
  const type = aircraftType(id), P = GLASS_PANEL, L = glassLayout(id), D = L.displays, C = L.centre;
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  root.userData.eyePitch = P.eyePitch;
  const charcoal = new THREE.MeshStandardMaterial({ color: colors.panel, roughness: 0.8, metalness: 0.1 });
  const cabin = new THREE.MeshStandardMaterial({ color: '#2a2f33', roughness: 0.7, metalness: 0.15 });
  const headliner = new THREE.MeshStandardMaterial({ color: '#8a8f93', roughness: 1 });
  const leather = new THREE.MeshStandardMaterial({ color: '#2a2521', roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: '#50585d', roughness: 0.35, metalness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.55, metalness: 0.25 });
  const grip = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.95 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.25, metalness: 0.9 });
  const whiteKnob = new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.6 });
  const redKnob = new THREE.MeshStandardMaterial({ color: '#b8362a', roughness: 0.5 });
  function part(geometry, material, parent, name) {
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh;
  }
  function tube(points, radius, material, parent = root, name) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return part(new THREE.TubeGeometry(curve, 24, radius, 8, false), material, parent, name);
  }

  // Windscreen: swept side posts and a roof arch keep the Vela's uninterrupted centre windshield; sills and visors.
  for (const side of [-1, 1]) {
    tube([[C + side * L.post, -1.2, -1.45], [C + side * (L.post - 0.22), -0.36, -1.8], [C + side * (L.post - 0.46), 0.58, -2.1], [C + side * (L.post - 0.68), 1.3, -2.2]], 0.05, cabin, root, 'windshield post');
    tube([[C + side * (L.post + 0.02), -0.95, -1.42], [C + side * (L.post + 0.04), -0.98, -1.22], [C + side * (L.post + 0.06), -1.02, -1.03]], 0.045, cabin, root, 'window sill');
    const visor = part(new THREE.BoxGeometry(0.6, 0.02, 0.2), leather, root, 'sun visor'); visor.position.set(C + side * 0.62, 1.32, -2.05); visor.rotation.x = 0.3;
  }
  tube([[C - L.post + 0.68, 1.29, -2.2], [C - 0.5, 1.4, -2.22], [C, 1.44, -2.23], [C + 0.5, 1.4, -2.22], [C + L.post - 0.68, 1.29, -2.2]], 0.055, cabin, root, 'roof arch');
  // The 737's two-piece windshield meets at a centre post.
  if (L.centrePost) tube([[C, -0.3, -1.84], [C, 0.3, -1.98], [C, 0.9, -2.12], [C, 1.42, -2.22]], 0.045, cabin, root, 'centre post');
  const roof = part(new THREE.BoxGeometry(L.halfWidth * 1.5, 0.06, 0.5), headliner, root, 'roof'); roof.position.set(C, 1.52, -2.05);
  const glass = addCockpitGlass(root, { width: L.post * 2 - 0.1, topWidth: (L.post - 0.68) * 2 + 0.1, height: 1.66, y: -0.32, z: -1.83, tilt: -0.2, centre: C }, [{ x: -0.72, length: 0.68, rest: 0.1 }, { x: 0.72, length: 0.68, rest: 0.1 }]);

  // Overhead panel: a tilted box above and ahead of the pilots, seen by looking up.
  // Tilted to face the pilots' eyes, so its switch rows read when they look up.
  const overhead = new THREE.Group(); overhead.name = 'overhead panel'; overhead.position.set(C, 1.18, -1.5); overhead.rotation.x = -0.8; root.add(overhead);
  part(new THREE.BoxGeometry(L.overhead.width, 0.06, L.overhead.depth), headliner, overhead, 'overhead shell');

  // The panel: a tilted group whose origin is the centre of the glareshield's front edge, face at z = 0.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(P.x + C, P.y, P.z); panel.rotation.x = P.tilt; root.add(panel);
  // Nothing of a jet shows from its seat, but the flight deck around it does: sidewalls, sliding windows, seats, the door.
  const exterior = addCockpitExterior(root, { kind: 'none', C });
  addCabinInterior(root, exterior.group, { style: 'flightdeck', C, halfWidth: L.halfWidth, post: L.post, seats: L.yokeX });
  const shape = new THREE.Shape();
  const W = L.halfWidth;
  shape.moveTo(-W, -1.2); shape.lineTo(-W, -0.08); shape.quadraticCurveTo(-W, 0, -W + 0.08, 0);
  shape.lineTo(W - 0.08, 0); shape.quadraticCurveTo(W, 0, W, -0.08); shape.lineTo(W, -1.2); shape.closePath();
  const shell = part(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 }), charcoal, panel, 'panel shell');
  shell.position.z = -0.172;
  const glare = part(new THREE.BoxGeometry(W * 2 + 0.1, 0.06, 0.36), leather, panel, 'glareshield'); glare.position.set(0, 0.03, -0.08);
  part(new THREE.BoxGeometry(W * 2 + 0.1, 0.03, 0.05), trim, panel, 'glareshield lip').position.set(0, 0.015, 0.11);
  const pedestal = part(new THREE.BoxGeometry(0.6, 0.5, 0.7), charcoal, panel, 'pedestal'); pedestal.position.set(0, -1.44, 0.25);
  for (const x of D.x) {
    const bezel = part(new THREE.BoxGeometry(D.width + 0.05, D.height + 0.05, 0.02), black, panel, 'display bezel'); bezel.position.set(x, D.y, 0.002);
  }
  // Lit pushbuttons under the outer displays.
  const litMaterial = new THREE.MeshStandardMaterial({ color: '#2b3236', emissive: new THREE.Color(colors.lit), emissiveIntensity: 0.35, roughness: 0.6 });
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const button = part(new THREE.BoxGeometry(0.06, 0.04, 0.02), i % 2 ? litMaterial : black, panel, 'pushbutton'); button.position.set(D.x[side < 0 ? 0 : D.x.length - 1] + (i - 2) * 0.085, -0.78, 0.012);
  }

  // Yokes: a column from the floor to a hub with two horns, linked: both move with the pilot's inputs.
  const yokes = [];
  for (const side of [-1, 1]) {
    const mount = new THREE.Group(); mount.name = side < 0 ? 'pilot yoke' : 'copilot yoke'; mount.position.set(L.yokeX[side < 0 ? 0 : 1], -1.42, 0.22); panel.add(mount);
    const column = part(new THREE.CylinderGeometry(0.03, 0.035, 0.56, 10), black, mount, 'yoke column'); column.position.set(0, 0.28, 0.05); column.rotation.x = 0.18;
    const wheel = new THREE.Group(); wheel.name = 'yoke wheel'; wheel.position.set(0, 0.56, 0.1); wheel.rotation.x = -0.3; mount.add(wheel);
    part(new THREE.BoxGeometry(0.14, 0.1, 0.05), black, wheel, 'yoke hub');
    for (const s of [-1, 1]) {
      tube([[s * 0.06, 0, 0], [s * 0.16, 0.01, 0], [s * 0.24, 0.08, 0.005], [s * 0.24, 0.2, 0.01], [s * 0.18, 0.27, 0.012]], 0.017, grip, wheel, 'yoke horn');
      part(new THREE.BoxGeometry(0.018, 0.012, 0.012), redKnob, wheel, 'yoke switch').position.set(s * 0.24, 0.22, 0.024);
    }
    yokes.push({ mount, wheel });
  }

  // Centre pedestal: two thrust levers, speedbrake and flap levers, two trim wheels.
  const levers = new THREE.Group(); levers.name = 'thrust levers'; levers.position.set(0, -1.2, 0.3); panel.add(levers);
  const thrustLevers = [];
  for (const x of [-0.05, 0.05]) {
    const lever = new THREE.Group(); lever.name = 'thrust lever'; lever.position.x = x; levers.add(lever);
    part(new THREE.BoxGeometry(0.02, 0.2, 0.02), chrome, lever, 'thrust arm').position.y = 0.1;
    part(new THREE.BoxGeometry(0.045, 0.05, 0.04), black, lever, 'thrust knob').position.y = 0.21;
    thrustLevers.push(lever);
  }
  const flapLever = new THREE.Group(); flapLever.name = 'flap lever'; flapLever.position.set(0.19, -1.2, 0.34); panel.add(flapLever);
  part(new THREE.BoxGeometry(0.015, 0.16, 0.015), chrome, flapLever, 'flap arm').position.y = 0.08;
  part(new THREE.BoxGeometry(0.035, 0.04, 0.03), whiteKnob, flapLever, 'flap knob').position.y = 0.17;
  const speedbrake = new THREE.Group(); speedbrake.name = 'speedbrake lever'; speedbrake.position.set(-0.19, -1.2, 0.34); speedbrake.rotation.x = 0.3; panel.add(speedbrake);
  part(new THREE.BoxGeometry(0.015, 0.14, 0.015), chrome, speedbrake, 'speedbrake arm').position.y = 0.07;
  part(new THREE.BoxGeometry(0.035, 0.04, 0.03), black, speedbrake, 'speedbrake knob').position.y = 0.15;
  const trimWheels = [];
  for (const side of [-1, 1]) {
    const wheel = part(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 28), grip, panel, 'trim wheel');
    wheel.rotation.z = Math.PI / 2; wheel.position.set(side * 0.31, -1.3, 0.42); trimWheels.push(wheel);
  }
  // Gear lever right of the engine display: a wheel-shaped knob on a short arm.
  const gearLever = new THREE.Group(); gearLever.name = 'gear lever'; gearLever.position.set(L.gearX, -0.78, 0.02); panel.add(gearLever);
  part(new THREE.BoxGeometry(0.014, 0.12, 0.014), chrome, gearLever, 'gear arm').position.y = 0.06;
  const gearKnob = part(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 14), whiteKnob, gearLever, 'gear knob'); gearKnob.rotation.x = Math.PI / 2; gearKnob.position.y = 0.13;
  part(new THREE.BoxGeometry(0.05, 0.2, 0.012), black, panel, 'gear gate').position.set(L.gearX, -0.7, 0.008);
  // Rudder pedals under each yoke.
  const pedalPairs = [];
  for (const side of [-1, 1]) {
    const pair = [];
    for (const s of [-1, 1]) {
      const pedal = new THREE.Group(); pedal.name = s < 0 ? 'left pedal' : 'right pedal'; pedal.position.set(L.yokeX[side < 0 ? 0 : 1] + s * 0.17, -1.64, 0.2); panel.add(pedal);
      part(new THREE.BoxGeometry(0.1, 0.16, 0.02), black, pedal, 'pedal plate').rotation.x = -0.5; pair.push(pedal);
    }
    pedalPairs.push(pair);
  }

  // Canvas displays.
  const pilotX = C + L.yokeX[0];
  const pilot = addPilotHands(root, [
    { parent: yokes[0].wheel, position: [-0.24, 0.2, 0.03], rotation: [-Math.PI / 2, 0, Math.PI / 2], elbow: [pilotX - 0.28, -1.1, -1.06], mirror: -1, name: 'pilot left hand' },
    { parent: thrustLevers[0], position: [0, 0.2, 0.03], rotation: [-Math.PI / 2, 0, 0], elbow: [pilotX + 0.3, -1.15, -1.06], name: 'pilot right hand' },
  ], { skin: '#d4a57c', sleeve: '#f2f2f0' });
  const faces = {}, map = new MovingMap();
  const screens = {
    pfd: { width: D.width, height: D.height, x: D.x[0], y: D.y, pixels: [512, 400] },
    nd: { width: D.width, height: D.height, x: D.x[1], y: D.y, pixels: [512, 400] },
    eicas: { width: D.width, height: D.height, x: D.x[2], y: D.y, pixels: [512, 400] },
    mcp: { width: L.mcpWidth, height: 0.1, x: 0, y: -0.07, pixels: [Math.round(L.mcpWidth * 400), 40] },
    standby: { width: 0.26, height: 0.26, x: D.x[1], y: -0.86, pixels: [256, 256] },
    overhead: { width: L.overhead.width - 0.1, height: L.overhead.depth - 0.06, x: 0, y: -0.035, pixels: [1024, Math.round(L.overhead.rows * 205)], parent: overhead, rotateX: Math.PI / 2, z: 0 },
  };
  let currentState, currentInputs, currentExtras, lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens;
  root.userData.fit = aspect => {
    panel.scale.x = clamp(aspect / 1.5, 0.45, 1);
    panel.position.y = aspect < 0.8 ? P.y + 0.12 : P.y;
  };
  root.userData.fit(16 / 9);
  function pose(readout, inputs) {
    const c = glassControlPose(readout, inputs);
    for (const { mount, wheel } of yokes) { mount.rotation.x = c.yokePull; wheel.rotation.z = c.yokeTurn; }
    for (const lever of thrustLevers) lever.rotation.x = c.thrust;
    flapLever.rotation.x = c.flapLever; gearLever.rotation.x = c.gearLever;
    for (const wheel of trimWheels) wheel.rotation.x = c.trimWheel;
    for (const [left, right] of pedalPairs) { left.position.z = 0.2 + c.leftPedal; right.position.z = 0.2 + c.rightPedal; }
    root.userData.pose = c;
  }
  const lighting = addCockpitLighting(root, { posts: [-1.3, -0.5, 0.5, 1.3].map(x => [C + x, P.y + 0.04, P.z + 0.12]) });
  root.userData.update = (state, inputs, extras) => { currentState = state; currentInputs = inputs; currentExtras = extras; pose(glassReadout(state, extras, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), material, s.parent ?? panel, `${name} screen`);
    mesh.position.set(s.x, s.y, s.z ?? 0.014); if (s.rotateX) mesh.rotation.x = s.rotateX; // the overhead canvas faces down at the pilots
    faces[name] = { ctx, texture, canvas, material };
  }
  // The copilot's screens share the pilot's textures: one paint, two screens.
  for (const [slot, source] of L.mirror) part(new THREE.PlaneGeometry(D.width, D.height), faces[source].material, panel, `copilot ${source} screen`).position.set(D.x[slot], D.y, 0.014);

  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) {
    ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
  }
  function box(ctx, x, y, w, h, fill = colors.screen, stroke = colors.white, lw = 2) {
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); }
  }
  function line(ctx, x1, y1, x2, y2, color = colors.white, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function screenBackground(ctx, w, h) { ctx.fillStyle = colors.screen; ctx.fillRect(0, 0, w, h); }
  function pad(n, width) { return String(Math.abs(Math.round(n))).padStart(width, '0'); }

  // ----- Primary flight display -----
  function attitude(ctx, v, x, y, w, h) {
    const cx = x + w / 2, cy = y + h / 2, ppd = h / 50;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-v.bank); ctx.translate(0, v.pitch * 180 / Math.PI * ppd);
    ctx.fillStyle = colors.sky; ctx.fillRect(-w * 2, -h * 4, w * 4, h * 4); ctx.fillStyle = colors.earth; ctx.fillRect(-w * 2, 0, w * 4, h * 4);
    line(ctx, -w * 2, 0, w * 2, 0, colors.white, 2);
    for (const d of [-30, -25, -20, -15, -10, -5, 5, 10, 15, 20, 25, 30]) {
      const yy = -d * ppd, half = d % 10 === 0 ? 36 : 18;
      line(ctx, -half, yy, half, yy, colors.white, d % 10 === 0 ? 2 : 1.5);
      if (d % 10 === 0) { text(ctx, Math.abs(d), -half - 14, yy, 13); text(ctx, Math.abs(d), half + 14, yy, 13); }
    }
    ctx.restore();
    // Bank scale fixed to the case, sky pointer rolling with the horizon.
    ctx.save(); ctx.translate(cx, cy); const R = h / 2 - 6;
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const a = deg(d - 90), len = d === 0 ? 14 : Math.abs(d) % 30 === 0 ? 11 : 7;
      line(ctx, Math.cos(a) * (R - len), Math.sin(a) * (R - len), Math.cos(a) * R, Math.sin(a) * R, colors.white, d === 0 ? 3 : 2);
    }
    ctx.rotate(-v.bank); ctx.fillStyle = colors.white; ctx.beginPath(); ctx.moveTo(0, -R + 2); ctx.lineTo(-7, -R + 16); ctx.lineTo(7, -R + 16); ctx.closePath(); ctx.fill(); ctx.restore();
    // Flight director command bars (magenta) when the autopilot commands an attitude.
    if (v.director) {
      const dy = clamp((v.pitch - v.director.pitch) * 180 / Math.PI * ppd, -h * 0.3, h * 0.3), dr = clamp(v.director.bank - v.bank, -0.5, 0.5);
      ctx.save(); ctx.translate(cx, cy + dy); ctx.rotate(-dr); line(ctx, -60, 0, 60, 0, colors.magenta, 5); ctx.restore();
    }
    // Fixed aircraft symbol.
    ctx.fillStyle = colors.amber; ctx.fillRect(cx - 70, cy - 3, 34, 6); ctx.fillRect(cx + 36, cy - 3, 34, 6); ctx.fillRect(cx - 36, cy - 3, 6, 14); ctx.fillRect(cx + 30, cy - 3, 6, 14); ctx.fillRect(cx - 3, cy - 3, 6, 6);
    if (v.stalled) { box(ctx, cx - 40, y + 22, 80, 24, colors.red, null); text(ctx, 'STALL', cx, y + 34, 18, colors.white, 'center', 600); }
  }
  function tape(ctx, x, y, w, h, value, perPixel, step, labelEvery, format, bugs = [], bands = []) {
    const cy = y + h / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = 'rgba(60, 68, 74, 0.75)'; ctx.fillRect(x, y, w, h);
    for (const [from, to, color] of bands) { const y1 = cy - (to - value) / perPixel, y2 = cy - (from - value) / perPixel; ctx.fillStyle = color; ctx.fillRect(x + w - 8, Math.max(y, y1), 8, Math.min(y + h, y2) - Math.max(y, y1)); }
    const first = Math.floor((value - h / 2 * perPixel) / step) * step, last = value + h / 2 * perPixel;
    for (let tick = first; tick <= last; tick += step) {
      if (tick < 0) continue;
      const ty = cy - (tick - value) / perPixel, major = Math.round(tick / step) % labelEvery === 0;
      line(ctx, x + w - 12, ty, x + w, ty, colors.white, major ? 2 : 1);
      if (major) text(ctx, format(tick), x + w - 18, ty, 17, colors.white, 'right');
    }
    for (const [bug, color] of bugs) { const by = cy - (bug - value) / perPixel; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + w, by); ctx.lineTo(x + w - 10, by - 7); ctx.lineTo(x + w - 10, by + 7); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function headingTape(ctx, v, x, y, w, h) {
    const cx = x + w / 2, ppd = w / 70;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = 'rgba(60, 68, 74, 0.75)'; ctx.fillRect(x, y, w, h);
    for (let d = -40; d <= 40; d += 5) {
      const hd = v.headingExact + d, snapped = Math.round(hd / 5) * 5, tx = cx + (snapped - v.headingExact) * ppd, major = snapped % 10 === 0;
      line(ctx, tx, y, tx, y + (major ? 12 : 7), colors.white, major ? 2 : 1);
      if (snapped % 30 === 0) { const n = wrapDeg(snapped); text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n / 10), tx, y + 24, 15); }
    }
    if (v.ap) { const bx = cx + ((((v.ap.heading - v.headingExact) % 360) + 540) % 360 - 180) * ppd; ctx.fillStyle = colors.magenta; ctx.fillRect(bx - 8, y, 16, 6); }
    ctx.restore();
    box(ctx, cx - 24, y - 2, 48, 22, colors.screen, colors.white); text(ctx, pad(v.heading, 3), cx, y + 9, 18, colors.white, 'center', 600);
  }
  function fma(ctx, v, w) {
    ctx.fillStyle = '#0d1114'; ctx.fillRect(0, 0, w, 36);
    const a = v.ap, cells = [
      [a?.autothrottle ? 'SPD' : '', a?.autothrottle ? colors.green : colors.muted],
      [a?.engaged ? ({ HDG: 'HDG SEL', NAV: 'LNAV', LOC: 'LOC' })[a.lateral] ?? a.lateral : '', colors.green],
      [a?.engaged ? ({ ALT: 'ALT HOLD', VS: 'V/S', GS: 'G/S' })[a.vertical] ?? a.vertical : '', colors.green],
      [a?.engaged ? 'AP' : v.assist ? 'ASSIST' : 'FD', a?.engaged || v.assist ? colors.green : colors.muted],
    ];
    cells.forEach(([label, color], i) => { const cx = w * (i + 0.5) / 4; text(ctx, label, cx, 18, 17, color, 'center', 600); if (i) line(ctx, w * i / 4, 6, w * i / 4, 30, colors.dim, 1); });
    if (a?.glideslopeArmed && a.vertical !== 'G/S') text(ctx, 'G/S', w * 2.5 / 4, 30, 11, colors.white);
  }
  function drawPfd(v) {
    const { ctx, canvas } = faces.pfd, w = canvas.width, h = canvas.height;
    screenBackground(ctx, w, h); fma(ctx, v, w);
    attitude(ctx, v, 118, 44, 276, 256);
    // Speed tape with the stall band, Vref and selected speed bugs, and the barber pole.
    const bugs = [[v.vrefKt, colors.green]]; if (v.ap?.autothrottle) bugs.push([v.ap.speed, colors.magenta]);
    tape(ctx, 14, 44, 96, 296, v.airspeedKt, 0.5, 10, 2, t => String(t), bugs, [[0, v.stallKt, colors.red], [v.stallKt, v.stallKt * 1.15, colors.amber], [v.vmoKt, v.vmoKt + 400, colors.red]]);
    box(ctx, 14, 180, 92, 30, colors.screen, colors.white); text(ctx, v.airspeedKt, 98, 195, 24, colors.white, 'right', 600);
    text(ctx, 'KT', 60, 352, 12, colors.muted);
    // Altitude tape with the selected altitude bug, then the vertical speed scale.
    tape(ctx, 400, 44, 96, 296, v.altitudeFt, 2, 100, 2, t => String(t), v.ap ? [[v.ap.altitude, colors.magenta]] : []);
    box(ctx, 402, 180, 92, 30, colors.screen, colors.white); text(ctx, v.altitudeFt, 488, 195, 24, colors.white, 'right', 600);
    text(ctx, 'FT  STD', 448, 352, 12, colors.muted);
    const vsy = fpm => 192 - clamp(fpm, -3000, 3000) / 3000 * 120;
    ctx.fillStyle = 'rgba(60, 68, 74, 0.75)'; ctx.fillRect(498, 60, 14, 264);
    for (const f of [-2000, -1000, 0, 1000, 2000]) line(ctx, 498, vsy(f), 505, vsy(f), colors.white, f === 0 ? 2 : 1);
    line(ctx, 512, 192, 500, vsy(v.verticalFpm), colors.white, 3);
    text(ctx, (v.verticalFpm > 0 ? '+' : '') + v.verticalFpm, 470, vsy(v.verticalFpm) + (v.verticalFpm >= 0 ? -16 : 16), 13, colors.white, 'right');
    // ILS deviation scales when a runway is tuned: localizer under the horizon, glide slope beside it.
    if (v.ils) {
      for (let i = -2; i <= 2; i++) { ctx.strokeStyle = colors.white; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(256 + i * 30, 312, 4, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(112, 172 + i * 30, 4, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = colors.magenta; ctx.fillRect(256 - v.ils.localizer * 60 - 5, 304, 10, 16); ctx.fillRect(105, 172 - v.ils.glideslope * 60 - 5, 16, 10);
      text(ctx, `ILS ${v.ils.distanceNm.toFixed(1)} NM`, 256, 332, 12, colors.magenta);
    }
    headingTape(ctx, v, 118, 356, 276, 40);
    if (v.crashed) { box(ctx, 160, 140, 192, 44, colors.red, null); text(ctx, 'FLIGHT ENDED', 256, 162, 22, colors.white, 'center', 600); }
    text(ctx, `G ${v.gForce.toFixed(1)}`, 60, 372, 13, colors.muted); text(ctx, `GS ${v.groundKt}`, 448, 372, 13, colors.muted);
  }

  // ----- Navigation display -----
  function drawNd(v) {
    const { ctx, canvas } = faces.nd, w = canvas.width, h = canvas.height, cx = 256, cy = 330, R = 270;
    screenBackground(ctx, w, h);
    // The map under the compass arc: terrain, airports, navaids, the tuned station and the destination, heading up.
    ctx.save(); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.clip();
    map.draw(ctx, { cx, cy, radius: R, rangeNm: 10, state: currentState, world: currentExtras?.world, nav: currentExtras?.nav, destination: v.destination, text: (c, value, x, y, size, color, align) => text(c, value, x, y, size, color, align ?? 'center') });
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 40, w, h - 40); ctx.clip();
    for (const r of [0.5, 1]) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * r, Math.PI, 2 * Math.PI); ctx.stroke(); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-deg(v.headingExact));
    for (let d = 0; d < 360; d += 5) {
      const a = deg(d - 90), long = d % 10 === 0;
      line(ctx, Math.cos(a) * (R - (long ? 14 : 8)), Math.sin(a) * (R - (long ? 14 : 8)), Math.cos(a) * R, Math.sin(a) * R, colors.white, long ? 2 : 1);
      if (d % 30 === 0) { ctx.save(); ctx.translate(Math.cos(a) * (R - 30), Math.sin(a) * (R - 30)); ctx.rotate(deg(d)); text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10), 0, 0, d % 90 === 0 ? 20 : 15); ctx.restore(); }
    }
    if (v.ap) { ctx.save(); ctx.rotate(deg(v.ap.heading)); ctx.fillStyle = colors.magenta; ctx.beginPath(); ctx.moveTo(-9, -R + 2); ctx.lineTo(9, -R + 2); ctx.lineTo(9, -R + 12); ctx.lineTo(0, -R + 18); ctx.lineTo(-9, -R + 12); ctx.closePath(); ctx.fill(); ctx.restore(); }
    ctx.restore();
    line(ctx, cx, cy, cx, cy - R, colors.white, 1.5);
    ctx.fillStyle = colors.white; ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx + 12, cy + 8); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 12, cy + 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#0d1114'; ctx.fillRect(0, 0, w, 40);
    box(ctx, cx - 28, 8, 56, 26, colors.screen, colors.white); text(ctx, pad(v.heading, 3), cx, 21, 20, colors.white, 'center', 600);
    text(ctx, 'HDG', cx - 40, 21, 12, colors.muted, 'right'); text(ctx, 'MAP', cx + 60, 21, 14, colors.green);
    text(ctx, `GS ${v.groundKt}`, 12, 14, 15, colors.white, 'left'); text(ctx, `TAS ${v.airspeedKt}`, 12, 30, 13, colors.muted, 'left');
    text(ctx, '10 NM', w - 12, 14, 13, colors.muted, 'right');
    const tuned = currentExtras?.nav?.tuned; if (tuned) text(ctx, `NAV1 ${tuned}  CRS ${pad(Number(currentExtras.nav.course) * 180 / Math.PI, 3)}`, w - 12, 30, 12, colors.cyan, 'right');
    if (v.destination) { text(ctx, v.destination.name, w - 12, 54, 14, colors.magenta, 'right'); text(ctx, `${v.destination.distanceNm.toFixed(1)} NM  ${pad(v.destination.bearing, 3)}°`, w - 12, 72, 14, colors.white, 'right'); }
    if (v.ils) text(ctx, `ILS ${v.ils.distanceNm.toFixed(1)} NM`, w - 12, 92, 13, colors.green, 'right');
    // Wind arrow and readout, bottom left.
    if (v.windFrom !== null && v.windKt > 0) {
      ctx.save(); ctx.translate(40, h - 50); ctx.rotate(deg(v.windFrom + 180 - v.headingExact)); line(ctx, 0, 16, 0, -16, colors.white, 2);
      ctx.fillStyle = colors.white; ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(-6, -8); ctx.lineTo(6, -8); ctx.closePath(); ctx.fill(); ctx.restore();
      text(ctx, `${pad(v.windFrom, 3)}°/${v.windKt}`, 70, h - 50, 14, colors.white, 'left');
    } else text(ctx, 'WIND CALM', 12, h - 50, 13, colors.muted, 'left');
    text(ctx, `${pad(v.minutes, 2)}:${pad(v.seconds, 2)}`, w - 12, h - 50, 14, colors.white, 'right');
  }
  // ----- Engine indication and crew alerting -----
  function arcGauge(ctx, cx, cy, r, value, max, label, unit, color = colors.white, redline = null) {
    const a = val => deg(135) + deg(270) * clamp(val / max, 0, 1);
    ctx.strokeStyle = colors.dim; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, cy, r, a(0), a(max)); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, cy, r, a(0), a(value)); ctx.stroke();
    if (redline !== null) { ctx.strokeStyle = colors.red; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, r, a(redline), a(max)); ctx.stroke(); }
    line(ctx, cx + Math.cos(a(value)) * (r - 10), cy + Math.sin(a(value)) * (r - 10), cx + Math.cos(a(value)) * (r + 10), cy + Math.sin(a(value)) * (r + 10), colors.white, 3);
    box(ctx, cx - 30, cy - 12, 60, 24, colors.screen, colors.white, 1); text(ctx, Math.round(value), cx + 26, cy, 20, colors.white, 'right', 600);
    text(ctx, label, cx, cy - r - 14, 13, colors.muted, 'center', 500, false); text(ctx, unit, cx, cy + 26, 11, colors.muted, 'center', 500, false);
  }
  function drawEicas(v) {
    const { ctx, canvas } = faces.eicas, w = canvas.width, h = canvas.height;
    screenBackground(ctx, w, h);
    text(ctx, 'ENGINE', 12, 16, 13, colors.muted, 'left', 500, false); text(ctx, `TAT 18°C  FUEL ${v.fuel}%`, w - 12, 16, 13, colors.muted, 'right');
    for (const [i, name] of ['L', 'R'].entries()) {
      const cx = 100 + i * 150;
      arcGauge(ctx, cx, 92, 46, v.n1, 100, `N1 ${name}`, '%', v.engineOut ? colors.amber : colors.green, 96);
      const bars = [['EGT', v.egt, 1000, '°C'], ['N2', v.n2, 100, '%'], ['FF', v.fuelFlow, 700, 'KG/H']];
      bars.forEach(([label, value, max, unit], j) => {
        const by = 176 + j * 34; text(ctx, label, cx - 60, by, 12, colors.muted, 'left', 500, false);
        ctx.fillStyle = colors.dim; ctx.fillRect(cx - 30, by - 5, 80, 10); ctx.fillStyle = value / max > 0.9 ? colors.amber : colors.green; ctx.fillRect(cx - 30, by - 5, 80 * clamp(value / max, 0, 1), 10);
        text(ctx, `${value}${unit === '%' ? '%' : ''}`, cx + 60, by, 12, colors.white, 'right');
      });
    }
    // Fuel tanks, flaps and gear, trim.
    text(ctx, 'FUEL', 352, 46, 12, colors.muted, 'left', 500, false);
    for (const [i, name] of ['L', 'R'].entries()) { const fx = 352 + i * 76; ctx.fillStyle = colors.dim; ctx.fillRect(fx, 56, 60, 14); ctx.fillStyle = v.fuel < 20 ? colors.amber : colors.green; ctx.fillRect(fx, 56, 60 * v.fuel / 100, 14); text(ctx, name, fx + 30, 82, 11, colors.muted); }
    text(ctx, 'FLAPS', 352, 110, 12, colors.muted, 'left', 500, false);
    for (const [i, d] of [0, 15, 30].entries()) { const fx = 352 + i * 52; box(ctx, fx, 120, 44, 22, v.flapsDeg === d ? colors.green : colors.screen, colors.dim, 1); text(ctx, `${d}°`, fx + 22, 131, 14, v.flapsDeg === d ? colors.screen : colors.white); }
    text(ctx, 'GEAR', 352, 162, 12, colors.muted, 'left', 500, false);
    for (let i = 0; i < 3; i++) { const gx = 352 + i * 52; box(ctx, gx, 172, 44, 22, v.gearDown ? colors.green : colors.screen, colors.dim, 1); text(ctx, v.gearDown ? 'DN' : 'UP', gx + 22, 183, 14, v.gearDown ? colors.screen : colors.muted); }
    text(ctx, 'TRIM', 352, 214, 12, colors.muted, 'left', 500, false); ctx.fillStyle = colors.dim; ctx.fillRect(352, 224, 148, 6); ctx.fillStyle = colors.white; ctx.fillRect(426 + v.trim * 70 - 3, 220, 6, 14);
    text(ctx, `THR ${v.throttle}%`, 352, 250, 13, colors.white, 'left');
    // Crew alerting: messages, master caution.
    line(ctx, 12, 268, w - 12, 268, colors.dim, 1);
    text(ctx, 'ALERTS', 12, 284, 12, colors.muted, 'left', 500, false);
    if (v.messages.length) v.messages.forEach(([message, tone], i) => text(ctx, message, 16, 306 + i * 22, 17, tone === 'red' ? colors.red : colors.amber, 'left', 600));
    else text(ctx, 'NO MESSAGES', 16, 306, 15, colors.green, 'left');
    const caution = v.messages.some(([, tone]) => tone === 'amber'), warning = v.messages.some(([, tone]) => tone === 'red');
    box(ctx, w - 132, 282, 120, 30, warning ? colors.red : colors.screen, colors.dim, 1); text(ctx, 'MASTER WARN', w - 72, 297, 13, warning ? colors.white : colors.dim, 'center', 600, false);
    box(ctx, w - 132, 320, 120, 30, caution ? colors.amber : colors.screen, colors.dim, 1); text(ctx, 'MASTER CAUT', w - 72, 335, 13, caution ? colors.screen : colors.dim, 'center', 600, false);
    text(ctx, v.grounded ? 'ON GROUND' : v.assist ? 'FLIGHT ASSIST' : 'MANUAL', w - 72, 372, 13, colors.muted, 'center', 500, false);
  }

  // ----- Mode control panel on the glareshield -----
  function drawMcp(v) {
    const { ctx, canvas } = faces.mcp, w = canvas.width, h = canvas.height, a = v.ap;
    ctx.fillStyle = '#101416'; ctx.fillRect(0, 0, w, h);
    const cells = [
      ['AP', a?.engaged ? 'ON' : 'OFF', a?.engaged], ['HDG', a ? pad(a.heading, 3) : '---', a?.engaged && a.lateral === 'HDG'], ['NAV', '', a?.engaged && a.lateral === 'NAV'],
      ['APR', '', a?.engaged && (a.lateral === 'LOC' || a.vertical === 'GS' || a.glideslopeArmed)], ['ALT', a ? String(a.altitude) : '---', a?.engaged && a.vertical === 'ALT'],
      ['V/S', a ? (a.verticalSpeed > 0 ? '+' : '') + a.verticalSpeed : '---', a?.engaged && a.vertical === 'VS'], ['A/T', a ? String(a.speed) : '---', a?.autothrottle], ['FD', '', !!a],
    ];
    const cw = w / cells.length;
    cells.forEach(([label, value, on], i) => {
      const x = i * cw; ctx.fillStyle = on ? '#1e3a1f' : '#161a1d'; ctx.fillRect(x + 4, 4, cw - 8, h - 8);
      ctx.fillStyle = on ? colors.green : colors.dim; ctx.fillRect(x + 10, 8, 8, 8);
      text(ctx, label, x + 24, h / 2, 20, on ? colors.green : colors.muted, 'left', 600, false);
      text(ctx, value, x + cw - 12, h / 2, 24, on ? colors.white : colors.muted, 'right', 600);
    });
  }
  function drawStandby(v) {
    const { ctx, canvas } = faces.standby, w = canvas.width, h = canvas.height;
    ctx.fillStyle = colors.bezel; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.arc(w / 2, h / 2 - 10, 100, 0, Math.PI * 2); ctx.clip();
    ctx.translate(w / 2, h / 2 - 10); ctx.rotate(-v.bank); ctx.translate(0, v.pitch * 180 / Math.PI * 3);
    ctx.fillStyle = colors.sky; ctx.fillRect(-300, -400, 600, 400); ctx.fillStyle = colors.earth; ctx.fillRect(-300, 0, 600, 400); line(ctx, -300, 0, 300, 0); ctx.restore();
    ctx.fillStyle = colors.amber; ctx.fillRect(w / 2 - 40, h / 2 - 12, 30, 4); ctx.fillRect(w / 2 + 10, h / 2 - 12, 30, 4); ctx.fillRect(w / 2 - 2, h / 2 - 12, 4, 4);
    text(ctx, `${v.airspeedKt} KT`, 8, h - 14, 16, colors.white, 'left'); text(ctx, `${v.altitudeFt} FT`, w - 8, h - 14, 16, colors.white, 'right');
  }
  function drawOverhead(v) {
    const { ctx, canvas } = faces.overhead, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#23282c'; ctx.fillRect(0, 0, w, h);
    const sections = [['ELECTRICAL', ['BATT', 'GEN 1', 'GEN 2', 'APU GEN']], ['FUEL', ['PUMP L', 'PUMP R', 'XFEED']], ['ANTI-ICE', ['WING', 'ENG 1', 'ENG 2', 'PROBE']],
      ['LIGHTS', ['NAV', 'BEACON', 'STROBE', 'LANDING', 'TAXI']], ['AIR', ['PACK 1', 'PACK 2', 'BLEED 1', 'BLEED 2']], ['IGNITION', ['ENG 1', 'ENG 2', 'APU']]];
    if (L.overhead.rows > 2) sections.push(['HYDRAULICS', ['ENG 1', 'ENG 2', 'ELEC 1', 'ELEC 2']], ['PRESSURISATION', ['AUTO', 'ALTN', 'MAN']], ['WINDOW HEAT', ['L SIDE', 'L FWD', 'R FWD', 'R SIDE']]);
    const colWidth = w / 3, rowHeight = h / L.overhead.rows;
    sections.forEach(([title, switches], i) => {
      const x = (i % 3) * colWidth + 20, y = Math.floor(i / 3) * rowHeight + 20;
      ctx.strokeStyle = '#4a5358'; ctx.lineWidth = 2; ctx.strokeRect(x, y, colWidth - 40, rowHeight - 40);
      text(ctx, title, x + 12, y + 16, 15, colors.ink, 'left', 600, false);
      switches.forEach((label, j) => {
        const sx = x + 20 + j * 58, sy = y + 60;
        const on = !(title === 'IGNITION' && label === 'APU') && !(title === 'LIGHTS' && (label === 'LANDING' || label === 'TAXI') && !v.gearDown);
        ctx.fillStyle = '#0f1214'; ctx.fillRect(sx, sy, 24, 48); ctx.fillStyle = on ? '#d9d6cc' : '#6b7378'; ctx.fillRect(sx + 3, on ? sy + 3 : sy + 24, 18, 21);
        text(ctx, label, sx + 12, sy + 66, 11, colors.muted, 'center', 500, false);
        if (title === 'ELECTRICAL' || title === 'FUEL') { ctx.fillStyle = v.engineOut && label.startsWith('GEN') ? colors.amber : '#2f3a2f'; ctx.fillRect(sx + 4, sy + 84, 16, 8); }
      });
    });
    const lamps = [['ENG FAIL', v.engineOut, colors.red], ['LOW FUEL', v.fuel < 20, colors.amber], ['FLAP FAIL', v.messages.some(([m]) => m === 'FLAP FAIL'), colors.amber], ['GEAR', v.gearDown, colors.green]];
    lamps.forEach(([label, on, color], i) => { const lx = w / 2 - 170 + i * 90; ctx.fillStyle = on ? color : '#15191b'; ctx.fillRect(lx, rowHeight - 18, 80, 30); text(ctx, label, lx + 40, rowHeight - 3, 12, on ? colors.screen : '#596267', 'center', 600, false); });
  }

  const painters = {
    pfd: v => [v.airspeedKt, v.altitudeFt, v.verticalFpm, v.heading, v.bank, v.pitch, v.stalled, v.crashed, v.gForce, v.groundKt, JSON.stringify(v.ap), JSON.stringify(v.ils), JSON.stringify(v.director)],
    nd: v => [v.heading, v.groundKt, v.airspeedKt, v.windKt, v.windFrom, v.minutes, v.seconds, v.ap?.heading, v.destination && [Math.round(v.destination.dx / 20), Math.round(v.destination.dz / 20), v.destination.name], v.ils?.distanceNm.toFixed(1), Math.round((currentState?.position?.x ?? 0) / 60), Math.round((currentState?.position?.z ?? 0) / 60), Math.round((currentState?.position?.y ?? 0) / 40), currentExtras?.nav?.tuned, currentExtras?.nav?.course],
    eicas: v => [v.n1, v.egt, v.n2, v.fuelFlow, v.fuel, v.flapsDeg, v.gearDown, v.trim, v.throttle, JSON.stringify(v.messages), v.grounded, v.assist],
    mcp: v => [JSON.stringify(v.ap)],
    standby: v => [v.bank, v.pitch, v.airspeedKt, v.altitudeFt],
    overhead: v => [v.engineOut, v.fuel < 20, v.gearDown, v.messages.some(([m]) => m === 'FLAP FAIL')],
  };
  const draw = { pfd: drawPfd, nd: drawNd, eicas: drawEicas, mcp: drawMcp, standby: drawStandby, overhead: drawOverhead };
  root.userData.update = (state, inputs, extras, force = false) => {
    currentState = state; currentInputs = inputs; currentExtras = extras;
    const v = glassReadout(state, extras ?? {}, type);
    pose(v, inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras);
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
