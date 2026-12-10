import * as THREE from 'three';

// What you see of your own aircraft from the seat. The cockpit view hides the airframe, so until now the windows
// showed only the world: no nose, no propeller, no wing beside you. This module builds the parts of the aircraft a
// pilot sees from the eye point, fitted to each deck's cabin: the cowling and the spinning propeller disc ahead of
// the piston types, the high wing and its struts overhead or the low wing beside you with ailerons and flaps that
// move with the controls, engine nacelles with their own propellers on the twins, the fighter's long nose and its
// wing roots, the helicopter's rotor disc blurring overhead with the skids in the chin windows, the trike's wing,
// the gyro's rotor, and the airship's hull filling the sky above the gondola. Rig-local like the decks (the eye
// at the origin, -z ahead), but attached beside the deck rather than inside it, because a wing alongside the
// pilot runs past the eye's plane; every part stays more than a metre from the eye, so the near plane never cuts it.

/** Propeller spin (rad/s) at idle and at full power, and how fast a stopped engine's prop winds down. */
export const PROP = Object.freeze({ idle: 14, full: 95, decay: 12, blur: 0.42 });
/** Rotor spin (rad/s) at full rotor speed. */
export const ROTOR = Object.freeze({ spin: 22, blur: 0.22 });
/** Control surface travel: aileron and flap deflection per step (rad). */
export const SURFACES = Object.freeze({ aileron: 0.38, flapStep: Math.PI / 12 });
/** Dial-deck types that have a propeller ahead of (or beside) the cabin. */
export const PROP_TYPES = Object.freeze(['trainer', 'bush', 'utility', 'twin', 'pushpull', 'canard', 'racer', 'motorglider', 'amphibian', 'warbird', 'aerobatic', 'biplane']);

const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = THREE.MathUtils.clamp;

function part(geometry, material, parent, name) {
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.frustumCulled = false; parent.add(mesh); return mesh;
}

/** A wing panel: an airfoil (rounded leading edge, sharp trailing edge) extruded along the span, tapered toward the tip. */
export function wingGeometry(span, chord, thickness, taper = 0.75) {
  const shape = new THREE.Shape(), c = chord, t = thickness;
  shape.moveTo(-c / 2, 0);
  shape.bezierCurveTo(-c / 2, t * 0.65, -c * 0.2, t * 0.6, c * 0.5, 0.004);
  shape.bezierCurveTo(-c * 0.2, -t * 0.35, -c / 2, -t * 0.3, -c / 2, 0);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 8 });
  // Taper: scale the chord and thickness toward the tip (local z runs along the span).
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = 1 - (1 - taper) * pos.getZ(i) / span; pos.setX(i, pos.getX(i) * k); pos.setY(i, pos.getY(i) * k); }
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns an extruded wing so its span runs out to `side` and its leading edge faces ahead (the right wing is the left one mirrored). */
function turnWing(mesh, side, dihedral = 0) {
  mesh.rotation.order = 'ZYX'; mesh.rotation.y = -Math.PI / 2; mesh.rotation.z = side * dihedral; if (side > 0) mesh.scale.z = -1;
  return mesh;
}

/** A propeller: spinner, the blades, and the translucent disc the eye sees them blur into. */
function makeProp(parent, { x, y, z, radius, blades = 2, materials }) {
  const group = new THREE.Group(); group.name = 'propeller'; group.position.set(x, y, z); parent.add(group);
  part(new THREE.ConeGeometry(radius * 0.13, radius * 0.4, 14), materials.spinner, group, 'spinner').rotation.x = -Math.PI / 2;
  const hub = new THREE.Group(); hub.name = 'prop hub'; group.add(hub);
  for (let i = 0; i < blades; i++) {
    const blade = part(new THREE.BoxGeometry(radius * 0.12, radius * 0.92, 0.03), materials.blade, hub, 'prop blade');
    blade.position.y = radius * 0.54; blade.rotation.y = 0.35; blade.rotation.z = 0;
    const holder = new THREE.Group(); holder.rotation.z = i * Math.PI * 2 / blades; holder.add(blade); hub.add(holder);
  }
  const disc = part(new THREE.CircleGeometry(radius, 40), materials.disc, group, 'prop disc'); disc.position.z = -0.01;
  return { group, hub, disc, spin: null };
}

