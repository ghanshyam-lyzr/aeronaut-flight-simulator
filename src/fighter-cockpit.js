import * as THREE from 'three';
import { aircraftType } from './fleet.js';
import { machNumber } from './hud-tapes.js';
import { addCockpitGlass } from './cockpit-glass.js';
import { addCockpitLighting } from './cockpit-lighting.js';
import { addPilotHands } from './pilot-hands.js';
import { addCockpitExterior } from './cockpit-exterior.js';
import { MovingMap } from './moving-map.js';

// A single-seat fighter cockpit from the pilot's seat: a head-up display on a combiner glass above the coaming,
// drawn from the flight state in HUD green (pitch ladder, flight-path marker, heading, speed, Mach, altitude,
// vertical speed, angle of attack, g, mode and warnings), two head-down displays and an up-front controller,
// lit annunciators, a centre stick, a left-console throttle with an afterburner detent, a gear handle and pedals,
// under a bubble canopy. Camera-local with the near plane at 1 m; the HUD's symbology is scaled so one degree on
// the combiner subtends one degree at the eye.

const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = (value, fallback = 0) => finite(value) ? value : fallback;
const FT = 3.28084, KT = 1.94384, FPM = 196.85, NM = 1852;
const deg = d => d * Math.PI / 180, toDeg = r => r * 180 / Math.PI;
const wrapDeg = d => ((d % 360) + 360) % 360;

/** The combiner: distance ahead of the eye, its size, and the symbology canvas (pixels per metre on the glass). */
export const FIGHTER_HUD = { z: -1.12, y: -0.25, width: 0.72, height: 0.54, tilt: -0.2, pixels: [720, 540] };
/** Pixels per degree of the HUD's symbology: one degree on the combiner subtends one degree at the eye. */
export const HUD_PX_PER_DEG = FIGHTER_HUD.pixels[0] / FIGHTER_HUD.width * Math.abs(FIGHTER_HUD.z) * Math.tan(deg(1));
/** Control travel: stick tilt (rad), throttle slide (m), gear handle swing (rad), pedal slide (m). */
export const FIGHTER_TRAVEL = { stick: 0.3, throttle: 0.36, gear: 0.5, pedal: 0.05 };

const scratch = { v: new THREE.Vector3(), q: new THREE.Quaternion() };

