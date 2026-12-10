import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { MovingMap } from './moving-map.js';
import { addCockpitExterior, PROP_TYPES } from './cockpit-exterior.js';
import { addCabinInterior } from './cabin-interior.js';

// A modelled high-wing trainer cabin seen from the left seat: a six-pack of round instruments and an engine
// cluster drawn to canvas textures from the flight state, a ram's-horn yoke, throttle and mixture knobs, flap
// lever, trim wheel and rudder pedals that move with the controls, under a glareshield with a magnetic compass.
// Camera-local: the camera's near plane is 1 m, so every part stays beyond z = -1 at every control position.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85;

/** Panel geometry: the top edge of the panel face sits this far below and ahead of the pilot's eye. */
export const TRAINER_PANEL = { x: 0, y: -0.22, z: -1.8, tilt: -0.1, tile: 0.34 };
/** Resting head pitch in cockpit view (radians, negative looks down): the six-pack's lower row clears the page instruments. */
export const TRAINER_EYE_PITCH = -0.16;
/** Cabin style per type: a high wing's posts and struts, a low wing's posts and roof, or a single-seat bubble hoop. Others follow fixed gear (high wing) or not (low wing). */
export const TRAINER_STYLES = Object.freeze({ trainer: 'highwing', bush: 'highwing', utility: 'highwing', pushpull: 'highwing', twin: 'lowwing', canard: 'lowwing', racer: 'bubble', motorglider: 'lowwing', glider: 'bubble', warbird: 'bubble', aerobatic: 'bubble', jettrainer: 'bubble', biplane: 'bubble' });
/** Types whose panel carries two throttles and a dual tachometer. */
export const TWIN_ENGINE_TYPES = Object.freeze(['twin', 'pushpull']);
/** How far each control travels: yoke turn (rad) and pull (m), throttle knob (m), flap lever (rad), pedals (m). */
export const TRAINER_TRAVEL = { yokeTurn: 0.95, yokePull: 0.07, throttle: 0.085, flapStep: 0.3, pedal: 0.05, trimTurn: 2.2 };

/** Instrument values a trainer's gauges show, from the flight state; nothing here changes the state. */
export function trainerReadout(state = {}, type = aircraftType('trainer')) {
  const headingDeg = ((num(state.heading) * 180 / Math.PI) % 360 + 360) % 360;
  const speedKt = num(state.airspeed ?? state.speed) * KT;
  const rpm = state.crashed ? 0 : 500 + clamp(num(state.spool), 0, 1) * 2200;
  const bank = num(state.bank), pitch = num(state.pitch), yawRate = num(state.bodyRates?.yaw);
  // Standard-rate turn (3°/s) fills the turn coordinator's index; the ball slides toward the low wing when the
  // turn rate does not match the bank for the current speed (simplified: coordinated at the bank's own rate).
  const turn = clamp(yawRate / (3 * Math.PI / 180), -1.6, 1.6);
  const coordinated = speedKt > 20 ? Math.tan(bank) * 9.81 / Math.max(num(state.airspeed ?? state.speed), 10) : 0;
  const slip = clamp((yawRate - coordinated) * 2.5, -1, 1);
  return {
    airspeedKt: Math.round(clamp(speedKt, 0, type.speedScale ?? 160)),
    altitudeFt: Math.round(num(state.position?.y) * FT / 5) * 5,
    verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -2000, 2000) / 10) * 10,
    headingDeg: Math.round(headingDeg) % 360,
    bank: Math.round(bank * 100) / 100, pitch: Math.round(pitch * 100) / 100,
    turn: Math.round(turn * 50) / 50, slip: Math.round(slip * 50) / 50,
    rpm: Math.round(rpm / 10) * 10,
    throttle: Math.round(clamp(num(state.throttle), 0, 1) * 100),
    flapsDeg: [0, 1, 2].includes(state.flaps) ? state.flaps * 15 : 0,
    trim: Math.round(clamp(num(state.pitchTrim), -1, 1) * 100) / 100,
    brake: clamp(num(state.brake), 0, 1) > 0.05, gearDown: !!state.gearDown,
    fuel: Math.max(0.12, 0.82 - num(state.flightTime) / 14400),
    minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60),
    groundKt: Math.round(num(state.speed) * KT), nm: Math.round(num(state.distance) / 1852 * 10) / 10,
    selectedHeading: finite(state.selectedHeading) ? Math.round(state.selectedHeading) : null,
    stalled: !!state.stalled, crashed: !!state.crashed, grounded: !!state.grounded,
    assist: !!state.autopilot, headingHold: !!state.headingHold,
    lowRpm: rpm < 1200 && !state.grounded && !state.crashed,
  };
}

/** Where each control sits for a readout and the pilot's current inputs (pitch/roll/yaw in -1…1). */
export function trainerControlPose(readout, inputs = {}) {
  const t = TRAINER_TRAVEL;
  return {
    yokeTurn: -clamp(num(inputs.roll), -1, 1) * t.yokeTurn,
    yokePull: clamp(num(inputs.pitch), -1, 1) * t.yokePull,
    throttle: (1 - readout.throttle / 100) * t.throttle,
    flapLever: readout.flapsDeg / 15 * t.flapStep, gearLever: readout.gearDown ? 0.45 : -0.45,
    leftPedal: -clamp(num(inputs.yaw), -1, 1) * t.pedal, rightPedal: clamp(num(inputs.yaw), -1, 1) * t.pedal,
    brakeTilt: readout.brake ? 0.35 : 0,
    trimWheel: readout.trim * t.trimTurn,
  };
}