/** A main rotor: mast, hub, blades and the translucent disc overhead. */
function makeRotor(parent, { x, y, z, radius, blades = 3, mast = 0.5, materials }) {
  const group = new THREE.Group(); group.name = 'rotor'; group.position.set(x, y, z); parent.add(group);
  part(new THREE.CylinderGeometry(0.07, 0.09, mast, 10), materials.dark, group, 'rotor mast').position.y = -mast / 2;
  part(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 12), materials.dark, group, 'rotor hub');
  const hub = new THREE.Group(); hub.name = 'rotor head'; group.add(hub);
  for (let i = 0; i < blades; i++) {
    const holder = new THREE.Group(); holder.rotation.y = i * Math.PI * 2 / blades; hub.add(holder);
    const blade = part(new THREE.BoxGeometry(radius * 0.95, 0.03, 0.28), materials.blade, holder, 'rotor blade'); blade.position.x = radius * 0.525;
  }
  const disc = part(new THREE.CircleGeometry(radius, 48), materials.rotorDisc, group, 'rotor disc'); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04;
  return { group, hub, disc, spin: 0 };
}

/**
 * Builds the exterior for a deck. `kind`: 'dial' (style highwing/lowwing/bubble, engines 1 or 2, prop true/false),
 * 'fighter', 'rotorcraft', 'trike', 'gyro' or 'airship'. `C` is the aircraft centreline's x in rig space.
 * Returns the group with `update(state, inputs)`; the deck stores it as `root.userData.exterior` and the rig adds it
 * beside the deck.
 */
