import { createAircraftPaint } from './aircraft-paint.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { createFleetAircraft, EXPANDED_AIRCRAFT } from './fleet-models.js';
import { createUtility, createUtilityCockpit } from './utility.js';
import { createBiplane, createBiplaneCockpit } from './biplane.js';
import { createCityliner, createCitylinerCockpit } from './cityliner.js';
import { create737 } from './airliner.js';
import { createCargo, createCargoCockpit } from './cargo.js';
import { createFighter } from './fighter.js';
import { createHelicopter } from './helicopter.js';
import { createLaretCockpit } from './laret-cockpit.js';
import { createFighterCockpit } from './fighter-cockpit.js';
import { createOpenCockpit } from './open-cockpit.js';
import { createAirshipCockpit } from './airship-cockpit.js';
import { aircraftType, FLEET } from './fleet.js';
import { createCanard, createCanardCockpit } from './canard.js';
import { createTransport, createTransportCockpit } from './transport.js';
import { createMotorglider, createMotorgliderCockpit } from './motorglider.js';
import { createRacer, createRacerCockpit } from './racer.js';
import { createPushpull, createPushpullCockpit } from './pushpull.js';
import { createTandem, createTandemCockpit } from './tandem.js';
import { createInterceptor } from './interceptor.js';
import { createGlassCockpit } from './glass-cockpit.js';
import { createTrainerCockpit } from './trainer-cockpit.js';
import { createUltralight } from './ultralight.js';
import { createGyro } from './gyro.js';
import { createMiraT2 } from './mira-t2.js';
import { createBrentaB6 } from './brenta-b6.js';
import { createSilexA3 } from './silex-a3.js';
import { createStraleW4 } from './strale-w4.js';
import { createAlcyonT5 } from './alcyon-t5.js';
import { createMerlaD4 } from './merla-d4.js';
import { createSarineC24 } from './sarine-c24.js';
import { createSylphS15 } from './sylph-s15.js';
import { createVelaroZ12 } from './velaro-z12.js';
import { createOndineA6 } from './ondine-a6.js';
import { createOrsinoR70 } from './orsino-r70.js';
import { createAvenW280 } from './aven-w280.js';
import { createTiltrotor, createTiltrotorCockpit } from './tiltrotor.js';
import { batchStaticMeshes } from './static-batch.js';
import { createLightRig } from './aircraft-lights.js';
import { applyLivery, FACTORY_LIVERIES } from './livery-schemes.js';
import { addCrew } from './aircraft-crew.js';

const clamp = THREE.MathUtils.clamp;
const ease = (value, target, rate, dt) => THREE.MathUtils.lerp(value, target, 1 - Math.exp(-rate * dt));

export const AIRCRAFT = { name: 'Vela J8', registration: 'A-VJ08' };

/**
 * Lights an airframe's cabin windows after dark: every material carrying userData.nightGlow (src/hd-kit.js cabinGlass)
 * glows at that emissive intensity times `lit` (the world's darkness, lighting.js LIT: 0 by day, 1 at night).
 */
export function nightGlow(model, lit) {
  model.glowing ??= (() => { const set = new Set(); model.group.traverse(o => { if (o.isMesh && o.material?.userData?.nightGlow) set.add(o.material); }); return [...set]; })();
  for (const m of model.glowing) m.emissiveIntensity = m.userData.nightGlow * Math.max(0, Math.min(1, lit));
  return model.glowing.length;
}

/**
 * Builds the procedural airframe for any fleet id; unknown saved choices fall back to the Vela J8. Types with a
 * fuselage profile wear their factory airline scheme (src/livery-schemes.js); `model.livery.set(name)` switches it.
 * Bubble-canopy and open-cockpit types carry their crew (src/aircraft-crew.js, model.crew).
 */
export function createAircraft(type = 'jet') {
  const model = buildAircraft(type), scheme = FACTORY_LIVERIES[type in FLEET ? type : 'jet'];
  if (scheme && model.paint) model.livery = applyLivery(model, scheme);
  // A theme may pick another scheme ('plain' for none); without one the type's factory scheme returns.
  addCrew(model, FLEET[type]);
  if (model.livery) model.paint.listen(theme => { model.livery.set(theme.scheme === 'plain' ? null : theme.scheme ?? scheme); model.livery.setWear(theme.wear ?? 'used'); });
  return model;
}