const colors = {
  panel: '#1b1f22', panelLight: '#262b2f', bezel: '#0c0e10', face: '#0a0b0c', faceRing: '#17191b',
  ink: '#f2f1ea', muted: '#9aa3a6', orange: '#ff8a3d', green: '#78c850', yellow: '#f0c93c', red: '#e04a3a',
  white: '#f7f6f0', sky: '#4a7fb5', earth: '#8a5a2f', lit: '#c7f26a', dim: '#2a2f32', glass: '#121c22',
  lcd: '#9bd15a', lcdDark: '#1c2416', screw: '#5b6267',
};

/** The trainer deck. `update(state, inputs)` paints the gauges and moves the controls; `fit(aspect)` keeps the pilot's row visible on narrow screens. */
export function createTrainerCockpit(id = 'trainer') {
  const type = aircraftType(id), P = TRAINER_PANEL, tile = P.tile;
  const style = TRAINER_STYLES[id] ?? (type.fixedGear ? 'highwing' : 'lowwing'), engines = TWIN_ENGINE_TYPES.includes(id) ? 2 : 1;
  const retractable = !type.fixedGear, flapsFitted = !type.noFlaps;
  // The panel is centred on the aircraft; a single-seat bubble puts the pilot's gauges nearer the centre.
  const C = style === 'bubble' ? 0.3 : -(type.cockpitOffset?.[0] ?? 0);
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  const charcoal = new THREE.MeshStandardMaterial({ color: colors.panel, roughness: 0.82, metalness: 0.08 });
  const cabin = new THREE.MeshStandardMaterial({ color: '#23282c', roughness: 0.75, metalness: 0.1 });
  const leather = new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: '#4c555a', roughness: 0.35, metalness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.6, metalness: 0.2 });
  const grip = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.95 });
  const redKnob = new THREE.MeshStandardMaterial({ color: '#b8362a', roughness: 0.5 });
  const whiteKnob = new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.25, metalness: 0.9 });
  function part(geometry, material, parent, name) {
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh;
  }
  function tube(points, radius, material, parent = root, name) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return part(new THREE.TubeGeometry(curve, 24, radius, 8, false), material, parent, name);
  }

  // Cabin, by style: a high wing's door posts, roof beam, struts and wing root; a low wing's posts and roof; or a
  // single-seat bubble with one canopy hoop and low sills. Everything sits about the aircraft's centreline C.
  if (style === 'bubble') {
    tube([[C - 1.45, -1.0, -1.75], [C - 1.3, 0.4, -2.05], [C - 0.8, 1.35, -2.25], [C, 1.7, -2.3], [C + 0.8, 1.35, -2.25], [C + 1.3, 0.4, -2.05], [C + 1.45, -1.0, -1.75]], 0.035, cabin, root, 'canopy hoop');
    for (const side of [-1, 1]) tube([[C + side * 1.42, -0.95, -1.75], [C + side * 1.48, -0.95, -1.4], [C + side * 1.5, -0.98, -1.05]], 0.045, cabin, root, 'canopy sill');
  } else {
    for (const side of [-1, 1]) {
      tube([[C + side * 1.58, -1.3, -1.45], [C + side * 1.5, -0.3, -1.85], [C + side * 1.36, 0.7, -2.15], [C + side * 1.22, 1.42, -2.3]], 0.05, cabin, root, 'door post');
      tube([[C + side * 1.6, -0.95, -1.4], [C + side * 1.62, -0.98, -1.2], [C + side * 1.64, -1.02, -1.06]], 0.045, cabin, root, 'window sill');
      if (style === 'highwing') tube([[C + side * 1.66, -0.9, -1.35], [C + side * 2.3, 0.1, -1.2], [C + side * 3.1, 1.3, -1.06]], 0.035, trim, root, 'wing strut');
      const visor = part(new THREE.BoxGeometry(0.62, 0.02, 0.22), leather, root, 'sun visor'); visor.position.set(C + side * 0.72, 1.36, -2.12); visor.rotation.x = 0.25;
    }
    tube([[C - 1.25, 1.42, -2.3], [C - 0.6, 1.5, -2.33], [C, 1.52, -2.34], [C + 0.6, 1.5, -2.33], [C + 1.25, 1.42, -2.3]], 0.06, cabin, root, 'roof beam');
    if (style === 'highwing') { const wingRoot = part(new THREE.BoxGeometry(3.4, 0.06, 1.2), cabin, root, 'wing root'); wingRoot.position.set(C, 1.58, -1.75); }
  }
  // Windscreen glass between the posts (or under the hoop), raked back, with a wiper each side on cabin types.
  const glass = style === 'bubble'
    ? addCockpitGlass(root, { width: 2.8, topWidth: 1.4, height: 2.5, y: -0.34, z: -1.84, tilt: -0.32, centre: C }, [])
    : addCockpitGlass(root, { width: 3.0, topWidth: 2.4, height: 1.78, y: -0.34, z: -1.88, tilt: -0.22, centre: C }, [{ x: -0.78, length: 0.72, rest: 0.12 }, { x: 0.78, length: 0.72, rest: 0.12 }]);
  // What the pilot sees of the aircraft itself: the cowling and propeller ahead, the wing and its surfaces beside.
  const exterior = addCockpitExterior(root, { kind: 'dial', style, engines, prop: PROP_TYPES.includes(id), C });
  // The panel: a tilted group whose local origin is the centre of the panel's top edge, with the face at z = 0.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(P.x + C, P.y, P.z); panel.rotation.x = P.tilt; root.add(panel);
  // The cabin around the seat (doors, windows, bench, headliner, floor, the right seat) and the panel's placards and screws.
  addCabinInterior(root, exterior.group, { style, C, panel, registration: type.registration, name: type.name });
  const shape = new THREE.Shape();
  shape.moveTo(-1.54, -1.18); shape.lineTo(-1.54, -0.08); shape.quadraticCurveTo(-1.54, 0, -1.46, 0);
  shape.lineTo(1.46, 0); shape.quadraticCurveTo(1.54, 0, 1.54, -0.08); shape.lineTo(1.54, -1.18); shape.closePath();
  const shell = part(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 }), charcoal, panel, 'panel shell');
  shell.position.z = -0.172;
  const glare = part(new THREE.BoxGeometry(3.2, 0.05, 0.34), leather, panel, 'glareshield'); glare.position.set(0, 0.025, -0.06);
  const lip = part(new THREE.BoxGeometry(3.2, 0.03, 0.05), trim, panel, 'glareshield lip'); lip.position.set(0, 0.015, 0.12);
  const pedestal = part(new THREE.BoxGeometry(0.46, 0.5, 0.5), charcoal, panel, 'pedestal'); pedestal.position.set(0.05, -1.42, 0.2);

  // Magnetic compass on the glareshield centre.
  const compass = new THREE.Group(); compass.name = 'compass'; compass.position.set(0, 0.15, -0.04); panel.add(compass);
  part(new THREE.BoxGeometry(0.27, 0.17, 0.12), black, compass, 'compass housing');
  part(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), trim, compass, 'compass stem').position.y = -0.11;

  // Six-pack bezels: a raised ring per instrument gives the flat canvas face depth.
  const six = [[-1.08, -0.25], [-0.74, -0.25], [-0.40, -0.25], [-1.08, -0.59], [-0.74, -0.59], [-0.40, -0.59]];
  const bezelGeometry = new THREE.TorusGeometry(0.148, 0.011, 8, 40);
  for (const [x, y] of six) part(bezelGeometry, black, panel, 'bezel').position.set(x, y, 0.008);
  part(bezelGeometry, black, panel, 'bezel').position.set(0.72, -0.25, 0.008);

  // Yoke: shaft through the panel, hub and two ram's horns. Turns with roll, slides with pitch.
  // The yoke's shaft leaves the lower panel angled up toward the pilot, as a Cessna's does, so the horns rise to the lower gauges.
  const yokeMount = new THREE.Group(); yokeMount.name = 'yoke mount'; yokeMount.position.set(-0.74, -0.8, 0); yokeMount.rotation.x = -0.28; panel.add(yokeMount);
  const yoke = new THREE.Group(); yoke.name = 'yoke'; yokeMount.add(yoke);
  const shaft = part(new THREE.CylinderGeometry(0.024, 0.024, 0.52, 10), chrome, yoke, 'yoke shaft'); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.22;
  part(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), black, yoke, 'yoke boot').rotation.x = Math.PI / 2;
  const wheel = new THREE.Group(); wheel.name = 'yoke wheel'; wheel.position.z = 0.48; yoke.add(wheel);
  part(new THREE.BoxGeometry(0.11, 0.09, 0.05), black, wheel, 'yoke hub');
  for (const side of [-1, 1]) {
    tube([[side * 0.05, 0, 0], [side * 0.14, 0.015, 0], [side * 0.22, 0.09, 0.005], [side * 0.22, 0.21, 0.01], [side * 0.17, 0.28, 0.012]], 0.017, grip, wheel, 'yoke horn');
    part(new THREE.BoxGeometry(0.018, 0.012, 0.012), redKnob, wheel, 'yoke switch').position.set(side * 0.22, 0.23, 0.024);
  }

  // Throttle (black, moves with power), mixture (red) and carburettor heat (white) push-pull knobs.
  const knobs = new THREE.Group(); knobs.name = 'knobs'; knobs.position.set(0.02, -0.92, 0); panel.add(knobs);
  function pushPull(x, material, name) {
    const g = new THREE.Group(); g.name = name; g.position.x = x; knobs.add(g);
    const rod = part(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chrome, g, `${name} rod`); rod.rotation.x = Math.PI / 2; rod.position.z = 0.08;
    const head = part(new THREE.CylinderGeometry(0.03, 0.026, 0.045, 14), material, g, `${name} knob`); head.rotation.x = Math.PI / 2; head.position.z = 0.17;
    part(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), trim, g, `${name} collar`).rotation.x = Math.PI / 2;
    return g;
  }
  const throttles = [pushPull(-0.09, black, 'throttle')];
  if (engines === 2) { throttles.push(pushPull(-0.02, black, 'throttle')); pushPull(0.06, redKnob, 'mixture'); pushPull(0.13, redKnob, 'mixture').position.z = -0.01; pushPull(0.21, whiteKnob, 'carb heat'); }
  else { pushPull(0.03, redKnob, 'mixture').position.z = -0.01; pushPull(0.15, whiteKnob, 'carb heat'); }

  // Flap lever (right of the pedestal), trim wheel in the pedestal, master/avionics/light rockers and the ignition key.
  const flapLever = new THREE.Group(); flapLever.name = 'flap lever'; flapLever.position.set(0.56, -1.0, 0.04); panel.add(flapLever);
  const flapArm = part(new THREE.BoxGeometry(0.016, 0.2, 0.016), chrome, flapLever, 'flap arm'); flapArm.position.y = 0.1;
  part(new THREE.BoxGeometry(0.04, 0.05, 0.03), whiteKnob, flapLever, 'flap knob').position.y = 0.2;
  if (flapsFitted) part(new THREE.BoxGeometry(0.05, 0.26, 0.015), black, panel, 'flap gate').position.set(0.56, -0.9, 0.02); else flapLever.visible = false;
  // Retractable types get a gear lever with a wheel-shaped knob beside the flap lever.
  const gearLever = new THREE.Group(); gearLever.name = 'gear lever'; gearLever.position.set(0.82, -0.98, 0.03); gearLever.visible = retractable; panel.add(gearLever);
  part(new THREE.BoxGeometry(0.014, 0.12, 0.014), chrome, gearLever, 'gear arm').position.y = 0.06;
  const gearKnob = part(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 14), whiteKnob, gearLever, 'gear knob'); gearKnob.rotation.x = Math.PI / 2; gearKnob.position.y = 0.13;
  if (retractable) part(new THREE.BoxGeometry(0.05, 0.2, 0.012), black, panel, 'gear gate').position.set(0.82, -0.9, 0.008);
  const trimWheel = part(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 28), grip, panel, 'trim wheel');
  trimWheel.rotation.z = Math.PI / 2; trimWheel.position.set(-0.08, -1.26, 0.38);
  for (const [i, m] of [redKnob, redKnob, whiteKnob, whiteKnob, whiteKnob, whiteKnob].entries()) {
    const rocker = part(new THREE.BoxGeometry(0.03, 0.05, 0.02), m, panel, 'rocker switch'); rocker.position.set(-1.36 + i * 0.065, -0.98, 0.01);
    rocker.rotation.x = i < 4 ? -0.3 : 0.3;
  }
  const ignition = part(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), trim, panel, 'ignition'); ignition.rotation.x = Math.PI / 2; ignition.position.set(-1.42, -0.86, 0.01);
  const key = part(new THREE.BoxGeometry(0.008, 0.045, 0.012), chrome, panel, 'ignition key'); key.position.set(-1.42, -0.86, 0.03); key.rotation.z = -0.9;

  // Rudder pedals, under the panel: each slides forward with yaw and tilts with the brakes.
  const pedals = new THREE.Group(); pedals.name = 'pedals'; pedals.position.set(-0.74, -1.62, 0.18); panel.add(pedals);
  const pedalPair = [];
  for (const side of [-1, 1]) {
    const pedal = new THREE.Group(); pedal.name = side < 0 ? 'left pedal' : 'right pedal'; pedal.position.x = side * 0.18; pedals.add(pedal);
    part(new THREE.BoxGeometry(0.11, 0.17, 0.02), black, pedal, 'pedal plate').rotation.x = -0.5;
    const arm = part(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6), trim, pedal, 'pedal arm'); arm.position.set(0, 0.1, -0.1); arm.rotation.x = 0.6;
    pedalPair.push(pedal);
  }

  // Canvas faces: pilot's six-pack, engine cluster with annunciators, the avionics stack and the compass card.
  // The pilot: left hand on the yoke's left horn, right hand on the throttle, forearms from below the view.
  const pilot = addPilotHands(root, [
    { parent: wheel, position: [-0.2, 0.2, 0.03], rotation: [-Math.PI / 2, 0, Math.PI / 2], elbow: [C - 1.0, -1.05, -1.06], mirror: -1, name: 'pilot left hand' },
    { parent: throttles[0], position: [0, 0, 0.21], rotation: [0, Math.PI, 0], elbow: [C - 0.45, -1.1, -1.06], name: 'pilot right hand' },
  ], { skin: '#d4a57c', sleeve: '#e9ecef' });
  const faces = {}, map = new MovingMap({ samples: 40 });
  const screens = {
    sixpack: { width: tile * 3, height: tile * 2, x: -0.74, y: -0.42, pixels: [768, 512] },
    engine: { width: tile * 2.6, height: tile * 2, x: 0.93, y: -0.42, pixels: [666, 512] },
    avionics: { width: 0.46, height: tile * 2, x: 0.02, y: -0.42, pixels: [236, 512] },
    compass: { width: 0.25, height: 0.095, x: 0, y: 0, pixels: [384, 146], parent: compass, z: 0.061 },
  };
  let layout = 'wide', currentState, currentInputs, currentExtras, lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens;
  // The resting head looks a little down over the glareshield, as a pilot's does, so the whole six-pack is in view.
  root.userData.eyePitch = TRAINER_EYE_PITCH;
  root.userData.fit = aspect => {
    const next = aspect < 1.2 ? 'narrow' : 'wide';
    panel.scale.x = clamp(aspect / 1.45, 0.5, 1);
    panel.position.y = aspect < 0.8 ? P.y + 0.1 : P.y;
    if (next !== layout) { layout = next; if (currentState) root.userData.update(currentState, currentInputs, currentExtras, true); }
  };
  root.userData.fit(16 / 9);

  function pose(readout, inputs) {
    const c = trainerControlPose(readout, inputs);
    wheel.rotation.z = c.yokeTurn; yoke.position.z = c.yokePull;
    for (const throttle of throttles) throttle.position.z = c.throttle;
    flapLever.rotation.x = c.flapLever; gearLever.rotation.x = c.gearLever;
    pedalPair[0].position.z = c.leftPedal; pedalPair[1].position.z = c.rightPedal;
    for (const pedal of pedalPair) pedal.rotation.x = c.brakeTilt;
    trimWheel.rotation.x = c.trimWheel;
    root.userData.pose = c;
  }
  // Night: post lights along the glareshield flood the panel and the gauges dim to a backlit glow.
  const lighting = addCockpitLighting(root, { posts: [-1.05, -0.3, 0.45, 1.15].map(x => [C + x, P.y + 0.035, P.z + 0.1]) });
  root.userData.update = (state, inputs, extras) => { currentState = state; currentInputs = inputs; currentExtras = extras; pose(trainerReadout(state, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), s.parent ?? panel, `${name} screen`);
    mesh.position.set(s.x, s.y, s.z ?? 0.004);
    faces[name] = { ctx, texture, canvas };
  }

  // Drawing helpers. Numbers use Barlow Condensed as the HUD does; labels use DM Sans.
  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) {
    ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
  }
  function screws(ctx, x, y, w, h) {
    for (const [sx, sy] of [[x + 12, y + 12], [x + w - 12, y + 12], [x + 12, y + h - 12], [x + w - 12, y + h - 12]]) {
      ctx.fillStyle = colors.screw; ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a1d1f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx - 3, sy - 1.5); ctx.lineTo(sx + 3, sy + 1.5); ctx.stroke();
    }
  }
  function panelBackground(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colors.panelLight); g.addColorStop(1, colors.panel);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function dialFace(ctx, cx, cy, r) {
    const ring = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r); ring.addColorStop(0, colors.faceRing); ring.addColorStop(1, colors.bezel);
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colors.face; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  function ticks(ctx, cx, cy, r, from, to, count, major, length, color = colors.white) {
    for (let i = 0; i <= count; i++) {
      const a = from + (to - from) * i / count, long = i % major === 0, len = long ? length : length * 0.55;
      ctx.strokeStyle = color; ctx.lineWidth = long ? 3 : 1.5; ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len)); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
    }
  }
  function arc(ctx, cx, cy, r, from, to, color, width = 7) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(cx, cy, r, from, to); ctx.stroke();
  }
  function needle(ctx, cx, cy, a, length, width = 4, color = colors.white, tail = 0.18) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-length * tail, -width); ctx.lineTo(length, -1); ctx.lineTo(length, 1); ctx.lineTo(-length * tail, width); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function hub(ctx, cx, cy, r = 7) { ctx.fillStyle = '#2d3135'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
  const deg = d => d * Math.PI / 180;
  // Sweep gauge: a value range mapped over an angular span starting from the 7 o'clock position.
  function sweep(cx, cy, r, value, min, max, start = deg(135), span = deg(270)) { return start + span * clamp((value - min) / (max - min), 0, 1); }

  function airspeed(ctx, cx, cy, r, v) {
    const max = type.speedScale ?? 160, stall = Math.round(num(type.flight?.stallSpeed, 25) * KT), top = Math.round(max * 0.78);
    const a = (val) => sweep(cx, cy, r, val, 0, max, deg(120), deg(300));
    dialFace(ctx, cx, cy, r);
    arc(ctx, cx, cy, r * 0.74, a(stall * 0.9), a(stall * 2.4), colors.white, 5);
    arc(ctx, cx, cy, r * 0.82, a(stall * 1.1), a(top), colors.green);
    arc(ctx, cx, cy, r * 0.82, a(top), a(max * 0.94), colors.yellow);
    arc(ctx, cx, cy, r * 0.82, a(max * 0.94), a(max * 0.96), colors.red, 9);
    ticks(ctx, cx, cy, r * 0.88, a(0), a(max), max / 10, 2, 14);
    for (let s = 20; s <= max; s += 20) { const t = a(s); text(ctx, s, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 18); }
    text(ctx, 'AIRSPEED', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false);
    text(ctx, 'KNOTS', cx, cy + r * 0.4, 11, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.airspeedKt), r * 0.8); hub(ctx, cx, cy);
  }
  function attitude(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    const R = r * 0.9, ppd = R / 32; // pixels per degree of pitch
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-v.bank); ctx.translate(0, v.pitch * 180 / Math.PI * ppd);
    ctx.fillStyle = colors.sky; ctx.fillRect(-3 * R, -4 * R, 6 * R, 4 * R);
    ctx.fillStyle = colors.earth; ctx.fillRect(-3 * R, 0, 6 * R, 4 * R);
    ctx.strokeStyle = colors.white; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-3 * R, 0); ctx.lineTo(3 * R, 0); ctx.stroke();
    for (const d of [-20, -15, -10, -5, 5, 10, 15, 20]) {
      const y = -d * ppd, half = d % 10 === 0 ? R * 0.3 : R * 0.15;
      ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
      if (d % 10 === 0) { text(ctx, Math.abs(d), -half - 12, y, 12); text(ctx, Math.abs(d), half + 12, y, 12); }
    }
    ctx.restore();
    // Bank scale, fixed to the case, with a sky pointer that turns with the horizon.
    ctx.save(); ctx.translate(cx, cy);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const a = deg(d - 90), len = d === 0 ? 14 : Math.abs(d) % 30 === 0 ? 11 : 7;
      ctx.strokeStyle = colors.white; ctx.lineWidth = d === 0 ? 3 : 2; ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (R - len), Math.sin(a) * (R - len)); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.stroke();
    }
    ctx.rotate(-v.bank); ctx.fillStyle = colors.white; ctx.beginPath(); ctx.moveTo(0, -R + 16); ctx.lineTo(-7, -R + 30); ctx.lineTo(7, -R + 30); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = colors.orange; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(cx - R * 0.6, cy); ctx.lineTo(cx - R * 0.22, cy); ctx.lineTo(cx - R * 0.1, cy + 10); ctx.lineTo(cx, cy); ctx.lineTo(cx + R * 0.1, cy + 10); ctx.lineTo(cx + R * 0.22, cy); ctx.lineTo(cx + R * 0.6, cy); ctx.stroke();
    ctx.fillStyle = colors.orange; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  function altimeter(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    ticks(ctx, cx, cy, r * 0.88, deg(-90), deg(270), 50, 5, 14);
    for (let i = 0; i < 10; i++) { const t = deg(-90 + i * 36); text(ctx, i, cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 20); }
    text(ctx, 'ALTITUDE', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false);
    text(ctx, 'FEET', cx, cy + r * 0.26, 11, colors.muted, 'center', 500, false);
    ctx.fillStyle = '#111'; ctx.fillRect(cx + r * 0.3, cy - 9, 40, 18); ctx.strokeStyle = colors.muted; ctx.lineWidth = 1; ctx.strokeRect(cx + r * 0.3, cy - 9, 40, 18);
    text(ctx, '29.92', cx + r * 0.3 + 20, cy, 13);
    const ft = Math.max(0, v.altitudeFt);
    needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 10000) % 1), r * 0.5, 7);
    needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 1000) % 1), r * 0.62, 5);
    needle(ctx, cx, cy, deg(-90) + deg(360) * ((ft / 100) % 1), r * 0.84, 3);
    hub(ctx, cx, cy);
  }
  function turnCoordinator(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    for (const side of [-1, 1]) for (const level of [0, 1]) {
      const a = deg(side * (level ? 28 : 0)) + (side < 0 ? Math.PI : 0);
      ctx.strokeStyle = colors.white; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68); ctx.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84); ctx.stroke();
    }
    text(ctx, 'L', cx - r * 0.5, cy + r * 0.5, 13); text(ctx, 'R', cx + r * 0.5, cy + r * 0.5, 13);
    text(ctx, 'TURN COORDINATOR', cx, cy - r * 0.42, 10, colors.muted, 'center', 500, false);
    text(ctx, '2 MIN', cx, cy + r * 0.3, 10, colors.muted, 'center', 500, false);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(clamp(v.turn, -1.3, 1.3) * deg(28));
    ctx.fillStyle = colors.white; ctx.fillRect(-r * 0.62, -3, r * 1.24, 6); ctx.fillRect(-5, -16, 10, 20); ctx.fillRect(-14, -18, 28, 5);
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    // Inclinometer tube with the ball.
    const ty = cy + r * 0.64, tw = r * 0.7;
    ctx.fillStyle = '#1e2428'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, ty - 9, tw, 18, 9); ctx.fill();
    ctx.strokeStyle = colors.white; ctx.lineWidth = 2; for (const x of [-9, 9]) { ctx.beginPath(); ctx.moveTo(cx + x, ty - 9); ctx.lineTo(cx + x, ty + 9); ctx.stroke(); }
    ctx.fillStyle = '#0d0f10'; ctx.beginPath(); ctx.arc(cx + v.slip * tw * 0.38, ty, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = colors.muted; ctx.lineWidth = 1; ctx.stroke();
  }
  function headingIndicator(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-deg(v.headingDeg));
    for (let d = 0; d < 360; d += 5) {
      const a = deg(d - 90), long = d % 10 === 0, len = d % 30 === 0 ? 16 : long ? 11 : 6;
      ctx.strokeStyle = colors.white; ctx.lineWidth = long ? 2 : 1; ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.86 - len), Math.sin(a) * (r * 0.86 - len)); ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); ctx.stroke();
      if (d % 30 === 0) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10);
        ctx.save(); ctx.translate(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56); ctx.rotate(deg(d)); text(ctx, label, 0, 0, d % 90 === 0 ? 22 : 16); ctx.restore();
      }
    }
    if (v.selectedHeading !== null) {
      ctx.save(); ctx.rotate(deg(v.selectedHeading)); ctx.fillStyle = colors.orange; ctx.beginPath();
      ctx.moveTo(-9, -r * 0.9); ctx.lineTo(9, -r * 0.9); ctx.lineTo(9, -r * 0.82); ctx.lineTo(0, -r * 0.77); ctx.lineTo(-9, -r * 0.82); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = colors.orange; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.92); ctx.lineTo(cx, cy - r * 0.72); ctx.stroke();
    ctx.strokeStyle = colors.white; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 2); ctx.lineTo(cx, cy - 14); ctx.lineTo(cx + 24, cy + 2); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 20); ctx.moveTo(cx - 10, cy + 20); ctx.lineTo(cx + 10, cy + 20); ctx.stroke();
    text(ctx, 'HDG', cx, cy + r * 0.4, 11, colors.muted, 'center', 500, false);
  }
  function verticalSpeed(ctx, cx, cy, r, v) {
    dialFace(ctx, cx, cy, r);
    const a = fpm => Math.PI + deg(85) * clamp(fpm / 1000, -2, 2);
    ticks(ctx, cx, cy, r * 0.88, a(-2000), a(2000), 40, 5, 14);
    for (const f of [-20, -15, -10, -5, 0, 5, 10, 15, 20]) { const t = a(f * 100); text(ctx, Math.abs(f), cx + Math.cos(t) * r * 0.62, cy + Math.sin(t) * r * 0.62, 18); }
    text(ctx, 'VERTICAL SPEED', cx, cy - r * 0.36, 10, colors.muted, 'center', 500, false);
    text(ctx, '100 FT/MIN', cx, cy + r * 0.36, 10, colors.muted, 'center', 500, false);
    text(ctx, 'UP', cx + r * 0.28, cy - r * 0.18, 11, colors.muted, 'center', 500, false); text(ctx, 'DOWN', cx + r * 0.28, cy + r * 0.18, 11, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, a(v.verticalFpm), r * 0.8); hub(ctx, cx, cy);
  }
  function tachometer(ctx, cx, cy, r, v) {
    const a = rpm => sweep(cx, cy, r, rpm, 0, 3000, deg(135), deg(270));
    dialFace(ctx, cx, cy, r);
    arc(ctx, cx, cy, r * 0.82, a(2000), a(2700), colors.green);
    arc(ctx, cx, cy, r * 0.82, a(2680), a(2720), colors.red, 9);
    ticks(ctx, cx, cy, r * 0.88, a(0), a(3000), 30, 5, 14);
    for (let k = 0; k <= 30; k += 5) { const t = a(k * 100); text(ctx, k, cx + Math.cos(t) * r * 0.6, cy + Math.sin(t) * r * 0.6, 18); }
    text(ctx, 'RPM', cx, cy - r * 0.34, 12, colors.muted, 'center', 500, false);
    text(ctx, '×100', cx, cy + r * 0.3, 11, colors.muted, 'center', 500, false);
    text(ctx, String(Math.round(v.rpm)).padStart(4, '0'), cx, cy + r * 0.5, 16, colors.ink);
    if (engines === 2) { needle(ctx, cx, cy, a(v.rpm * 0.985), r * 0.72, 4, colors.yellow); text(ctx, 'L', cx - 20, cy + r * 0.62, 11, colors.white); text(ctx, 'R', cx + 20, cy + r * 0.62, 11, colors.yellow); }
    needle(ctx, cx, cy, a(v.rpm), r * 0.8); hub(ctx, cx, cy);
  }
  function smallGauge(ctx, cx, cy, r, label, value, bands) {
    dialFace(ctx, cx, cy, r);
    for (const [from, to, color] of bands) arc(ctx, cx, cy, r * 0.78, sweep(0, 0, 0, from, 0, 1, deg(150), deg(240)), sweep(0, 0, 0, to, 0, 1, deg(150), deg(240)), color, 5);
    ticks(ctx, cx, cy, r * 0.86, deg(150), deg(390), 8, 4, 9);
    text(ctx, label, cx, cy + r * 0.42, 10, colors.muted, 'center', 500, false);
    needle(ctx, cx, cy, sweep(0, 0, 0, value, 0, 1, deg(150), deg(240)), r * 0.72, 3); hub(ctx, cx, cy, 4);
  }
  function annunciator(ctx, x, y, w, h, label, on, color) {
    ctx.fillStyle = on ? color : colors.dim; ctx.beginPath(); ctx.roundRect(x, y, w, h, 3); ctx.fill();
    text(ctx, label, x + w / 2, y + h / 2, 13, on ? '#0b0d0f' : '#5c6468', 'center', 600, false);
  }

  function drawSixpack(v) {
    const { ctx, canvas } = faces.sixpack, t = 256, r = 112;
    panelBackground(ctx, canvas.width, canvas.height);
    const cells = [airspeed, attitude, altimeter, turnCoordinator, headingIndicator, verticalSpeed];
    cells.forEach((draw, i) => { const cx = (i % 3) * t + t / 2, cy = Math.floor(i / 3) * t + t / 2; screws(ctx, cx - t / 2, cy - t / 2, t, t); draw(ctx, cx, cy, r, v); });
  }
  function drawEngine(v) {
    const { ctx, canvas } = faces.engine, t = 256;
    panelBackground(ctx, canvas.width, canvas.height);
    screws(ctx, 0, 0, t, t); tachometer(ctx, t / 2, t / 2, 112, v);
    // Annunciator panel beside the tachometer.
    const ax = t + 24, aw = canvas.width - ax - 20;
    ctx.fillStyle = '#121517'; ctx.beginPath(); ctx.roundRect(ax, 24, aw, 208, 6); ctx.fill(); screws(ctx, ax, 24, aw, 208);
    const lamps = [
      ['STALL', v.stalled, colors.red], ['LOW RPM', v.lowRpm, colors.yellow],
      ['ASSIST', v.assist, colors.lit], ['HDG HOLD', v.headingHold, colors.lit],
      ['BRAKE', v.brake, colors.yellow], [flapsFitted ? `FLAPS ${v.flapsDeg}°` : 'NO FLAPS', flapsFitted && v.flapsDeg > 0, colors.white],
      retractable ? ['GEAR DOWN', v.gearDown, colors.green] : ['ON GROUND', v.grounded && !v.crashed, colors.white], ['CRASH', v.crashed, colors.red],
    ];
    lamps.forEach(([label, on, color], i) => annunciator(ctx, ax + 18 + (i % 2) * (aw / 2 - 12), 42 + Math.floor(i / 2) * 46, aw / 2 - 30, 34, label, on, color));
    // Engine cluster: fuel left/right, oil temperature and pressure, ammeter and suction.
    const warmth = clamp(v.rpm / 2700, 0, 1);
    const gauges = [
      ['FUEL L', v.fuel, [[0, 0.2, colors.red], [0.2, 1, colors.green]]], ['FUEL R', v.fuel * 0.96, [[0, 0.2, colors.red], [0.2, 1, colors.green]]],
      ['OIL °C', 0.3 + warmth * 0.35, [[0.25, 0.75, colors.green], [0.75, 1, colors.red]]], ['OIL PSI', 0.2 + warmth * 0.5, [[0, 0.2, colors.red], [0.3, 0.8, colors.green]]],
      ['AMPS', 0.5 + warmth * 0.12, [[0.45, 0.55, colors.green]]], ['SUCTION', 0.35 + warmth * 0.3, [[0.4, 0.7, colors.green]]],
    ];
    gauges.forEach(([label, value, bands], i) => smallGauge(ctx, 64 + i * 108, t + 128, 50, label, value, bands));
    screws(ctx, 0, t, canvas.width, t);
  }
  function drawAvionics(v) {
    const { ctx, canvas } = faces.avionics, w = canvas.width;
    panelBackground(ctx, w, canvas.height);
    const unit = (y, h, title) => { ctx.fillStyle = '#111416'; ctx.beginPath(); ctx.roundRect(10, y, w - 20, h, 5); ctx.fill(); screws(ctx, 10, y, w - 20, h); text(ctx, title, 24, y + 14, 10, colors.muted, 'left', 500, false); };
    const lcd = (x, y, bw, bh, lines) => {
      ctx.fillStyle = colors.lcdDark; ctx.fillRect(x, y, bw, bh);
      lines.forEach(([label, value], i) => { text(ctx, label, x + 6, y + 14 + i * 20, 10, colors.muted, 'left', 500, false); text(ctx, value, x + bw - 6, y + 14 + i * 20, 17, colors.lcd, 'right'); });
    };
    // The GPS: a moving map of terrain, airports, navaids and the destination at 5 NM, heading up, with the track line.
    unit(14, 212, 'GPS  ·  5 NM');
    const mx = 24, my = 32, mw = w - 48, mh = 150, cx = mx + mw / 2, cy = my + mh - 14;
    ctx.fillStyle = colors.lcdDark; ctx.fillRect(mx, my, mw, mh);
    ctx.save(); ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip();
    map.draw(ctx, { cx, cy, radius: mh - 20, rangeNm: 5, state: currentState, world: currentExtras?.world, nav: currentExtras?.nav, destination: currentExtras?.autopilot?.destination && currentState?.position ? { dx: currentExtras.autopilot.destination.x - currentState.position.x, dz: currentExtras.autopilot.destination.z - currentState.position.z, name: currentExtras.autopilot.destination.name } : null, text: (c, value, x, y, size, color, align) => text(c, value, x, y, size, color, align ?? 'center') });
    ctx.strokeStyle = colors.lcd; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, mh - 20, Math.PI, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = colors.lcd; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, my + 6); ctx.stroke();
    ctx.fillStyle = colors.lcd; ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 6, cy + 5); ctx.lineTo(cx, cy + 1); ctx.lineTo(cx - 6, cy + 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    lcd(24, 186, w - 48, 34, [['TRK ' + String(v.headingDeg).padStart(3, '0') + '°   GS ' + v.groundKt + ' KT', `${v.altitudeFt} FT`]]);
    unit(236, 84, 'COM / NAV'); lcd(24, 256, w - 48, 54, [['COM 1', '118.60'], ['NAV 1', currentExtras?.nav?.tuned ? `${currentExtras.nav.tuned}` : '110.30']]);
    unit(330, 60, 'XPDR'); lcd(24, 350, w - 48, 30, [['ALT', '7000']]);
    unit(400, 98, 'FLIGHT TIME'); lcd(24, 420, w - 48, 54, [['ELAPSED', `${String(v.minutes).padStart(2, '0')}:${String(v.seconds).padStart(2, '0')}`], ['MODE', v.crashed ? 'ENDED' : v.assist ? 'ASSIST' : 'MANUAL']]);
    text(ctx, `DIST ${v.nm.toFixed(1)} NM`, w - 24, 488, 11, colors.muted, 'right');
  }
  function drawCompass(v) {
    const { ctx, canvas } = faces.compass, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#0c1014'; ctx.fillRect(0, 0, w, h);
    const ppd = w / 90; // 90° visible across the card window
    ctx.save(); ctx.beginPath(); ctx.rect(8, 8, w - 16, h - 16); ctx.clip();
    for (let d = -60; d <= 420; d += 5) {
      const x = w / 2 + (d - v.headingDeg) * ppd; if (x < -20 || x > w + 20) continue;
      const long = d % 10 === 0; ctx.strokeStyle = colors.white; ctx.lineWidth = long ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, h - 12); ctx.lineTo(x, h - (long ? 40 : 28)); ctx.stroke();
      if (d % 30 === 0) { const n = ((d % 360) + 360) % 360; text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n / 10), x, 40, 34); }
    }
    ctx.restore();
    ctx.strokeStyle = colors.orange; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(w / 2, 8); ctx.lineTo(w / 2, h - 8); ctx.stroke();
    const glass = ctx.createLinearGradient(0, 0, 0, h); glass.addColorStop(0, 'rgba(255,255,255,0.14)'); glass.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = glass; ctx.fillRect(0, 0, w, h);
  }

  const painters = {
    sixpack: v => [v.airspeedKt, v.altitudeFt, v.verticalFpm, v.headingDeg, v.bank, v.pitch, v.turn, v.slip, v.selectedHeading],
    engine: v => [v.rpm, v.stalled, v.lowRpm, v.assist, v.headingHold, v.brake, v.flapsDeg, v.grounded, v.crashed, Math.round(v.fuel * 100)],
    avionics: v => [v.headingDeg, v.groundKt, v.altitudeFt, v.nm, v.minutes, v.seconds, v.assist, v.crashed, Math.round((currentState?.position?.x ?? 0) / 40), Math.round((currentState?.position?.z ?? 0) / 40), currentExtras?.nav?.tuned, currentExtras?.autopilot?.destination?.name],
    compass: v => [v.headingDeg],
  };
  const draw = { sixpack: drawSixpack, engine: drawEngine, avionics: drawAvionics, compass: drawCompass };
  root.userData.update = (state, inputs, extras, force = false) => {
    currentState = state; currentInputs = inputs; currentExtras = extras;
    const v = trainerReadout(state, type);
    pose(v, inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs);
    if (!root.visible && !force) return;
    // Needles sweep continuously in flight, so cap repaints at ~15 Hz on the wall clock; while the flight clock
    // stands still (paused, a dialog open) any changed value repaints at once so the one frame drawn is right.
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const moving = state.flightTime !== lastFlightTime; lastFlightTime = state.flightTime;
    if (moving && now - lastDraw < 66 && !force) return;
    let painted = false;
    for (const name of Object.keys(faces)) {
      const key = painters[name](v).join('|');
      if (key === keys[name] && !force) continue;
      keys[name] = key; draw[name](v); faces[name].texture.needsUpdate = true; painted = true;
    }
    if (painted) lastDraw = now;
  };
  return root;
}