export function addCockpitExterior(root, { kind = 'dial', style = 'highwing', engines = 1, prop = true, C = 0, paint = '#e9e6dd', stripe = '#1d4f91' } = {}) {
  const group = new THREE.Group(); group.name = 'own aircraft';
  const materials = {
    paint: new THREE.MeshStandardMaterial({ color: paint, roughness: 0.45, metalness: 0.1 }),
    stripe: new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.45, metalness: 0.1 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: 0.6, metalness: 0.3 }),
    spinner: new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.3, metalness: 0.7 }),
    blade: new THREE.MeshStandardMaterial({ color: '#1a1c1f', roughness: 0.5, metalness: 0.2, transparent: true, opacity: 0.85 }),
    disc: new THREE.MeshBasicMaterial({ color: '#1a1c1f', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    rotorDisc: new THREE.MeshBasicMaterial({ color: '#15171a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    envelope: new THREE.MeshStandardMaterial({ color: '#d9d4c4', roughness: 0.75, metalness: 0, side: THREE.DoubleSide }),
  };
  const props = [], rotors = [], ailerons = [], flaps = [];

  /** A wing from the root outward on one side, with a flap inboard and an aileron outboard on its trailing edge. */
  function wing(side, { rootX, y, z, span, chord, thickness, dihedral = 0.03, taper = 0.72, surfaces = true }) {
    const panel = part(wingGeometry(span, chord, thickness, taper), materials.paint, group, 'wing');
    panel.position.set(C + side * rootX, y, z); turnWing(panel, side, dihedral);
    // Along the span the chord tapers about the mid-chord line, so the trailing edge creeps forward toward the tip.
    const at = s => ({ k: 1 - (1 - taper) * s / span, y: y + Math.sin(dihedral) * s });
    const band = at(span * 0.62), stripeBand = part(new THREE.BoxGeometry(0.3, thickness * 0.5, chord * 0.9 * band.k), materials.stripe, group, 'wing stripe');
    stripeBand.position.set(C + side * (rootX + span * 0.62), band.y + 0.002, z); stripeBand.rotation.z = side * dihedral;
    if (!surfaces) return panel;
    const hinge = (from, to, depth, name, store) => {
      const mid = at((from + to) / 2), pivot = new THREE.Group(); pivot.name = `${name} hinge`; pivot.rotation.order = 'ZYX';
      pivot.position.set(C + side * (rootX + (from + to) / 2), mid.y - thickness * 0.08, z + chord * 0.5 * mid.k - depth * 0.15); pivot.rotation.z = side * dihedral; group.add(pivot);
      const surface = part(new THREE.BoxGeometry(to - from, thickness * 0.28 * mid.k, depth), materials.paint, pivot, name); surface.position.z = depth / 2;
      store.push({ pivot, side }); return pivot;
    };
    hinge(0.25, span * 0.5, chord * 0.3, 'flap', flaps);
    hinge(span * 0.54, span * 0.97, chord * 0.26, 'aileron', ailerons);
    return panel;
  }
  /** A cowling ahead of the windscreen, sloping down to the spinner. */
  function cowl({ x, y, z, length, width, height, taper = 0.7 }) {
    const geometry = new THREE.BoxGeometry(width, height, length);
    const pos = geometry.attributes.position;
    // The front face narrows and its underside rises toward the spinner; the top line stays nearly level so the eye sees it over the glareshield.
    for (let i = 0; i < pos.count; i++) { if (pos.getZ(i) >= 0) continue; const y = pos.getY(i); pos.setX(i, pos.getX(i) * taper); pos.setY(i, y > 0 ? y * 0.92 : y * 0.6); }
    geometry.computeVertexNormals();
    const mesh = part(geometry, materials.paint, group, 'cowling'); mesh.position.set(x, y, z - length / 2);
    const seam = part(new THREE.BoxGeometry(width * 0.98, 0.02, 0.05), materials.dark, group, 'cowl seam'); seam.position.set(x, y + height / 2 - 0.02, z - length * 0.45);
    return mesh;
  }

  if (kind === 'dial') {
    if (style === 'highwing') {
      // The wing sits on the roof: its underside shows above the side windows, the struts run down to the sills.
      for (const side of [-1, 1]) {
        wing(side, { rootX: 1.7, y: 1.66, z: -1.75, span: 3.9, chord: 1.5, thickness: 0.17, dihedral: 0.02 });
        const strut = part(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), materials.dark, group, 'strut'); strut.position.set(C + side * 3.3, 1.5, -1.06); strut.rotation.z = side * 0.7;
      }
      cowl({ x: C, y: -0.5, z: -2.05, length: 1.55, width: 1.1, height: 0.66 });
      if (prop) props.push(makeProp(group, { x: C, y: -0.5, z: -3.66, radius: 1.0, materials }));
    } else if (style === 'lowwing') {
      // The wing runs out below the sill: its top shows out of the side windows looking down.
      for (const side of [-1, 1]) wing(side, { rootX: 1.7, y: -1.35, z: -0.75, span: 3.8, chord: 1.6, thickness: 0.2, dihedral: 0.09 });
      cowl({ x: C, y: -0.5, z: -2.05, length: 1.6, width: 1.1, height: 0.66 });
      if (engines === 2) {
        for (const side of [-1, 1]) {
          const nacelle = part(new THREE.CylinderGeometry(0.36, 0.4, 1.6, 14), materials.paint, group, 'nacelle'); nacelle.position.set(C + side * 2.6, -1.1, -1.15); nacelle.rotation.x = Math.PI / 2;
          if (prop) props.push(makeProp(group, { x: C + side * 2.6, y: -1.1, z: -1.98, radius: 0.85, materials }));
        }
      } else if (prop) props.push(makeProp(group, { x: C, y: -0.5, z: -3.7, radius: 1.0, materials }));
    } else {
      // Bubble canopy: a long nose, the wing root beside the pilot at shoulder height, no roof.
      for (const side of [-1, 1]) wing(side, { rootX: 1.55, y: -1.1, z: -0.3, span: 3.6, chord: 1.7, thickness: 0.22, dihedral: 0.08 });
      cowl({ x: C, y: -0.72, z: -2.0, length: 2.3, width: 1.0, height: 0.7, taper: 0.6 });
      if (prop) props.push(makeProp(group, { x: C, y: -0.72, z: -4.35, radius: 1.1, blades: 3, materials }));
    }
  } else if (kind === 'fighter') {
    // The long nose runs away below the HUD with its pitot boom; the wing roots show over the shoulder, behind the seat.
    const grey = new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.55, metalness: 0.25 });
    const nose = part(new THREE.CylinderGeometry(0.2, 0.62, 4.0, 16), grey, group, 'nose'); nose.position.set(0, -1.05, -4.2); nose.rotation.x = -Math.PI / 2;
    const radome = part(new THREE.ConeGeometry(0.2, 1.2, 16), materials.dark, group, 'radome'); radome.position.set(0, -1.05, -6.8); radome.rotation.x = -Math.PI / 2;
    const boom = part(new THREE.CylinderGeometry(0.02, 0.025, 1.4, 8), materials.dark, group, 'pitot boom'); boom.position.set(0, -1.05, -8.1); boom.rotation.x = Math.PI / 2;
    const panelLine = part(new THREE.BoxGeometry(1.1, 0.02, 0.04), materials.dark, group, 'nose seam'); panelLine.position.set(0, -0.5, -3.0);
    const chine = part(new THREE.BoxGeometry(1.6, 0.06, 4.2), grey, group, 'chine'); chine.position.set(0, -1.0, -4.2);
    for (const side of [-1, 1]) {
      const panel = part(wingGeometry(4.2, 3.2, 0.26, 0.4), materials.paint, group, 'wing'); panel.position.set(side * 1.3, -1.2, 2.4); turnWing(panel, side, 0.02);
      const intake = part(new THREE.BoxGeometry(0.7, 0.8, 1.6), materials.dark, group, 'intake'); intake.position.set(side * 1.45, -1.55, 1.0);
    }
  } else if (kind === 'rotorcraft') {
    // The disc blurs overhead through the roof glass; the skids ride below the chin windows.
    rotors.push(makeRotor(group, { x: C, y: 2.45, z: 0.6, radius: 5.2, blades: 3, mast: 0.6, materials }));
    part(new THREE.BoxGeometry(1.4, 0.5, 1.6), materials.paint, group, 'rotor fairing').position.set(C, 1.95, 0.6);
    for (const side of [-1, 1]) {
      const skid = part(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 10), materials.dark, group, 'skid'); skid.position.set(C + side * 1.15, -2.75, -0.4); skid.rotation.x = Math.PI / 2;
      const toe = part(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10), materials.dark, group, 'skid toe'); toe.position.set(C + side * 1.15, -2.55, -2.42); toe.rotation.x = Math.PI / 2 + 0.9;
      for (const z of [-1.6, 0.8]) { const leg = part(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), materials.dark, group, 'skid leg'); leg.position.set(C + side * 0.9, -2.15, z); leg.rotation.z = side * 0.45; }
    }
    const chin = part(new THREE.BoxGeometry(1.9, 0.3, 1.1), materials.paint, group, 'chin fairing'); chin.position.set(C, -2.2, -1.9);
  } else if (kind === 'trike') {
    // The hang-glider wing overhead on its kingpost, the pusher prop behind the seat.
    for (const side of [-1, 1]) wing(side, { rootX: 1.1, y: 2.2, z: 0.3, span: 4.6, chord: 2.6, thickness: 0.12, dihedral: 0.06, taper: 0.3, surfaces: false });
    const keel = part(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 8), materials.dark, group, 'keel'); keel.position.set(0, 2.16, 0.3); keel.rotation.x = Math.PI / 2;
    const post = part(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), materials.dark, group, 'kingpost'); post.position.set(0, 2.75, 0.4);
    props.push(makeProp(group, { x: 0, y: 0.3, z: 1.6, radius: 0.8, blades: 3, materials }));
  } else if (kind === 'gyro') {
    rotors.push(makeRotor(group, { x: 0, y: 2.0, z: 0.4, radius: 4.2, blades: 2, mast: 0.9, materials }));
    props.push(makeProp(group, { x: 0, y: 0.1, z: 1.7, radius: 0.85, blades: 3, materials }));
  } else if (kind === 'airship') {
    // The envelope fills the sky above the gondola's windows: a long hull sweeping forward and back.
    const hull = part(new THREE.CylinderGeometry(9.5, 9.5, 48, 40, 1, true, Math.PI * 1.62, Math.PI * 0.76), materials.envelope, group, 'envelope');
    hull.position.set(C, 11.0, -4); hull.rotation.x = Math.PI / 2;
    const nose = part(new THREE.SphereGeometry(9.5, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), materials.envelope, group, 'envelope nose'); nose.position.set(C, 11.0, -28); nose.rotation.x = -Math.PI / 2;
    for (const side of [-1, 1]) { const strut = part(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 8), materials.dark, group, 'gondola strut'); strut.position.set(C + side * 2.3, 2.0, -0.4); strut.rotation.z = side * 0.3; }
  }

  let lastTime = null;
  const exterior = {
    group, props, rotors, ailerons, flaps, materials,
    update(state, inputs) {
      const time = finite(state?.flightTime) ? state.flightTime : null;
      const dt = time === null || lastTime === null ? 1 / 60 : clamp(time - lastTime, 0, 0.5); lastTime = time;
      const throttle = clamp(Number(state?.throttle) || 0, 0, 1), running = !state?.crashed && (state?.engineRunning ?? true);
      for (const p of props) {
        const target = running ? PROP.idle + (PROP.full - PROP.idle) * throttle : 0;
        // A deck created with the engine running starts at speed; from then on the prop winds up and down with the throttle.
        p.spin = p.spin === null ? target : target > p.spin ? Math.min(target, p.spin + dt * 60) : Math.max(target, p.spin - dt * PROP.decay);
        p.hub.rotation.z += p.spin * dt;
        const blur = clamp((p.spin - PROP.idle * 0.6) / (PROP.full * 0.6), 0, 1);
        p.disc.material.opacity = blur * PROP.blur; for (const h of p.hub.children) h.children[0].material.opacity = 0.85 - blur * 0.55;
      }
      const rotorSpeed = clamp(Number(state?.rotorSpeed) || 0, 0, 1.2);
      for (const r of rotors) {
        r.spin = rotorSpeed * ROTOR.spin; r.hub.rotation.y -= r.spin * dt;
        const blur = clamp((rotorSpeed - 0.25) / 0.6, 0, 1); r.disc.material.opacity = blur * ROTOR.blur; for (const h of r.hub.children) h.children[0].material.opacity = 0.85 - blur * 0.6;
      }
      const roll = clamp(Number(inputs?.roll) || 0, -1, 1), flapSteps = [0, 1, 2].includes(state?.flaps) ? state.flaps : 0;
      for (const a of ailerons) a.pivot.rotation.x = -a.side * roll * SURFACES.aileron;
      for (const f of flaps) f.pivot.rotation.x = flapSteps * SURFACES.flapStep;
    },
  };
  // Blades carry their own material copies so each prop blurs on its own.
  for (const p of props) for (const h of p.hub.children) h.children[0].material = materials.blade.clone();
  for (const r of rotors) for (const h of r.hub.children) h.children[0].material = materials.blade.clone();
  for (const p of props) p.disc.material = materials.disc.clone();
  for (const r of rotors) r.disc.material = materials.rotorDisc.clone();
  root.userData.exterior = exterior;
  return exterior;
}

/** The nearest distance from the eye (the rig origin) to any part of the exterior, for the near-plane check. */
export function nearestPoint(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3(), eye = new THREE.Vector3();
  let nearest = Infinity;
  group.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); nearest = Math.min(nearest, box.distanceToPoint(eye)); });
  return nearest;
}