/** HUD and display values from the flight state and the snapshots; nothing here changes them. */
export function fighterReadout(state = {}, extras = {}, type = aircraftType('fighter')) {
  const sys = extras.systems ?? null, ap = extras.autopilot ?? null, engineOut = !!sys?.failures?.engine;
  const speed = num(state.airspeed ?? state.speed), altitude = num(state.position?.y), spool = clamp(num(state.spool), 0, 1);
  // The velocity vector in the airframe's frame gives the flight-path marker and the angle of attack.
  let fpmX = 0, fpmY = 0, aoa = 0;
  if (state.velocity?.isVector3 && state.quaternion?.isQuaternion && state.velocity.lengthSq() > 1) {
    scratch.v.copy(state.velocity).applyQuaternion(scratch.q.copy(state.quaternion).invert());
    if (scratch.v.z < -0.1) { fpmX = clamp(toDeg(Math.atan2(scratch.v.x, -scratch.v.z)), -12, 12); fpmY = clamp(toDeg(Math.atan2(scratch.v.y, -scratch.v.z)), -12, 12); aoa = clamp(-fpmY, -10, 30); }
  }
  const fuel = sys ? clamp(num(sys.fuel, 1), 0, 1) : 1, afterburner = !!state.afterburner && !engineOut;
  const messages = [];
  if (state.crashed) messages.push('CRASHED');
  if (state.stalled) messages.push('STALL');
  if (engineOut) messages.push(sys.restarting ? `ENG RESTART ${Math.round(clamp(num(sys.restartProgress), 0, 1) * 100)}%` : 'ENGINE FAIL');
  if (fuel <= 0) messages.push('FUEL EMPTY'); else if (fuel < 0.2) messages.push('BINGO FUEL');
  if (!state.gearDown && !state.grounded && speed < 85 && num(state.verticalSpeed) < -2) messages.push('GEAR');
  if (aoa > 18 && !state.stalled) messages.push('AOA');
  let destination = null;
  if (ap?.destination && finite(state.position?.x) && finite(state.position?.z)) {
    const dx = ap.destination.x - state.position.x, dz = ap.destination.z - state.position.z;
    destination = { name: ap.destination.name || 'WPT', distanceNm: Math.hypot(dx, dz) / NM, bearing: Math.round(wrapDeg(toDeg(Math.atan2(dx, -dz)))) % 360, dx, dz };
  }
  return {
    airspeedKt: Math.round(clamp(speed * KT, 0, 1999)), mach: Math.round(machNumber(speed, altitude) * 100) / 100, groundKt: Math.round(num(state.speed) * KT),
    altitudeFt: Math.round(altitude * FT / 10) * 10, verticalFpm: Math.round(clamp(num(state.verticalSpeed) * FPM, -9000, 9000) / 50) * 50,
    heading: Math.round(wrapDeg(toDeg(num(state.heading)))) % 360, headingExact: wrapDeg(toDeg(num(state.heading))),
    bank: Math.round(num(state.bank) * 200) / 200, pitch: Math.round(num(state.pitch) * 200) / 200,
    fpmX: Math.round(fpmX * 4) / 4, fpmY: Math.round(fpmY * 4) / 4, aoa: Math.round(aoa * 2) / 2, gForce: Math.round(num(state.gForce, 1) * 10) / 10,
    rpm: Math.round((engineOut ? spool * 0.3 : 0.62 + spool * 0.38) * 100), egt: engineOut ? 150 : Math.round(420 + spool * 380 + (afterburner ? 160 : 0)),
    nozzle: Math.round((afterburner ? 0.9 : 0.25 + spool * 0.35) * 100), fuelFlow: engineOut ? 0 : Math.round(400 + spool * 2600 + (afterburner ? 6000 : 0)),
    fuel: Math.round(fuel * 100), throttle: Math.round(clamp(num(state.throttle), 0, 1) * 100), afterburner,
    gearDown: !!state.gearDown, flapsDeg: [0, 1, 2].includes(state.flaps) ? state.flaps * 15 : 0,
    stalled: !!state.stalled, crashed: !!state.crashed, grounded: !!state.grounded, engineOut, assist: !!state.autopilot, headingHold: !!state.headingHold,
    minutes: Math.floor(num(state.flightTime) / 60), seconds: Math.floor(num(state.flightTime) % 60),
    destination, messages, stallKt: Math.round(num(type.flight?.stallSpeed, 56) * KT), vrefKt: Math.round(num(type.landing?.speed, 70) * KT),
  };
}

/** Where the stick, throttle, gear handle and pedals sit for a readout and the pilot's inputs. */
export function fighterControlPose(readout, inputs = {}) {
  const t = FIGHTER_TRAVEL;
  return {
    stickPitch: clamp(num(inputs.pitch), -1, 1) * t.stick, stickRoll: -clamp(num(inputs.roll), -1, 1) * t.stick,
    throttle: -readout.throttle / 100 * t.throttle, gear: readout.gearDown ? t.gear : 0,
    leftPedal: -clamp(num(inputs.yaw), -1, 1) * t.pedal, rightPedal: clamp(num(inputs.yaw), -1, 1) * t.pedal,
  };
}

const colors = { hud: '#7dff6a', hudDim: 'rgba(125, 255, 106, 0.55)', panel: '#1b1f22', panelLight: '#252a2e', screen: '#05070a', ink: '#f2f1ea', muted: '#8f989c', dim: '#3a4247', green: '#4ee07a', amber: '#ffb545', red: '#ff4b3a', white: '#fbfaf5', magenta: '#ff5ddc', cyan: '#5ad7ff' };

