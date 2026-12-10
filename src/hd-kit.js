import * as THREE from 'three';
import { batchStaticMeshes } from './static-batch.js';

// Shared kit for the high-detail aircraft (Mira T2, Brenta B6, …): a lofted superellipse hull, NACA lifting surfaces with
// moving spans, hull-skin patches, struts, paddle propellers, PBR materials and the control-surface animator. Every
// model stays procedural: no downloaded assets.
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;

/** Clear-coated paint, tinted glass, metal, rubber and the other materials every high-detail airframe shares. */
export function hdMaterials(palette) {
  const physical = (color, roughness) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  const standard = (color, roughness, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  return {
    paint: physical(palette.white, 0.32), accent: physical(palette.accent, 0.3), stripe: physical(palette.stripe, 0.34),
    glass: new THREE.MeshPhysicalMaterial({ color: palette.glass ?? 'hsl(204, 40%, 16%)', roughness: 0.04, metalness: 0.6, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }),
    metal: standard('hsl(205, 10%, 70%)', 0.28, 0.9), rubber: standard('hsl(210, 12%, 8%)', 0.9, 0), dark: standard('hsl(210, 14%, 14%)', 0.55, 0.3),
    tips: standard(palette.tips ?? 'hsl(48, 92%, 56%)', 0.45, 0.1), blades: standard('hsl(210, 14%, 14%)', 0.42, 0.35),
    disc: new THREE.MeshBasicMaterial({ color: 'hsl(210, 14%, 14%)', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  };
}

/**
 * Geometry helpers bound to one airframe group. `stations` are fuselage sections: z, half width, top height, bottom
 * depth, centre height, superellipse exponent (larger is boxier), from nose to tail.
 */
export function createHdKit(group, stations) {
  const surfaces = { ailerons: [], elevators: [], rudder: [], flaps: [] };
  // Panel seams collected while the airframe is built: frame rings and lap joints on the fuselage, spar and rib lines on
  // each lifting surface's fixed part. src/livery-decals.js draws them, darkened, in the airframe's decal mesh.
  const panels = [];
  function station(z) {
    let i = 0;
    while (i < stations.length - 2 && z > stations[i + 1][0]) i++;
    const a = stations[i], b = stations[i + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), s = u * u * (3 - 2 * u);
    return { w: mix(a[1], b[1], s), top: mix(a[2], b[2], s), bottom: mix(a[3], b[3], s), y: mix(a[4], b[4], s), n: mix(a[5], b[5], s) };
  }
  /** A point on the hull, `lift` metres proud of it. Angle 0 is the right side, π/2 the roof, π the left side, 3π/2 the belly. */
  function hull(z, angle, lift = 0) {
    const st = station(z), c = Math.cos(angle), s = Math.sin(angle), e = 2 / st.n;
    return new THREE.Vector3(Math.sign(c) * Math.abs(c) ** e * (st.w + lift), st.y + Math.sign(s) * Math.abs(s) ** e * ((s >= 0 ? st.top : st.bottom) + lift), z);
  }
  function part(geometry, material, parent = group, name = '') {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function grid(rows, cols, vertex, flip = false) {
    const positions = new Float32Array((rows + 1) * (cols + 1) * 3), indices = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) positions.set(vertex(i / rows, j / cols).toArray(), (i * (cols + 1) + j) * 3);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + cols + 1;
      indices.push(...(flip ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(positions, 3)); g.setIndex(indices); g.computeVertexNormals(); return g;
  }
  /** A patch of hull skin between two stations and two angles, `lift` metres proud. */
  const skin = (z0, z1, a0, a1, lift, rows = 12, cols = 10) => grid(rows, cols, (u, v) => hull(mix(z0, z1, u), mix(a0, a1, v), lift), a0 > Math.PI / 2);
  /** The whole fuselage as one smooth loft, with its frame rings and lap joints noted as panel seams. */
  function fuselage(material, rows = 72, cols = 44) {
    const z0 = stations[0][0], z1 = stations.at(-1)[0], length = z1 - z0, step = clamp(length / 14, 0.45, 2.4), width = clamp(length * 0.0016, 0.012, 0.05);
    for (let z = z0 + length * 0.1; z < z1 - length * 0.07; z += step) panels.push(grid(1, 48, (u, v) => hull(z + u * width, v * Math.PI * 2, 0.003)));
    for (const a of [0.55, Math.PI - 0.55, Math.PI * 1.5 - 0.5, Math.PI * 1.5 + 0.5]) {
      panels.push(grid(30, 1, (u, v) => hull(mix(z0 + length * 0.12, z1 - length * 0.12, u), a + (v - 0.5) * width / Math.max(0.2, station(mix(z0, z1, u)).w), 0.003)));
    }
    // The first fuselage built is the airframe's: src/livery-schemes.js paints airline schemes against its profile.
    group.userData.fuselage ??= { z0, z1, at: z => { const st = station(z); return { y: st.y, top: st.top, bottom: st.bottom, w: st.w }; } };
    return part(grid(rows, cols, (u, v) => hull(mix(z0, z1, u), v * Math.PI * 2)), material);
  }
  /** A rod between two points; `flat` stretches its section fore and aft into a streamlined strut. */
  function rod(a, b, radius, material, parent = group, flat = 1) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), geometry = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 10);
    geometry.scale(1, 1, flat);
    const m = part(geometry, material, parent);
    m.position.copy(start).add(end).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()); return m;
  }
  function ellipsoid(at, scale, material, parent = group, segments = [24, 14]) {
    const m = part(new THREE.SphereGeometry(1, ...segments), material, parent); m.position.set(...at); m.scale.set(...scale); return m;
  }

  // NACA four-digit section: thickness `thick`, camber `camber` at 40% chord.
  function airfoil(u, chord, thick, camber) {
    const t = 5 * thick * chord * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4);
    const c = camber * chord * (u < 0.4 ? (2 * 0.4 * u - u * u) / 0.16 : (0.2 + 2 * 0.4 * u - u * u) / 0.36);
    return [c, t];
  }
  function sectionPoint(spec, t, u, top) {
    const s = spec.section(t), [c, th] = airfoil(u, s.chord, spec.thick, spec.camber ?? 0), offset = c + (top ? th : -th);
    const p = new THREE.Vector3(s.x, s.y, s.z + s.chord * u);
    if (spec.vertical) p.x += offset; else p.y += offset;
    p.x *= spec.side ?? 1; return p;
  }
  function surfaceGeometry(spec, t0, t1, u0, u1, segments = 16, ring = 32) {
    const vertices = [], indices = [];
    for (let i = 0; i <= segments; i++) for (let j = 0; j <= ring; j++) {
      const a = j / ring * Math.PI * 2, u = u0 + (u1 - u0) * (1 - Math.cos(a)) * 0.5;
      vertices.push(...sectionPoint(spec, mix(t0, t1, i / segments), u, a <= Math.PI).toArray());
    }
    for (let i = 0; i < segments; i++) for (let j = 0; j < ring; j++) { const a = i * (ring + 1) + j, b = a + ring + 1; indices.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const end of [0, segments]) {
      const base = vertices.length / 3;
      for (let j = 0; j < ring; j++) vertices.push(...vertices.slice((end * (ring + 1) + j) * 3, (end * (ring + 1) + j) * 3 + 3));
      for (let j = 1; j < ring - 1; j++) end ? indices.push(base, base + j + 1, base + j) : indices.push(base, base + j, base + j + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(indices); g.computeVertexNormals();
    // Mirroring flips winding: probe one upper-surface normal and turn the faces outward if needed.
    const probe = Math.floor(segments / 2) * (ring + 1) + Math.floor(ring / 4), n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, probe);
    if (n.dot(spec.vertical ? new THREE.Vector3(spec.side ?? 1, 0, 0) : new THREE.Vector3(0, 1, 0)) < 0) {
      const index = g.index.array; for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
      g.computeVertexNormals();
    }
    return g;
  }
  const KINDS = { flap: 'flaps', aileron: 'ailerons', elevator: 'elevators', rudder: 'rudder' };
  /** A lifting surface whose aft part from `hingeAt` chord moves on named spans (flap, aileron, elevator, rudder). */
  function liftingSurface(spec, movable, material, movingMaterial, hingeAt) {
    let edge = 0;
    part(surfaceGeometry(spec, 0, 1, 0, hingeAt, 24), material);
    // Panel seams over the fixed part: the front and rear spar lines, and a rib line every fifth of the span.
    const seam = { ...spec, thick: spec.thick * 1.04 };
    for (const u of [0.16, hingeAt - 0.05]) panels.push(surfaceGeometry(seam, 0.02, 0.98, u, u + 0.006, 12, 6));
    for (const t of [0.2, 0.4, 0.6, 0.8]) panels.push(surfaceGeometry(seam, t, t + 0.004, 0.02, hingeAt - 0.01, 1, 20));
    for (const [, t0, t1] of movable) { if (t0 > edge) part(surfaceGeometry(spec, edge, t0, hingeAt, 1, 3), material); edge = t1; }
    if (edge < 1) part(surfaceGeometry(spec, edge, 1, hingeAt, 1, 3), material);
    for (const [name, t0, t1, side = 1] of movable) {
      const h0 = sectionPoint(spec, t0, hingeAt, true).add(sectionPoint(spec, t0, hingeAt, false)).multiplyScalar(0.5);
      const h1 = sectionPoint(spec, t1, hingeAt, true).add(sectionPoint(spec, t1, hingeAt, false)).multiplyScalar(0.5);
      const axis = h1.clone().sub(h0).normalize();
      if (spec.vertical ? axis.y < 0 : axis.x < 0) axis.negate();
      const pivot = new THREE.Group(); pivot.name = name; pivot.position.copy(h0); group.add(pivot);
      part(surfaceGeometry(spec, t0, t1, hingeAt + 0.006, 1, 8).translate(-h0.x, -h0.y, -h0.z), movingMaterial, pivot);
      const entry = { pivot, axis, side, angle: 0 };
      if (name === 'flap' && !spec.vertical) {
        // Fowler motion: the flap runs aft and a little down on its tracks as it lowers, opening a slot ahead of it.
        // `spec.fowler` is the travel at full flap as a share of the flap's chord (light types slide a little, jets far).
        const tm = (t0 + t1) / 2, aft = sectionPoint(spec, tm, 1, true).sub(sectionPoint(spec, tm, hingeAt, true));
        const chord = aft.length(); aft.normalize(); aft.y -= 0.22; aft.normalize();
        Object.assign(entry, { base: pivot.position.clone(), aft, travel: chord * (spec.fowler ?? 0.3) });
      }
      surfaces[KINDS[name]].push(entry);
    }
  }
  /**
   * A leading-edge slat over [t0, t1] of a lifting surface, back to `chordTo` of the chord. It runs forward and droops
   * with the first flap stage (createSurfaceAnimator's `slats`); kit.slats lists them.
   */
  /**
   * A gear door: a panel lying flat under a wheel well, hinged along its edge at `hinge` and running `length` aft
   * (+z) and `width` toward `side` (+1: +x). Opened, its free edge swings down by `open` radians. kit.doors lists
   * them; createRetractableGear(legs, kit.doors) opens them as the gear leaves its well.
   */
  const doors = [];
  function gearDoor({ hinge, length, width, side, open = 1.35, material, thick = 0.025, name = 'gear door' }) {
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(...hinge); group.add(pivot);
    part(new THREE.BoxGeometry(width, thick, length).translate(side * width / 2, -thick / 2, length / 2), material, pivot);
    doors.push({ pivot, angle: -side * open });
    return pivot;
  }
  const slats = [];
  function slat(spec, t0, t1, chordTo, material) {
    const tm = (t0 + t1) / 2, hinge0 = sectionPoint(spec, t0, chordTo, true), hinge1 = sectionPoint(spec, t1, chordTo, true);
    const axis = hinge1.clone().sub(hinge0).normalize(); if (axis.x < 0) axis.negate();
    const pivot = new THREE.Group(); pivot.name = 'slat'; pivot.position.copy(hinge0); group.add(pivot);
    part(surfaceGeometry({ ...spec, thick: spec.thick * 1.012 }, t0, t1, 0, chordTo, 12, 16).translate(-hinge0.x, -hinge0.y, -hinge0.z), material, pivot);
    const nose = sectionPoint(spec, tm, 0, true).sub(sectionPoint(spec, tm, chordTo, true)), chord = spec.section(tm).chord;
    const forward = nose.clone().normalize(); forward.y -= 0.35; forward.normalize();
    // Droop the nose down whichever way the axis points on this side.
    const sign = nose.clone().applyAxisAngle(axis, 0.3).y < nose.y ? 1 : -1;
    slats.push({ pivot, axis, base: pivot.position.clone(), forward, travel: chord * 0.07, droop: 0.32 * sign });
    return pivot;
  }
  /**
   * A propeller group: a lathed spinner and `blades` twisted paddle blades with coloured tips, plus a blur disc. The
   * group is named 'propeller' and the blade meshes 'blade' / 'blade tip' so paint never reaches them.
   */
  function propeller(at, { blades = 2, radius = 0.95, chord = 0.085, spinner = 0.21, spinnerMaterial, materials }) {
    const prop = new THREE.Group(); prop.name = 'propeller'; prop.position.set(...at); group.add(prop);
    const cone = part(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector2(spinner * Math.sqrt(Math.max(0, 1 - t * t)) + 0.0005, -t * spinner * 2); }), 24), spinnerMaterial, prop);
    cone.rotation.x = Math.PI / 2; // the lathe's -Y axis now points forward along -Z
    const paddle = (r0, r1, c) => {
      const shape = new THREE.Shape(); shape.moveTo(r0, -c * 0.7); shape.lineTo(r1 * 0.45, -c); shape.quadraticCurveTo(r1, -c * 0.85, r1, 0);
      shape.quadraticCurveTo(r1, c * 0.7, r1 * 0.45, c * 0.75); shape.lineTo(r0, c * 0.5); shape.closePath();
      return new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.0125);
    };
    for (let i = 0; i < blades; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI * 2 / blades; prop.add(arm);
      part(paddle(spinner * 0.65, radius * 0.9, chord), materials.blades, arm, 'blade').rotation.x = 0.32;
      const tip = part(new THREE.BoxGeometry(radius * 0.1, chord * 1.2, 0.03), materials.tips, arm, 'blade tip'); tip.position.x = radius * 0.94; tip.rotation.x = 0.32;
    }
    const disc = part(new THREE.CircleGeometry(radius, 40), materials.disc, prop, 'prop disc'); disc.castShadow = false; disc.renderOrder = 2;
    return prop;
  }
  /** A rounded (squircle) window or panel on the hull, centred at `z`/`angle`, `halfZ` metres long and `halfAngle` radians tall. */
  function porthole(z, angle, halfZ, halfAngle, lift, roundness = 4, rows = 2, cols = 16) {
    const e = 2 / roundness;
    return grid(rows, cols, (u, v) => {
      const a = v * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      return hull(z + Math.sign(c) * Math.abs(c) ** e * halfZ * u, angle + Math.sign(s) * Math.abs(s) ** e * halfAngle * u, lift);
    });
  }
  /** A cheat line on both flanks: `angleAt(z)` is its height as a hull angle on the right side (0 the side, π/2 the roof). */
  function stripe(z0, z1, angleAt, width, lift, material, rows = 60) {
    for (const side of [-1, 1]) part(grid(rows, 2, (u, v) => {
      const z = mix(z0, z1, u), a = angleAt(z) + (v - 0.5) * width;
      return hull(z, side > 0 ? a : Math.PI - a, lift);
    }, side < 0), material);
  }
  /**
   * A streamlined pod (an engine nacelle or fairing) from z0 to z1: a superellipse section `w` wide, `top` above and
   * `bottom` below its axis, opening to `open` of full size at the front for a spinner, tapering over the last `tail`
   * of its length while its axis rises by `rise` (a nacelle's tail fairing into the wing).
   */
  function pod({ x = 0, y = 0, z0, z1, w, top, bottom, nose = 0.2, tail = 0.35, open = 0.3, rise = 0, n = 2.2, rows = 32, cols = 24 }, material, parent = group) {
    const shape = u => u < nose ? open + (1 - open) * Math.sin(Math.PI / 2 * u / nose) : u > 1 - tail ? Math.max(0.05, Math.cos(Math.PI / 2 * (u - 1 + tail) / tail)) : 1;
    return part(grid(rows, cols, (u, v) => {
      const s = shape(u), a = v * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), e = 2 / n;
      const cy = y + (u > 1 - tail ? rise * (1 - s) : 0);
      return new THREE.Vector3(x + Math.sign(c) * Math.abs(c) ** e * w * s, cy + Math.sign(sn) * Math.abs(sn) ** e * (sn >= 0 ? top : bottom) * s, mix(z0, z1, u));
    }), material, parent);
  }
  /**
   * A left-side airstair door from z0 to z1, between `upper` radians above and `lower` below the side line, hinged along
   * its bottom edge (lowerAirstair folds it out and down). A dark doorway sits behind it, three treads on its inner face,
   * and `trim` ([a0, a1, material] in left-side hull angles) carries the cheat lines across it.
   */
  function airstair({ z0, z1, upper, lower, lift = 0.03, trim = [] }, materials) {
    const a0 = Math.PI - upper, a1 = Math.PI + lower, zm = (z0 + z1) / 2, hinge = hull(zm, a1, lift);
    part(skin(z0, z1, a0, a1, 0.012, 4, 8), materials.dark);
    const stair = new THREE.Group(); stair.name = 'airstair door'; stair.position.copy(hinge); group.add(stair);
    part(skin(z0, z1, a0, a1, lift, 4, 10).translate(-hinge.x, -hinge.y, -hinge.z), materials.paint, stair);
    for (const [t0, t1, material] of trim) part(skin(z0, z1, t0, t1, lift + 0.004, 2, 3).translate(-hinge.x, -hinge.y, -hinge.z), material, stair);
    for (let i = 1; i <= 3; i++) {
      const p = hull(zm, mix(a0, a1, i / 4), lift).sub(hinge);
      const tread = part(new THREE.BoxGeometry(0.16, 0.03, (z1 - z0) * 0.8), materials.dark, stair, 'airstair tread'); tread.position.set(p.x + 0.08, p.y, 0);
    }
    return stair;
  }
  /**
   * A turbofan from its inlet at `z` aft over `length`: a fixed fan cowl, a translating reverser sleeve ('thrust
   * reverser', `travel` metres aft when open) over dark cascades ('reverser cascade'), a metal inlet lip and dark duct,
   * a spinning 'turbofan fan' (blades and spinner batched inside it), and a core nozzle with its plug. Cowl and sleeve
   * take `materials.paint`, so liveries reach them.
   */
  function turbofan({ x, y, z, radius: R, length: L, blades = 20, split = 0.45 }, materials) {
    const r = t => R * (1.03 + 0.07 * Math.sin(Math.PI * Math.min(1, t * 1.6)) - 0.3 * t * t);
    const cowl = (t0, t1, rows, parent) => part(grid(rows, 32, (u, v) => {
      const t = mix(t0, t1, u), a = v * Math.PI * 2;
      return new THREE.Vector3(x + r(t) * Math.cos(a), y + r(t) * Math.sin(a), z + t * L);
    }), materials.paint, parent);
    cowl(0, split, 10);
    const sleeve = new THREE.Group(); sleeve.name = 'thrust reverser'; group.add(sleeve);
    cowl(split, 1, 12, sleeve);
    part(new THREE.CylinderGeometry(r(split) * 0.93, r(split) * 0.93, L * 0.2, 32, 1, true).rotateX(Math.PI / 2).translate(x, y, z + L * (split + 0.1)), materials.dark, group, 'reverser cascade');
    part(new THREE.TorusGeometry(R, R * 0.055, 8, 36).translate(x, y, z), materials.metal);
    part(new THREE.CylinderGeometry(R * 0.985, R * 0.985, L * 0.3, 32, 1, true).rotateX(Math.PI / 2).translate(x, y, z + L * 0.15), materials.dark);
    part(new THREE.CircleGeometry(R * 0.98, 32).translate(x, y, z + L * 0.28), materials.dark);
    const fan = new THREE.Group(); fan.name = 'turbofan fan'; fan.position.set(x, y, z + R * 0.3); group.add(fan);
    for (let i = 0; i < blades; i++) {
      const a = i * Math.PI * 2 / blades, blade = part(new THREE.BoxGeometry(R * 0.17, R * 0.72, R * 0.03), materials.metal, fan);
      blade.position.set(-Math.sin(a) * R * 0.55, Math.cos(a) * R * 0.55, 0); blade.rotation.set(0, 0.5, a);
    }
    part(new THREE.ConeGeometry(R * 0.24, R * 0.5, 24).rotateX(-Math.PI / 2).translate(0, 0, -R * 0.15), materials.metal, fan); // one draw with the blades
    batchStaticMeshes(fan);
    const core = r(1) * 0.66;
    part(new THREE.CylinderGeometry(core * 0.82, core, L * 0.24, 28, 1, true).rotateX(Math.PI / 2).translate(x, y, z + L * 1.09), materials.metal);
    part(new THREE.ConeGeometry(core * 0.62, L * 0.26, 24).rotateX(Math.PI / 2).translate(x, y, z + L * 1.3), materials.dark);
    return { fan, sleeve, travel: L * 0.18 };
  }
  /** A ground-spoiler panel on a wing's upper skin, hinged at its leading edge, painted on top over a grey well. */
  function spoiler(spec, t0, t1, u0, u1, material, wellMaterial) {
    const point = (t, u) => sectionPoint(spec, t, u, true).add(new THREE.Vector3(0, 0.012, 0));
    const hinge = point(t0, u0), axis = point(t1, u0).sub(hinge).normalize();
    if (axis.x < 0) axis.negate();
    const pivot = new THREE.Group(); pivot.name = 'ground spoiler'; pivot.position.copy(hinge); group.add(pivot);
    const geometry = grid(6, 3, (u, v) => point(mix(t0, t1, u), mix(u0, u1, v)).sub(hinge), (spec.side ?? 1) < 0);
    part(geometry, material, pivot); part(geometry.clone().translate(0, -0.02, 0), wellMaterial, pivot);
    return { pivot, axis };
  }
  return { surfaces, panels, slats, slat, doors, gearDoor, station, hull, part, grid, skin, fuselage, rod, ellipsoid, airfoil, sectionPoint, surfaceGeometry, liftingSurface, propeller, porthole, stripe, pod, airstair, turbofan, spoiler };
}

