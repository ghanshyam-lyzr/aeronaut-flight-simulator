import * as THREE from 'three';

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
  /** The whole fuselage as one smooth loft. */
  const fuselage = (material, rows = 72, cols = 44) => part(grid(rows, cols, (u, v) => hull(mix(stations[0][0], stations.at(-1)[0], u), v * Math.PI * 2)), material);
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
    for (const [, t0, t1] of movable) { if (t0 > edge) part(surfaceGeometry(spec, edge, t0, hingeAt, 1, 3), material); edge = t1; }
    if (edge < 1) part(surfaceGeometry(spec, edge, 1, hingeAt, 1, 3), material);
    for (const [name, t0, t1, side = 1] of movable) {
      const h0 = sectionPoint(spec, t0, hingeAt, true).add(sectionPoint(spec, t0, hingeAt, false)).multiplyScalar(0.5);
      const h1 = sectionPoint(spec, t1, hingeAt, true).add(sectionPoint(spec, t1, hingeAt, false)).multiplyScalar(0.5);
      const axis = h1.clone().sub(h0).normalize();
      if (spec.vertical ? axis.y < 0 : axis.x < 0) axis.negate();
      const pivot = new THREE.Group(); pivot.name = name; pivot.position.copy(h0); group.add(pivot);
      part(surfaceGeometry(spec, t0, t1, hingeAt + 0.006, 1, 8).translate(-h0.x, -h0.y, -h0.z), movingMaterial, pivot);
      surfaces[KINDS[name]].push({ pivot, axis, side, angle: 0 });
    }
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
  return { surfaces, station, hull, part, grid, skin, fuselage, rod, ellipsoid, airfoil, sectionPoint, surfaceGeometry, liftingSurface, propeller };
}

/**
 * Drives flaps, ailerons, elevators and rudder from the flight state's attitude (or, aerobatic, body) rates, as the fleet builder does:
 * flaps run at about 0.22 rad/s to their 15° stages; the rest follow bank, pitch and uncoordinated heading rates.
 */
export function createSurfaceAnimator(surfaces, { aerobatic = false } = {}) {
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
      flapAngle += clamp((state.flaps ?? 0) * Math.PI / 12 - flapAngle, -dt * 0.22, dt * 0.22);
    }
    for (const [name, list] of Object.entries(surfaces)) for (const s of list) {
      s.angle = name === 'flaps' ? flapAngle : name === 'ailerons' ? -deflection.ailerons * s.side : deflection[name];
      s.pivot.quaternion.setFromAxisAngle(s.axis, s.angle);
    }
  };
}

/**
 * Retractable gear: each leg is a pivot that folds by `stowAngle` about `axis` (smoothstepped) as the gear position runs
 * from 1 (down) to 0 (up) over about four seconds. On the ground or on a fresh flight it is placed at once; stowed legs hide.
 */
export function createRetractableGear(legs) {
  let position = 0;
  return {
    update(dt, state = {}) {
      const target = state.gearDown ? 1 : 0;
      if (state.grounded || (state.flightTime ?? 1) < 0.05) position = target;
      else position += clamp(target - position, -dt / 4, dt / 4);
      const fold = 1 - THREE.MathUtils.smoothstep(position, 0, 1);
      for (const { pivot, axis, stowAngle } of legs) { pivot.visible = position > 0.001; pivot.quaternion.setFromAxisAngle(axis, stowAngle * fold); }
    },
    get position() { return position; },
  };
}