/** The fighter deck for 'fighter' (Arolla F7) and 'interceptor' (Taris F12). */
export function createFighterCockpit(id = 'fighter') {
  const type = aircraftType(id), H = FIGHTER_HUD;
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  root.userData.eyePitch = -0.08;
  const charcoal = new THREE.MeshStandardMaterial({ color: colors.panel, roughness: 0.82, metalness: 0.1 });
  const frame = new THREE.MeshStandardMaterial({ color: '#1e2327', roughness: 0.6, metalness: 0.2 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0d0f', roughness: 0.55, metalness: 0.25 });
  const grip = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: '#4c555a', roughness: 0.35, metalness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9ced1', roughness: 0.25, metalness: 0.9 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#e0b422', roughness: 0.6 });
  const redKnob = new THREE.MeshStandardMaterial({ color: '#b8362a', roughness: 0.5 });
  const lamp = (color) => new THREE.MeshStandardMaterial({ color: '#23282c', emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.6 });
  function part(geometry, material, parent, name) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; if (name) mesh.name = name; parent.add(mesh); return mesh; }
  function tube(points, radius, material, parent = root, name) { const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); return part(new THREE.TubeGeometry(curve, 28, radius, 8, false), material, parent, name); }

  // Bubble canopy: one bow ahead of the pilot and low sills; the glass is raked back over the pilot's head.
  tube([[-1.35, -0.95, -1.72], [-1.2, 0.3, -2.0], [-0.7, 1.3, -2.15], [0, 1.65, -2.2], [0.7, 1.3, -2.15], [1.2, 0.3, -2.0], [1.35, -0.95, -1.72]], 0.032, frame, root, 'canopy bow');
  for (const side of [-1, 1]) { tube([[side * 1.36, -0.92, -1.72], [side * 1.42, -0.92, -1.4], [side * 1.46, -0.95, -1.05]], 0.045, frame, root, 'canopy sill'); }
  const glass = addCockpitGlass(root, { width: 2.7, topWidth: 1.2, height: 2.6, y: -0.5, z: -1.7, tilt: -0.36 }, []);
  const exterior = addCockpitExterior(root, { kind: 'fighter' });

  // Coaming and the main panel, with the HUD's combiner on a frame above the coaming.
  const panel = new THREE.Group(); panel.name = 'panel'; panel.position.set(0, -0.4, -1.72); panel.rotation.x = -0.1; root.add(panel);
  const shape = new THREE.Shape(); shape.moveTo(-0.78, -1.05); shape.lineTo(-0.78, -0.06); shape.quadraticCurveTo(-0.78, 0, -0.72, 0); shape.lineTo(0.72, 0); shape.quadraticCurveTo(0.78, 0, 0.78, -0.06); shape.lineTo(0.78, -1.05); shape.closePath();
  part(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }), charcoal, panel, 'panel shell').position.z = -0.17;
  part(new THREE.BoxGeometry(1.6, 0.05, 0.42), black, panel, 'coaming').position.set(0, 0.025, -0.1);
  for (const side of [-1, 1]) { const console = part(new THREE.BoxGeometry(0.34, 0.08, 0.9), charcoal, root, 'side console'); console.position.set(side * 0.62, -1.3, -1.5); }
  const hud = new THREE.Group(); hud.name = 'hud'; hud.position.set(0, H.y, H.z); hud.rotation.x = H.tilt; root.add(hud);
  part(new THREE.PlaneGeometry(H.width, H.height), new THREE.MeshBasicMaterial({ color: '#6fa08a', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }), hud, 'hud combiner').position.set(0, H.height / 2, 0);
  part(new THREE.BoxGeometry(H.width + 0.04, 0.02, 0.02), trim, hud, 'combiner frame').position.set(0, H.height + 0.01, 0);
  for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.02, H.height + 0.02, 0.02), trim, hud, 'combiner post').position.set(side * (H.width / 2 + 0.01), H.height / 2, 0);
  part(new THREE.BoxGeometry(0.34, 0.06, 0.2), black, hud, 'hud projector').position.set(0, -0.03, -0.14);

  // Lit annunciators across the top of the panel.
  const lamps = {};
  for (const [i, [name, color]] of [['MASTER CAUTION', colors.amber], ['AB', '#ffd84a'], ['GEAR', colors.green], ['STALL', colors.red]].entries()) {
    const material = lamp(color), box = part(new THREE.BoxGeometry(0.16, 0.045, 0.015), material, panel, `lamp ${name}`); box.position.set(-0.3 + i * 0.2, -0.08, 0.012); lamps[name] = material;
  }
  // Centre stick with a grip and trigger; left-console throttle on a slot; gear handle; pedals; ejection handle.
  const stick = new THREE.Group(); stick.name = 'stick'; stick.position.set(0, -1.95, -1.32); root.add(stick);
  part(new THREE.CylinderGeometry(0.016, 0.02, 0.6, 10), chrome, stick, 'stick shaft').position.y = 0.3;
  part(new THREE.CylinderGeometry(0.026, 0.03, 0.17, 12), grip, stick, 'stick grip').position.y = 0.67;
  part(new THREE.BoxGeometry(0.016, 0.012, 0.014), redKnob, stick, 'stick trigger').position.set(0, 0.7, 0.03);
  part(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 12), black, stick, 'stick boot').position.y = 0.02;
  const throttle = new THREE.Group(); throttle.name = 'throttle'; throttle.position.set(-0.62, -1.26, -1.2); root.add(throttle);
  part(new THREE.BoxGeometry(0.03, 0.16, 0.03), black, throttle, 'throttle post').position.y = 0.08;
  part(new THREE.BoxGeometry(0.07, 0.06, 0.1), grip, throttle, 'throttle grip').position.y = 0.19;
  const slot = part(new THREE.BoxGeometry(0.04, 0.5, 0.012), black, root, 'throttle slot'); slot.position.set(-0.62, -1.26, -1.38); slot.rotation.x = Math.PI / 2;
  const gear = new THREE.Group(); gear.name = 'gear handle'; gear.position.set(-0.68, -0.72, 0.02); panel.add(gear);
  part(new THREE.BoxGeometry(0.014, 0.11, 0.014), chrome, gear, 'gear arm').position.y = 0.055;
  const gearKnob = part(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 14), new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.6 }), gear, 'gear knob'); gearKnob.rotation.x = Math.PI / 2; gearKnob.position.y = 0.12;
  const pedals = [];
  for (const side of [-1, 1]) { const pedal = new THREE.Group(); pedal.name = side < 0 ? 'left pedal' : 'right pedal'; pedal.position.set(side * 0.2, -1.85, -1.6); root.add(pedal); part(new THREE.BoxGeometry(0.1, 0.16, 0.02), black, pedal, 'pedal plate').rotation.x = -0.5; pedals.push(pedal); }
  const handle = part(new THREE.TorusGeometry(0.06, 0.012, 8, 20), yellow, root, 'ejection handle'); handle.position.set(0, -1.75, -1.12); handle.rotation.x = Math.PI / 2;

  const pilot = addPilotHands(root, [
    { parent: stick, position: [0, 0.7, 0.02], rotation: [-Math.PI / 2, 0, 0], elbow: [0.3, -1.4, -1.06], name: 'pilot right hand' },
    { parent: throttle, position: [0, 0.21, 0.03], rotation: [-Math.PI / 2, 0, 0], elbow: [-0.6, -1.4, -1.06], mirror: -1, name: 'pilot left hand' },
  ], { skin: '#1a1c1e', sleeve: '#3c4a3a' });
  const faces = {}, map = new MovingMap({ samples: 48 });
  let currentState = null, currentExtras = null;
  const screens = {
    hud: { width: H.width, height: H.height, x: 0, y: H.height / 2, z: 0.003, pixels: H.pixels, parent: hud, additive: true },
    left: { width: 0.4, height: 0.4, x: -0.4, y: -0.42, pixels: [400, 400] },
    right: { width: 0.4, height: 0.4, x: 0.4, y: -0.42, pixels: [400, 400] },
    ufc: { width: 0.48, height: 0.12, x: 0, y: -0.26, pixels: [480, 120] },
    standby: { width: 0.2, height: 0.2, x: 0, y: -0.5, pixels: [200, 200] },
  };
  let lastDraw = -Infinity, lastFlightTime = null;
  const keys = {};
  root.userData.panel = panel; root.userData.screens = screens; root.userData.lamps = lamps;
  root.userData.fit = aspect => { panel.scale.x = clamp(aspect / 1.2, 0.6, 1); hud.scale.setScalar(clamp(aspect / 1.2, 0.7, 1)); panel.position.y = aspect < 0.8 ? -0.28 : -0.4; };
  root.userData.fit(16 / 9);
  function pose(readout, inputs) {
    const c = fighterControlPose(readout, inputs);
    stick.rotation.x = c.stickPitch; stick.rotation.z = c.stickRoll; throttle.position.z = -1.2 + c.throttle; gear.rotation.x = c.gear;
    pedals[0].position.z = -1.6 + c.leftPedal; pedals[1].position.z = -1.6 + c.rightPedal;
    lamps['MASTER CAUTION'].emissiveIntensity = readout.messages.some(m => m !== 'STALL') ? 1 : 0; lamps.AB.emissiveIntensity = readout.afterburner ? 1 : 0;
    lamps.GEAR.emissiveIntensity = readout.gearDown ? 1 : 0; lamps.STALL.emissiveIntensity = readout.stalled ? 1 : 0;
    root.userData.pose = c;
  }
  const lighting = addCockpitLighting(root, { posts: [[-0.55, -0.36, -1.66], [0.55, -0.36, -1.66]] });
  root.userData.update = (state, inputs, extras) => { pose(fighterReadout(state, extras ?? {}, type), inputs); glass.update(state, extras); lighting.update(extras); pilot.update(extras); exterior.update(state, inputs); };
  if (typeof document === 'undefined') return root;

  for (const [name, s] of Object.entries(screens)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = s.pixels;
    const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const material = s.additive ? new THREE.MeshBasicMaterial({ map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const mesh = part(new THREE.PlaneGeometry(s.width, s.height), material, s.parent ?? panel, `${name} screen`); mesh.position.set(s.x, s.y, s.z ?? 0.014); if (s.additive) mesh.renderOrder = 12;
    faces[name] = { ctx, texture, canvas };
  }
  function text(ctx, value, x, y, size = 14, color = colors.ink, align = 'center', weight = 500, numeric = true) {
    ctx.font = `${weight} ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
  }
  function line(ctx, x1, y1, x2, y2, color = colors.hud, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function hudBox(ctx, x, y, w, h) { ctx.strokeStyle = colors.hud; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); }

  // ----- Head-up display -----
  function drawHud(v) {
    // The symbology's centre is the boresight at eye level, so the ladder's horizon meets the real one.
    const { ctx, canvas } = faces.hud, w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2, ppd = HUD_PX_PER_DEG;
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = colors.hud; ctx.shadowBlur = 4;
    // Pitch ladder, rolled with the horizon and shifted by pitch; clipped to the combiner's middle.
    ctx.save(); ctx.beginPath(); ctx.rect(120, 70, w - 240, h - 140); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-v.bank); ctx.translate(0, toDeg(v.pitch) * ppd);
    line(ctx, -w, 0, -60, 0); line(ctx, 60, 0, w, 0);
    for (let d = -40; d <= 40; d += 5) {
      if (d === 0) continue;
      const y = -d * ppd, half = 80, dash = d < 0;
      ctx.setLineDash(dash ? [10, 7] : []);
      line(ctx, -half - 50, y, -50, y); line(ctx, 50, y, half + 50, y);
      ctx.setLineDash([]);
      line(ctx, -half - 50, y, -half - 50, y + (d > 0 ? 12 : -12)); line(ctx, half + 50, y, half + 50, y + (d > 0 ? 12 : -12));
      text(ctx, Math.abs(d), -half - 72, y, 22, colors.hud); text(ctx, Math.abs(d), half + 72, y, 22, colors.hud);
    }
    ctx.restore();
    // Boresight cross and the flight-path marker at the velocity vector.
    line(ctx, cx - 16, cy - 170, cx + 16, cy - 170); line(ctx, cx, cy - 186, cx, cy - 154);
    const fx = cx + v.fpmX * ppd, fy = cy - v.fpmY * ppd;
    ctx.strokeStyle = colors.hud; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fx, fy, 12, 0, Math.PI * 2); ctx.stroke();
    line(ctx, fx - 30, fy, fx - 12, fy, colors.hud, 3); line(ctx, fx + 12, fy, fx + 30, fy, colors.hud, 3); line(ctx, fx, fy - 12, fx, fy - 26, colors.hud, 3);
    // Heading tape across the top with a caret and the destination bearing.
    const ty = 34;
    ctx.save(); ctx.beginPath(); ctx.rect(cx - 180, 8, 360, 50); ctx.clip();
    for (let d = -30; d <= 30; d += 5) {
      const hd = Math.round((v.headingExact + d) / 5) * 5, x = cx + (hd - v.headingExact) * 6;
      line(ctx, x, ty + 10, x, ty + (hd % 10 === 0 ? 22 : 16));
      if (hd % 10 === 0) text(ctx, String(wrapDeg(hd) / 10 | 0).padStart(2, '0'), x, ty - 4, 20, colors.hud);
    }
    if (v.destination) { const dx = cx + ((((v.destination.bearing - v.headingExact) % 360) + 540) % 360 - 180) * 6; ctx.fillStyle = colors.hud; ctx.beginPath(); ctx.moveTo(dx - 6, ty + 26); ctx.lineTo(dx + 6, ty + 26); ctx.lineTo(dx, ty + 18); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    line(ctx, cx, ty + 24, cx - 7, ty + 36); line(ctx, cx, ty + 24, cx + 7, ty + 36);
    hudBox(ctx, cx - 32, ty + 38, 64, 28); text(ctx, String(v.heading).padStart(3, '0'), cx, ty + 52, 24, colors.hud, 'center', 600);
    // Airspeed, Mach and g on the left; altitude and vertical speed on the right; AoA and mode lines below.
    hudBox(ctx, 16, cy - 18, 92, 36); text(ctx, v.airspeedKt, 102, cy, 30, colors.hud, 'right', 600);
    text(ctx, `M ${v.mach.toFixed(2)}`, 18, cy + 42, 21, colors.hud, 'left'); text(ctx, `G ${v.gForce.toFixed(1)}`, 18, cy + 68, 21, colors.hud, 'left');
    text(ctx, `α ${v.aoa.toFixed(1)}`, 18, cy + 94, 21, colors.hud, 'left');
    hudBox(ctx, w - 124, cy - 18, 108, 36); text(ctx, v.altitudeFt, w - 22, cy, 30, colors.hud, 'right', 600);
    text(ctx, `${v.verticalFpm > 0 ? '+' : ''}${v.verticalFpm}`, w - 18, cy + 42, 21, colors.hud, 'right'); text(ctx, `FUEL ${v.fuel}%`, w - 18, cy + 68, 21, colors.hud, 'right');
    text(ctx, `RPM ${v.rpm}`, w - 18, cy + 94, 21, colors.hud, 'right');
    const mode = v.destination ? `NAV  ${v.destination.name}  ${v.destination.distanceNm.toFixed(1)} NM` : v.assist ? 'ASSIST' : 'NAV';
    text(ctx, mode, 18, h - 26, 21, colors.hud, 'left');
    text(ctx, `${v.gearDown ? 'GEAR ' : ''}${v.flapsDeg ? `FLAPS ${v.flapsDeg} ` : ''}${v.afterburner ? 'AB' : ''}`.trim(), w - 18, h - 26, 21, colors.hud, 'right');
    if (v.messages.length) { const label = v.messages[0]; hudBox(ctx, cx - 80, cy + 56, 160, 34); text(ctx, label, cx, cy + 73, 24, colors.hud, 'center', 700); }
    ctx.shadowBlur = 0;
  }
  // ----- Head-down displays -----
  function drawLeft(v) {
    const { ctx, canvas } = faces.left, w = canvas.width, h = canvas.height, cx = w / 2, cy = h * 0.62, R = 150;
    ctx.fillStyle = colors.screen; ctx.fillRect(0, 0, w, h);
    text(ctx, 'HSD', 12, 16, 13, colors.muted, 'left', 600, false); text(ctx, `GS ${v.groundKt}`, w - 12, 16, 13, colors.white, 'right');
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    map.draw(ctx, { cx, cy, radius: R, rangeNm: 10, state: currentState, world: currentExtras?.world, nav: currentExtras?.nav, destination: null, text: (c, value, x, y, size, color, align) => text(c, value, x, y, size, color, align ?? 'center') });
    ctx.restore();
    for (const r of [0.5, 1]) { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-deg(v.headingExact));
    for (let d = 0; d < 360; d += 10) { const a = deg(d - 90); line(ctx, Math.cos(a) * (R - (d % 30 ? 6 : 12)), Math.sin(a) * (R - (d % 30 ? 6 : 12)), Math.cos(a) * R, Math.sin(a) * R, colors.white, d % 30 ? 1 : 2); if (d % 90 === 0) { ctx.save(); ctx.translate(Math.cos(a) * (R - 26), Math.sin(a) * (R - 26)); ctx.rotate(deg(d)); text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d], 0, 0, 16, colors.white); ctx.restore(); } }
    if (v.destination) { const scale = R / 10, px = clamp(v.destination.dx / NM * scale, -R, R), py = clamp(v.destination.dz / NM * scale, -R, R); ctx.setLineDash([6, 5]); line(ctx, 0, 0, px, py, colors.magenta, 2); ctx.setLineDash([]); ctx.fillStyle = colors.magenta; ctx.beginPath(); ctx.moveTo(px, py - 9); ctx.lineTo(px + 9, py); ctx.lineTo(px, py + 9); ctx.lineTo(px - 9, py); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = colors.cyan; ctx.beginPath(); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx + 9, cy + 8); ctx.lineTo(cx, cy + 3); ctx.lineTo(cx - 9, cy + 8); ctx.closePath(); ctx.fill();
    text(ctx, `HDG ${String(v.heading).padStart(3, '0')}`, cx, 40, 16, colors.white);
    if (v.destination) text(ctx, `${v.destination.name}  ${String(v.destination.bearing).padStart(3, '0')}°  ${v.destination.distanceNm.toFixed(1)} NM`, cx, h - 16, 14, colors.magenta);
    else text(ctx, 'NO STEERPOINT', cx, h - 16, 13, colors.muted);
    text(ctx, '10 NM', 12, h - 16, 12, colors.muted, 'left');
  }
  function drawRight(v) {
    const { ctx, canvas } = faces.right, w = canvas.width, h = canvas.height;
    ctx.fillStyle = colors.screen; ctx.fillRect(0, 0, w, h);
    text(ctx, 'ENG', 12, 16, 13, colors.muted, 'left', 600, false); text(ctx, v.afterburner ? 'REHEAT' : v.engineOut ? 'ENGINE OUT' : 'MIL', w - 12, 16, 13, v.afterburner ? colors.amber : v.engineOut ? colors.red : colors.green, 'right', 600, false);
    const arc = (cx, cy, r, value, max, label, red = null) => {
      const a = val => deg(135) + deg(270) * clamp(val / max, 0, 1);
      ctx.strokeStyle = colors.dim; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, cy, r, a(0), a(max)); ctx.stroke();
      ctx.strokeStyle = value / max > 0.92 ? colors.amber : colors.green; ctx.beginPath(); ctx.arc(cx, cy, r, a(0), a(value)); ctx.stroke();
      if (red !== null) { ctx.strokeStyle = colors.red; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, r, a(red), a(max)); ctx.stroke(); }
      text(ctx, Math.round(value), cx, cy, 20, colors.white, 'center', 600); text(ctx, label, cx, cy + r + 16, 12, colors.muted, 'center', 500, false);
    };
    arc(100, 100, 50, v.rpm, 110, 'RPM %', 104); arc(300, 100, 50, v.egt, 1100, 'EGT °C', 1000);
    const bars = [['NOZZLE %', v.nozzle, 100], ['FUEL FLOW', v.fuelFlow, 10000], ['OIL PSI', 40 + v.rpm * 0.3, 100], ['HYD A', 2900 + v.rpm * 2, 3300], ['HYD B', 2900 + v.rpm * 2, 3300]];
    bars.forEach(([label, value, max], i) => { const y = 196 + i * 30; text(ctx, label, 16, y, 12, colors.muted, 'left', 500, false); ctx.fillStyle = colors.dim; ctx.fillRect(120, y - 6, 200, 12); ctx.fillStyle = colors.green; ctx.fillRect(120, y - 6, 200 * clamp(value / max, 0, 1), 12); text(ctx, Math.round(value), w - 16, y, 13, colors.white, 'right'); });
    text(ctx, 'FUEL', 16, 350, 12, colors.muted, 'left', 500, false); ctx.fillStyle = colors.dim; ctx.fillRect(120, 344, 200, 12); ctx.fillStyle = v.fuel < 20 ? colors.amber : colors.green; ctx.fillRect(120, 344, 200 * v.fuel / 100, 12); text(ctx, `${v.fuel}%`, w - 16, 350, 13, colors.white, 'right');
    if (v.messages.length) text(ctx, v.messages.join('  ·  '), w / 2, 380, 14, colors.amber, 'center', 600, false); else text(ctx, 'NO FAULTS', w / 2, 380, 13, colors.green, 'center', 500, false);
  }
  function drawUfc(v) {
    const { ctx, canvas } = faces.ufc, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#101416'; ctx.fillRect(0, 0, w, h);
    const cells = [['COM', '251.00'], ['NAV', v.destination ? v.destination.name : '----'], ['TCN', '037X'], ['IFF', '1200'], ['T', `${String(v.minutes).padStart(2, '0')}:${String(v.seconds).padStart(2, '0')}`]];
    cells.forEach(([label, value], i) => { const x = 10 + i * 94; ctx.fillStyle = '#1c2416'; ctx.fillRect(x, 14, 86, 54); text(ctx, label, x + 8, 28, 12, colors.muted, 'left', 500, false); text(ctx, value, x + 78, 52, 20, '#9bd15a', 'right'); });
    text(ctx, v.assist ? 'ASSIST' : v.headingHold ? 'HDG HOLD' : 'MANUAL', w - 12, 96, 13, colors.white, 'right', 500, false);
    text(ctx, type.registration, 12, 96, 13, colors.muted, 'left');
  }
  function drawStandby(v) {
    const { ctx, canvas } = faces.standby, w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#0c0e10'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.arc(w / 2, h / 2, 86, 0, Math.PI * 2); ctx.clip(); ctx.translate(w / 2, h / 2); ctx.rotate(-v.bank); ctx.translate(0, toDeg(v.pitch) * 2.6);
    ctx.fillStyle = '#4a7fb5'; ctx.fillRect(-300, -400, 600, 400); ctx.fillStyle = '#8c5a2b'; ctx.fillRect(-300, 0, 600, 400); line(ctx, -300, 0, 300, 0, colors.white, 2); ctx.restore();
    ctx.fillStyle = colors.amber; ctx.fillRect(w / 2 - 36, h / 2 - 2, 26, 4); ctx.fillRect(w / 2 + 10, h / 2 - 2, 26, 4); ctx.fillRect(w / 2 - 2, h / 2 - 2, 4, 4);
  }
  const painters = {
    hud: v => [v.airspeedKt, v.mach, v.altitudeFt, v.verticalFpm, v.heading, Math.round(v.headingExact), v.bank, v.pitch, v.fpmX, v.fpmY, v.aoa, v.gForce, v.fuel, v.rpm, v.assist, v.gearDown, v.flapsDeg, v.afterburner, v.messages.join(), v.destination && [v.destination.name, v.destination.bearing, v.destination.distanceNm.toFixed(1)]],
    left: v => [v.heading, Math.round(v.headingExact), v.groundKt, v.destination && [Math.round(v.destination.dx / 50), Math.round(v.destination.dz / 50), v.destination.name, v.destination.bearing, v.destination.distanceNm.toFixed(1)], Math.round((currentState?.position?.x ?? 0) / 60), Math.round((currentState?.position?.z ?? 0) / 60), Math.round((currentState?.position?.y ?? 0) / 40), currentExtras?.nav?.tuned],
    right: v => [v.rpm, v.egt, v.nozzle, v.fuelFlow, v.fuel, v.afterburner, v.engineOut, v.messages.join()],
    ufc: v => [v.minutes, v.seconds, v.assist, v.headingHold, v.destination?.name],
    standby: v => [v.bank, v.pitch],
  };
  const draw = { hud: drawHud, left: drawLeft, right: drawRight, ufc: drawUfc, standby: drawStandby };
  root.userData.update = (state, inputs, extras, force = false) => {
    currentState = state; currentExtras = extras;
    const v = fighterReadout(state, extras ?? {}, type);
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