/**
 * Drives flaps, ailerons, elevators and rudder from the flight state's attitude (or, aerobatic, body) rates, as the fleet builder does:
 * flaps run at about 0.22 rad/s to their 15° stages; the rest follow bank, pitch and uncoordinated heading rates.
 */
export function createSurfaceAnimator(surfaces, { aerobatic = false, slats = [] } = {}) {
  let flapAngle = 0, previous = null;
  const deflection = { ailerons: 0, elevators: 0, rudder: 0 };
  return function update(dt, state = {}) {
    if (dt > 0) {
      previous ??= { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
      const delta = key => Math.atan2(Math.sin((state[key] ?? 0) - previous[key]), Math.cos((state[key] ?? 0) - previous[key])) / dt;
      const active = state.grounded || state.crashed ? 0 : 1, ease = (a, b) => mix(a, b, 1 - Math.exp(-8 * dt));
      // Free-attitude (aerobatic) types read the body rates: bank, pitch and heading lose meaning when inverted.
      const rates = state.bodyRates;
      deflection.ailerons = ease(deflection.ailerons, clamp((aerobatic ? rates?.roll ?? 0 : delta('bank')) * 0.45, -0.4, 0.4) * active);
      deflection.elevators = ease(deflection.elevators, clamp(-(aerobatic ? rates?.pitch ?? 0 : delta('pitch')) * 1.3, -0.4, 0.4) * active);
      deflection.rudder = ease(deflection.rudder, clamp((aerobatic ? rates?.yaw ?? 0 : delta('heading') - 9.81 * Math.tan(state.bank ?? 0) / Math.max(state.speed ?? 0, 24)) * 2, -0.35, 0.35) * active);
      previous = { bank: state.bank ?? 0, pitch: state.pitch ?? 0, heading: state.heading ?? 0 };
      // A fresh flight (an approach start, say) begins with its flaps already set, as the gear does.
      const flapTarget = (state.flaps ?? 0) * Math.PI / 12;
      flapAngle = (state.flightTime ?? 1) < 0.05 ? flapTarget : flapAngle + clamp(flapTarget - flapAngle, -dt * 0.22, dt * 0.22);
    }
    for (const [name, list] of Object.entries(surfaces)) for (const s of list) {
      s.angle = name === 'flaps' ? flapAngle : name === 'ailerons' ? -deflection.ailerons * s.side : deflection[name];
      s.pivot.quaternion.setFromAxisAngle(s.axis, s.angle);
      if (s.travel) s.pivot.position.copy(s.base).addScaledVector(s.aft, s.travel * clamp(flapAngle / (Math.PI / 6), 0, 1));
    }
    // Slats deploy fully with the first flap stage.
    const out = clamp(flapAngle / (Math.PI / 12), 0, 1);
    for (const s of slats) { s.pivot.position.copy(s.base).addScaledVector(s.forward, s.travel * out); s.pivot.quaternion.setFromAxisAngle(s.axis, s.droop * out); }
  };
}

/**
 * Retractable gear: each leg is a pivot that folds by `stowAngle` about `axis` (smoothstepped) as the gear position runs
 * from 1 (down) to 0 (up) over about four seconds. On the ground or on a fresh flight it is placed at once; stowed legs hide.
 */
/** How far a gear door stands open (0 shut, 1 open) at a gear position: it opens first and shuts only once the leg is home. */
export function gearDoorOpening(position) { return THREE.MathUtils.smoothstep(position, 0, 0.14); }

export function createRetractableGear(legs, doors = []) {
  let position = 0;
  return {
    update(dt, state = {}) {
      const target = state.gearDown ? 1 : 0;
      if (state.grounded || (state.flightTime ?? 1) < 0.05) position = target;
      else position += clamp(target - position, -dt / 4, dt / 4);
      // The legs wait for their doors: they swing through the rest of the cycle once the doors are open.
      const fold = 1 - THREE.MathUtils.smoothstep(position, doors.length ? 0.1 : 0, 1);
      for (const { pivot, axis, stowAngle } of legs) { pivot.visible = position > 0.001; pivot.quaternion.setFromAxisAngle(axis, stowAngle * fold); }
      const open = gearDoorOpening(position);
      for (const { pivot, angle } of doors) pivot.rotation.z = angle * open;
    },
    get position() { return position; },
  };
}

/**
 * Engine-out rotors. Engines are numbered from the left wingtip to the right (src/systems.js), so each rotor is matched
 * to its engine by its x position. A dead engine's rotor winds down to a windmill turned by the airflow; a propeller
 * then auto-feathers after a few seconds (blades turned edge-on, `featherAxis` of each 'blade' / 'blade tip' mesh) and
 * stops. Each propeller's blur disc gets its own material so a stopped one shows no blur beside a running one.
 * state.engines is the per-engine running flags (missing: all running).
 */
export function createPropDrive(rotors, { feather = true, featherAxis = 'x', dirs = rotors.map(() => 1), disc = 0.22 } = {}) {
  const rank = rotors.map((_, i) => i).sort((a, b) => rotors[a].position.x - rotors[b].position.x), engineOf = [];
  rank.forEach((rotor, engine) => { engineOf[rotor] = engine; });
  const runs = rotors.map(() => ({ running: 1, feathered: 0, deadFor: 0 }));
  const discs = rotors.map(r => { const d = r.getObjectByName('prop disc'); if (d) d.material = d.material.clone(); return d; });
  const blades = rotors.map(r => { const list = []; r.traverse(o => { if (o.isMesh && /^blade( tip)?$/.test(o.name)) list.push({ mesh: o, pitch: o.rotation[featherAxis] }); }); return list; });
  return {
    update(dt, state, liveRate, spool = 1) {
      rotors.forEach((rotor, i) => {
        const run = runs[i], dead = state.engines ? state.engines[engineOf[i]] === false : false;
        run.deadFor = dead ? run.deadFor + dt : 0;
        if ((state.flightTime ?? 1) < 0.05) { run.running = dead ? 0 : 1; run.feathered = dead && feather ? 1 : 0; }
        run.running += clamp((dead ? 0 : 1) - run.running, -dt / 3, dt / 1.5);
        if (feather) run.feathered += clamp((dead && run.deadFor > 4 ? 1 : 0) - run.feathered, -dt / 2, dt / 2);
        const windmill = Math.min(liveRate, 1.5 + (state.speed ?? 0) * 0.12) * (1 - run.feathered);
        if (!state.crashed) rotor.rotation.z += dt * mix(windmill, liveRate, run.running) * dirs[i];
        for (const { mesh, pitch } of blades[i]) mesh.rotation[featherAxis] = mix(pitch, Math.sign(pitch || 1) * 1.45, run.feathered);
        if (discs[i]) discs[i].material.opacity = state.crashed ? 0 : THREE.MathUtils.smoothstep(spool, 0.2, 0.7) * disc * run.running;
      });
    },
    running(i) { return runs[i].running; },
    feathered(i) { return runs[i].feathered; },
  };
}

/**
 * Cabin glass: a copy of an airframe's glass for its passenger windows that glows warm after dark. Its nightGlow is
 * the emissive intensity at full darkness; src/aircraft.js nightGlow() drives every such material from the world's LIT.
 */
export function cabinGlass(glass, glow = 1.1) {
  const m = glass.clone(); m.emissive = new THREE.Color('hsl(36, 88%, 64%)'); m.emissiveIntensity = 0; m.userData.nightGlow = glow;
  return m;
}