function buildAircraft(type) {
  if (type === 'ultralight') return createUltralight();
  if (type === 'gyro') return createGyro();
  if (type === 'trainer') return createMiraT2();
  if (type === 'bush') return createBrentaB6();
  if (type === 'aerobatic') return createSilexA3();
  if (type === 'warbird') return createStraleW4();
  if (type === 'jettrainer') return createAlcyonT5();
  if (type === 'twin') return createMerlaD4();
  if (type === 'commuter') return createSarineC24();
  if (type === 'glider') return createSylphS15();
  if (type === 'airship') return createVelaroZ12();
  if (type === 'amphibian') return createOndineA6();
  if (type === 'regional') return createOrsinoR70();
  if (type === 'widebody') return createAvenW280();
  if (type === 'tiltrotor') return createTiltrotor();
  if (EXPANDED_AIRCRAFT.includes(type)) return createFleetAircraft(type);
  if (type === 'canard') return createCanard();
  if (type === 'utility') return createUtility();
  if (type === 'transport') return createTransport();
  if (type === 'cargo') return createCargo();
  if (type === 'motorglider') return createMotorglider();
  if (type === 'biplane') return createBiplane();
  if (type === 'cityliner') return createCityliner();
  if (type === 'racer') return createRacer();
  if (type === 'pushpull') return createPushpull();
  if (type === 'tandem') return createTandem();
  if (type === 'interceptor') return createInterceptor();
  return type === 'airliner' ? create737() : type === 'helicopter' ? createHelicopter() : type === 'fighter' ? createFighter() : createVela();
}

// An original light twin jet, modelled in metres; the nose points down local -Z.
function createVela() {
  const group = new THREE.Group();
  group.name = `${AIRCRAFT.name} — ${AIRCRAFT.registration}`;
  const palette = {
    shell: '#eeece4', coral: '#e75a36', ink: '#152932', glass: '#1b3542',
    metal: '#9cabb2', rubber: '#12181c', seam: '#7b888b', heat: '#ff9a5c',
  };
  const paint = new THREE.MeshPhysicalMaterial({ color: palette.shell, roughness: 0.27, metalness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.2 });
  const coral = new THREE.MeshPhysicalMaterial({ color: palette.coral, roughness: 0.29, metalness: 0.15, clearcoat: 1 });
  const graphite = new THREE.MeshStandardMaterial({ color: palette.ink, roughness: 0.28, metalness: 0.5 });
  const glass = new THREE.MeshPhysicalMaterial({ color: palette.glass, roughness: 0.09, metalness: 0.57, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -1 });
  const metal = new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.22, metalness: 0.88 });
  const seam = new THREE.MeshStandardMaterial({ color: palette.seam, roughness: 0.55, metalness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: palette.rubber, roughness: 0.85 });
  const nozzle = new THREE.MeshStandardMaterial({ color: '#3c4448', roughness: 0.45, metalness: 0.8, side: THREE.DoubleSide });
  const stripe = graphite.clone(), pinstripe = coral.clone();
  const materials = { paint, coral, stripe, pinstripe, graphite, glass, metal, seam, rubber, nozzle };
  const engines = [];
  const navigation = [];
  const surfaces = {};
  const gearLegs = [];

  function mesh(geometry, material, parent = group) {
    const object = new THREE.Mesh(geometry, material);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function ellipsoid(x, y, z, sx, sy, sz, material, parent = group) {
    const object = mesh(new THREE.SphereGeometry(1, 32, 18), material, parent);
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    return object;
  }
  function line(points, radius = 0.012, material = seam, parent = group) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return mesh(new THREE.TubeGeometry(curve, Math.max(12, points.length * 8), radius, 5, false), material, parent);
  }
  function rod(a, b, radius, material, parent = group) {
    const p1 = new THREE.Vector3(...a), p2 = new THREE.Vector3(...b);
    const object = mesh(new THREE.CylinderGeometry(radius, radius, p1.distanceTo(p2), 12), material, parent);
    object.position.copy(p1).add(p2).multiplyScalar(0.5);
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.sub(p1).normalize());
    return object;
  }
  function interpolate(stations, z) {
    let i = 0;
    while (i < stations.length - 2 && z > stations[i + 1][0]) i++;
    const a = stations[Math.max(0, i - 1)], b = stations[i];
    const c = stations[i + 1], d = stations[Math.min(stations.length - 1, i + 2)];
    const t = clamp((z - b[0]) / (c[0] - b[0]), 0, 1);
    return [1, 2, 3].map(k => {
      const v0 = (c[k] - a[k]) * 0.5, v1 = (d[k] - b[k]) * 0.5;
      return (2 * b[k] - 2 * c[k] + v0 + v1) * t ** 3 + (-3 * b[k] + 3 * c[k] - 2 * v0 - v1) * t ** 2 + v0 * t + b[k];
    });
  }
  function grid(rings, sides, vertex) {
    const count = (rings + 1) * (sides + 1), vertices = new Float32Array(count * 3);
    const indices = count >= 65536 ? new Uint32Array(rings * sides * 6) : new Uint16Array(rings * sides * 6);
    let offset = 0;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
      vertices.set(vertex(i / rings, j / sides), offset); offset += 3;
    }
    offset = 0;
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j, b = a + sides + 1;
      indices[offset++] = a; indices[offset++] = a + 1; indices[offset++] = b;
      indices[offset++] = b; indices[offset++] = a + 1; indices[offset++] = b + 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    return geometry;
  }
  // Elliptical station loft: smooth longitudinal curvature, no faceted primitives.
  function loft(stations, material, xOffset = 0, yOffset = 0, rings = 64, sides = 48) {
    const z0 = stations[0][0], z1 = stations[stations.length - 1][0];
    return mesh(grid(rings, sides, (s, v) => {
      const z = THREE.MathUtils.lerp(z0, z1, s), [rx, ry, cy] = interpolate(stations, z), angle = v * Math.PI * 2;
      return [xOffset + Math.max(0.002, rx) * Math.cos(angle), yOffset + cy + Math.max(0.002, ry) * Math.sin(angle), z];
    }), material);
  }

  // Slender pressurised fuselage: a sharp radome, a constant cabin and an upswept tail cone.
  const body = [
    [-7.6, 0.02, 0.02, -0.06], [-7.15, 0.36, 0.32, -0.04], [-6.3, 0.70, 0.64, 0.0],
    [-5.1, 0.92, 0.88, 0.05], [-3.6, 1.0, 0.99, 0.08], [-0.6, 1.0, 1.0, 0.08],
    [2.2, 0.95, 0.96, 0.11], [4.1, 0.74, 0.76, 0.24], [5.8, 0.43, 0.48, 0.43],
    [7.15, 0.13, 0.17, 0.62], [7.55, 0.02, 0.03, 0.66],
  ];
  loft(body, paint, 0, 0, 96, 64);
  group.userData.fuselage = { z0: body[0][0], z1: body.at(-1)[0], at: z => { const [w, r, y] = interpolate(body, z); return { y, top: r, bottom: r, w }; } };
  const hull = (z, angle, lift = 0) => {
    const [rx, ry, cy] = interpolate(body, z);
    return [(rx + lift) * Math.cos(angle), cy + (ry + lift) * Math.sin(angle), z];
  };

  // Wrap-around windshield: a glass skin offset from the nose, swept back at its side edges.
  mesh(grid(18, 40, (s, v) => {
    const w = v * 2 - 1, z = THREE.MathUtils.lerp(-6.2 + Math.abs(w) ** 1.6 * 0.55, -4.55 - Math.abs(w) * 0.25, s);
    return hull(z, Math.PI / 2 + w * 1.08, 0.012);
  }), glass);
  for (const w of [-1, -0.56, 0, 0.56, 1]) {
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push(hull(THREE.MathUtils.lerp(-6.2 + Math.abs(w) ** 1.6 * 0.55, -4.55 - Math.abs(w) * 0.25, i / 6), Math.PI / 2 - w * 1.08, 0.022));
    line(pts, w === 0 ? 0.03 : 0.022, paint);
  }
  const antiGlare = ellipsoid(0, 0.42, -6.42, 0.36, 0.04, 0.42, graphite);
  antiGlare.rotation.x = -0.42;

  // Oval cabin windows, merged into one draw call.
  const windowShapes = [];
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = -3.3 + i * 0.86, angle = side > 0 ? 0.3 : Math.PI - 0.3, [x, y] = hull(z, angle, 0.0);
    const pane = new THREE.SphereGeometry(1, 16, 10);
    pane.scale(0.05, 0.19, 0.25);
    pane.rotateZ(side * 0.3);
    pane.translate(x, y, z);
    windowShapes.push(pane);
  }
  mesh(mergeGeometries(windowShapes), glass);
  // Cabin door outline and the house cheat lines, rising toward the tail like the old touring livery.
  for (const side of [-1, 1]) {
    const ring = [];
    for (let j = 0; j <= 20; j++) {
      const a = j / 20 * Math.PI * 2, z = -4.0 + Math.cos(a) * 0.36, angle = 0.05 + Math.sin(a) * 0.62;
      ring.push(hull(z, side > 0 ? angle : Math.PI - angle, 0.008));
    }
    line(ring, 0.009, seam);
    const stripe = (angle, from, to) => [from, -4.8, -2, 1.2, 3.4, to].map((z, i) => {
      const p = hull(z, side > 0 ? angle + i * 0.05 : Math.PI - angle - i * 0.05, 0.012);
      return p;
    });
    line(stripe(-0.2, -6.5, 5.4), 0.045, materials.stripe);
    line(stripe(-0.07, -6.0, 5.1), 0.016, pinstripe);
  }

  // Lifting surfaces are lofted around a NACA-style section; movable surfaces pivot on their hinge line.
  function airfoil(u, chord, thick, camber) {
    const t = 5 * thick * chord * (0.2969 * Math.sqrt(u) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4);
    return [Math.sin(Math.PI * u) * chord * camber, t];
  }
  function sectionPoint(spec, t, u, top) {
    const s = spec.section(t), [c, th] = airfoil(u, s.chord, spec.thick, spec.camber ?? 0);
    const offset = c + (top ? th : -th);
    const p = new THREE.Vector3(s.x, s.y, s.z + s.chord * u);
    if (spec.vertical) p.x += offset; else p.y += offset;
    p.x *= spec.side ?? 1;
    return p;
  }
  function surfaceGeometry(spec, t0, t1, u0, u1, segments = 16, ring = 36) {
    const vertices = [], indices = [];
    const loop = j => {
      const a = j / ring * Math.PI * 2;
      return [u0 + (u1 - u0) * (1 - Math.cos(a)) * 0.5, a <= Math.PI];
    };
    for (let i = 0; i <= segments; i++) for (let j = 0; j <= ring; j++) {
      const [u, top] = loop(j);
      vertices.push(...sectionPoint(spec, THREE.MathUtils.lerp(t0, t1, i / segments), u, top).toArray());
    }
    for (let i = 0; i < segments; i++) for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j, b = a + ring + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
    // End caps get their own vertices so they stay crisp.
    for (const end of [0, segments]) {
      const base = vertices.length / 3;
      for (let j = 0; j < ring; j++) vertices.push(...vertices.slice((end * (ring + 1) + j) * 3, (end * (ring + 1) + j) * 3 + 3));
      for (let j = 1; j < ring - 1; j++) end ? indices.push(base, base + j + 1, base + j) : indices.push(base, base + j, base + j + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // Mirroring flips winding; check one upper-surface normal and repair the orientation if needed.
    const probe = Math.floor(segments / 2) * (ring + 1) + Math.floor(ring / 4);
    const normal = new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal, probe);
    const outward = spec.vertical ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    if (normal.dot(outward) < 0) {
      const index = geometry.index.array;
      for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
      geometry.computeVertexNormals();
    }
    return geometry;
  }
  function liftingSurface(spec, movable, material, hinge = 0.74) {
    const fixed = [surfaceGeometry(spec, 0, 1, 0, hinge, 20)];
    let edge = 0;
    for (const [, t0, t1] of movable) {
      if (t0 > edge) fixed.push(surfaceGeometry(spec, edge, t0, hinge, 1, 2));
      edge = t1;
    }
    if (edge < 1) fixed.push(surfaceGeometry(spec, edge, 1, hinge, 1, 2));
    mesh(mergeGeometries(fixed), material);
    for (const [name, t0, t1, sign = 1] of movable) {
      const h0 = sectionPoint(spec, t0, hinge, true).add(sectionPoint(spec, t0, hinge, false)).multiplyScalar(0.5);
      const h1 = sectionPoint(spec, t1, hinge, true).add(sectionPoint(spec, t1, hinge, false)).multiplyScalar(0.5);
      const axis = h1.clone().sub(h0).normalize();
      // Positive deflection: trailing edge down (or right, for the rudder).
      if (spec.vertical ? axis.y < 0 : axis.x < 0) axis.negate();
      const pivot = new THREE.Group();
      pivot.position.copy(h0);
      group.add(pivot);
      const geometry = surfaceGeometry(spec, t0, t1, hinge + 0.004, 1, 8);
      geometry.translate(-h0.x, -h0.y, -h0.z);
      mesh(geometry, material, pivot);
      (surfaces[name] ??= []).push({ pivot, axis, sign, angle: 0 });
    }
  }

  // Low, 27°-swept wing with dihedral, inboard flaps and outboard ailerons.
  const wingSection = t => ({ x: THREE.MathUtils.lerp(0.55, 6.85, t), y: -0.64 + t * 0.44, z: THREE.MathUtils.lerp(-1.45, 1.75, t), chord: THREE.MathUtils.lerp(3.35, 1.18, t) });
  for (const side of [-1, 1]) {
    const spec = { section: wingSection, thick: 0.12, camber: 0.02, side };
    liftingSurface(spec, [['flaps', 0.04, 0.5], ['ailerons', 0.55, 0.93, side]], paint);
    // Blended winglets carry the coral livery.
    const winglet = { vertical: true, thick: 0.09, side, section: t => ({ x: 6.85 + t * 0.22, y: -0.2 + t * 1.3, z: THREE.MathUtils.lerp(1.75, 2.75, t), chord: THREE.MathUtils.lerp(1.15, 0.48, t) }) };
    mesh(surfaceGeometry(winglet, 0, 1, 0, 1, 10, 28), coral);
    // Panel seam along the leading-edge slat line.
    line([0.08, 0.5, 0.95].map(t => sectionPoint(spec, t, 0.12, true).add(new THREE.Vector3(0, 0.006, 0)).toArray()), 0.008, seam);
  }
  // Wing-to-body fairing.
  ellipsoid(0, -0.62, 0.3, 0.98, 0.42, 2.7, paint);

  // Fuselage-mounted turbofans on short pylons, clear of the wing wake.
  for (const side of [-1, 1]) {
    const x = side * 1.62, y = 0.66;
    loft([[1.85, 0.41, 0.41, 0], [2.05, 0.48, 0.48, 0], [2.7, 0.51, 0.51, 0], [3.8, 0.48, 0.48, 0], [4.65, 0.39, 0.39, 0], [5.0, 0.33, 0.33, 0]], paint, x, y, 40, 40);
    const lip = mesh(new THREE.TorusGeometry(0.43, 0.045, 10, 40), metal);
    lip.position.set(x, y, 1.86);
    loft([[3.95, 0.475, 0.475, 0], [4.25, 0.455, 0.455, 0]], coral, x, y, 4, 40);
    const fanFace = mesh(new THREE.CircleGeometry(0.42, 32), graphite);
    fanFace.rotation.y = Math.PI;
    fanFace.position.set(x, y, 2.12);
    const bladeParts = [];
    for (let i = 0; i < 16; i++) {
      const blade = new THREE.BoxGeometry(0.055, 0.3, 0.018);
      blade.rotateY(0.45);
      blade.translate(0, 0.25, 0);
      blade.rotateZ(i / 16 * Math.PI * 2);
      bladeParts.push(blade);
    }
    const spinner = new THREE.ConeGeometry(0.11, 0.26, 20);
    spinner.rotateX(-Math.PI / 2);
    spinner.translate(0, 0, -0.1);
    bladeParts.push(spinner);
    const fan = mesh(mergeGeometries(bladeParts.map(g => g.toNonIndexed())), metal);
    fan.position.set(x, y, 2.04);
    const exhaust = mesh(new THREE.CylinderGeometry(0.29, 0.33, 0.34, 32, 1, true), nozzle);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(x, y, 5.12);
    const core = mesh(new THREE.ConeGeometry(0.17, 0.42, 24), graphite);
    core.rotation.x = Math.PI / 2;
    core.position.set(x, y, 5.12);
    const heatMaterial = new THREE.MeshBasicMaterial({ color: palette.heat, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const heat = mesh(new THREE.RingGeometry(0.17, 0.29, 32), heatMaterial);
    heat.position.set(x, y, 5.05);
    heat.castShadow = false;
    engines.push({ fan, heatMaterial, side });
    const pylon = { thick: 0.1, side, section: t => ({ x: THREE.MathUtils.lerp(0.55, 1.4, t), y: THREE.MathUtils.lerp(0.52, 0.64, t), z: 2.65 + t * 0.15, chord: 1.55 - t * 0.2 }) };
    mesh(surfaceGeometry(pylon, 0, 1, 0, 1, 4, 24), paint);
  }

  // T-tail: coral swept fin with a rudder, the elevator-carrying stabiliser on top.
  const finSpec = { vertical: true, thick: 0.1, section: t => ({ x: 0, y: THREE.MathUtils.lerp(0.75, 3.42, t), z: THREE.MathUtils.lerp(4.2, 6.05, t), chord: THREE.MathUtils.lerp(2.65, 1.5, t) }) };
  liftingSurface(finSpec, [['rudder', 0.12, 0.94]], coral, 0.7);
  const dorsal = new THREE.Shape();
  dorsal.moveTo(2.4, 0.9); dorsal.quadraticCurveTo(3.9, 1.05, 4.75, 1.62); dorsal.lineTo(4.75, 0.7); dorsal.closePath();
  const dorsalGeometry = new THREE.ExtrudeGeometry(dorsal, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  dorsalGeometry.rotateY(-Math.PI / 2);
  dorsalGeometry.translate(0.06, 0, 0);
  mesh(dorsalGeometry, coral);
  for (const side of [-1, 1]) {
    const stab = { thick: 0.09, side, section: t => ({ x: THREE.MathUtils.lerp(0.08, 2.75, t), y: 3.4 + t * 0.06, z: THREE.MathUtils.lerp(6.0, 6.95, t), chord: THREE.MathUtils.lerp(1.45, 0.72, t) }) };
    liftingSurface(stab, [['elevators', 0.05, 0.96]], paint, 0.7);
  }
  ellipsoid(0, 3.42, 6.75, 0.14, 0.13, 0.95, graphite);

  // Retractable tricycle undercarriage. Each leg folds about its pivot: the nose forward, the mains inboard.
  function leg(pivotAt, stowAxis, stowAngle, wheelRadius, length, twin) {
    const pivot = new THREE.Group();
    pivot.position.set(...pivotAt);
    group.add(pivot);
    rod([0, 0, 0], [0, -length + wheelRadius * 0.4, 0.06], 0.06, metal, pivot);
    rod([0, -length * 0.45, -0.32], [0, -length * 0.82, 0.05], 0.03, metal, pivot);
    rod([0, -length * 0.4, 0.02], [0, -length + wheelRadius * 0.5, 0.06], 0.08, paint, pivot);
    for (const offset of twin ? [-0.17, 0.17] : [0]) {
      const wheel = mesh(new THREE.TorusGeometry(wheelRadius * 0.7, wheelRadius * 0.32, 12, 28), rubber, pivot);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(offset, -length, 0.06);
      const hub = mesh(new THREE.CylinderGeometry(wheelRadius * 0.55, wheelRadius * 0.55, 0.13, 20), metal, pivot);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
    }
    const door = mesh(new THREE.BoxGeometry(0.04, length * 0.62, 0.5), paint, pivot);
    door.position.set(twin ? 0 : 0.14, -length * 0.42, 0.05);
    gearLegs.push({ pivot, stowAxis: new THREE.Vector3(...stowAxis).normalize(), stowAngle });
  }
  leg([0, -0.72, -5.15], [1, 0, 0], 1.62, 0.3, 0.86, true);
  for (const side of [-1, 1]) leg([side * 1.62, -0.56, 0.62], [0, 0, 1], -side * 1.5, 0.4, 0.91, false);

  function canvasTexture(width, height, draw) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    draw(ctx, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }
  const registration = canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = palette.ink;
    ctx.font = '600 160px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(AIRCRAFT.registration, w / 2, h / 2 + 5);
  });
  if (registration) {
    const decalMaterial = new THREE.MeshBasicMaterial({ map: registration, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const top = sectionPoint({ section: wingSection, thick: 0.12, camber: 0.02 }, 0.52, 0.32, true);
    const wingReg = mesh(new THREE.PlaneGeometry(2.0, 0.5), decalMaterial);
    wingReg.rotation.set(-Math.PI / 2, 0, 0, 'ZXY');
    wingReg.rotation.z = Math.atan2(0.44, 6.3);
    wingReg.position.set(top.x, top.y + 0.02, top.z);
    wingReg.castShadow = false;
    for (const side of [-1, 1]) {
      const reg = mesh(new THREE.PlaneGeometry(1.5, 0.37), decalMaterial);
      reg.position.set(side * 0.82, 0.28, 3.05);
      reg.rotation.y = side * Math.PI / 2;
      reg.castShadow = false;
    }
  }
  rod([0, 0.98, -1.2], [0, 1.4, -0.95], 0.02, graphite);
  rod([0, -0.9, -2.4], [0, -1.22, -2.2], 0.016, paint);

  // Wingtip, tail and beacon bulbs glow through the shared light rig, which adds white wingtip strobes.
  function nav(x, y, z, color) {
    const bulb = ellipsoid(x, y, z, 0.07, 0.06, 0.09, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    bulb.castShadow = false; navigation.push(bulb);
  }
  nav(-6.92, -0.17, 1.62, '#ff4534');
  nav(6.92, -0.17, 1.62, '#56ffbb');
  nav(0, 0.66, 7.6, '#fff6df');
  nav(0, 3.58, 6.6, '#ff583d');
  nav(0, -1.0, -0.6, '#ff583d');
  const rig = createLightRig(group, 13.84); rig.fromBulbs(navigation);

  // Parts fixed to the airframe or to one moving pivot (a control surface or gear leg) draw once per
  // material there; the fans spin, so they stay apart.
  const frames = [];
  group.traverse(o => { if (o === group || (o.isGroup && !o.isMesh)) frames.push(o); });
  for (const frame of frames) batchStaticMeshes(frame, engines.map(({ fan }) => fan));

  let clock = 0, gearPosition = 0, flapAngle = 0, lastBank = null, lastPitch = 0, lastHeading = 0;
  const deflection = { ailerons: 0, elevators: 0, rudder: 0 };
  const turn = new THREE.Quaternion();
  return {
    group,
    materials, paint: createAircraftPaint({ body: [paint], accent: [coral], stripe: [stripe, pinstripe] }),
    update(dt, throttle = 0.7, state = {}) {
      clock = state.time ?? clock + dt;
      const spool = clamp(state.spool ?? throttle, 0, 1);
      for (const { fan, heatMaterial, side } of engines) {
        fan.rotation.z += dt * (14 + spool * 95) * side;
        heatMaterial.opacity = 0.08 + spool * spool * 0.55;
      }

      // Gear runs through a 3-second cycle; on the ground or at a fresh start it is simply down.
      const gearTarget = state.gearDown ? 1 : 0;
      if (state.grounded || (state.flightTime ?? 1) < 0.05) gearPosition = gearTarget;
      else gearPosition += clamp(gearTarget - gearPosition, -dt / 3, dt / 3);
      for (const { pivot, stowAxis, stowAngle } of gearLegs) {
        pivot.visible = gearPosition > 0.01;
        pivot.quaternion.setFromAxisAngle(stowAxis, stowAngle * (1 - THREE.MathUtils.smoothstep(gearPosition, 0, 1)));
      }

      // Control-surface deflections follow the attitude rates the flight model produces.
      if (dt > 0) {
        if (lastBank === null) { lastBank = state.bank ?? 0; lastPitch = state.pitch ?? 0; lastHeading = state.heading ?? 0; }
        const bankRate = ((state.bank ?? 0) - lastBank) / dt;
        const pitchRate = ((state.pitch ?? 0) - lastPitch) / dt;
        const headingRate = Math.atan2(Math.sin((state.heading ?? 0) - lastHeading), Math.cos((state.heading ?? 0) - lastHeading)) / dt;
        const coordinated = 9.81 * Math.tan(state.bank ?? 0) / Math.max(state.speed ?? 0, 24);
        const rate = state.grounded || state.crashed ? 0 : 1;
        deflection.ailerons = ease(deflection.ailerons, clamp(bankRate * 0.45, -0.38, 0.38) * rate, 8, dt);
        deflection.elevators = ease(deflection.elevators, clamp(-pitchRate * 1.4, -0.38, 0.38) * rate, 8, dt);
        deflection.rudder = ease(deflection.rudder, clamp((headingRate - coordinated) * 2.4, -0.35, 0.35) * rate, 6, dt);
        lastBank = state.bank ?? 0; lastPitch = state.pitch ?? 0; lastHeading = state.heading ?? 0;
        flapAngle += clamp((state.flaps ?? 0) * 0.26 - flapAngle, -dt * 0.18, dt * 0.18);
      }
      const angles = { flaps: () => flapAngle, ailerons: sign => -deflection.ailerons * sign, elevators: () => deflection.elevators, rudder: () => deflection.rudder };
      for (const [name, list] of Object.entries(surfaces)) for (const surface of list) {
        surface.angle = angles[name](surface.sign);
        surface.pivot.quaternion.copy(turn.setFromAxisAngle(surface.axis, surface.angle));
      }

      rig.update(dt, state);
    },
    get gearPosition() { return gearPosition; },
    get surfaces() { return Object.fromEntries(Object.entries(surfaces).map(([name, list]) => [name, list.map(s => s.angle)])); },
    get lights() { return rig.lights; },
    setCockpit(enabled) { group.visible = !enabled; },
    dispose() {
      group.traverse(o => { if (o.isMesh || o.isSprite) { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); } });
    },
  };
}

/** Which modelled deck each type flies from. */
export const DIAL_DECK_TYPES = Object.freeze(['trainer', 'bush', 'utility', 'twin', 'pushpull', 'canard', 'racer', 'motorglider', 'glider', 'amphibian', 'warbird', 'aerobatic', 'jettrainer', 'biplane']);
export const GLASS_DECK_TYPES = Object.freeze(['jet', 'airliner', 'commuter', 'regional', 'widebody', 'cityliner', 'cargo']);
export const ROTORCRAFT_DECK_TYPES = Object.freeze(['helicopter', 'tandem', 'transport', 'tiltrotor']);
// Camera-local cockpit. Attach to the active camera and feed userData.update the current flight state.
export function createCockpit(type = 'jet') {
  // Three modelled decks cover the fleet: the dial deck for light aircraft, the glass deck for jets and airliners,
  // the bubble-cabin deck for rotorcraft. Open-frame machines and the fighters keep their own.
  if (type === 'ultralight' || type === 'gyro') return createOpenCockpit(type);
  if (type === 'airship') return createAirshipCockpit(type);
  if (type === 'fighter' || type === 'interceptor') return createFighterCockpit(type);
  if (DIAL_DECK_TYPES.includes(type)) return createTrainerCockpit(type);
  if (ROTORCRAFT_DECK_TYPES.includes(type)) return createLaretCockpit(type);
  if (GLASS_DECK_TYPES.includes(type)) return createGlassCockpit(type);
  return createGlassCockpit('jet');
}
