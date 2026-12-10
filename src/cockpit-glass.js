import * as THREE from 'three';

// Canopy glass for the modelled cockpits: a windscreen pane with faint smudges and a vignette at the frame edges,
// a sun glare that blooms on the glass where the eye's line to the sun crosses it (and lights the smudges up),
// and wiper arms that sweep in rain and park when it stops. Shared by every deck; camera-rig local, so the
// sun's world direction is turned into the airframe's frame with the flight state's quaternion.

const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const finite = value => typeof value === 'number' && Number.isFinite(value);

/** Wiper motion: cycles per second in rain, the swept angle, and how fast an arm parks when the rain stops. */
export const WIPER = Object.freeze({ hz: 0.9, sweep: 1.25, park: 2.5 });

/**
 * Where the eye's line toward `sunLocal` (a unit vector in the rig's frame, -z ahead) meets a pane whose bottom
 * edge is at (y, z) and which leans back by `tilt` (rad, negative = top farther away), in pane coordinates:
 * `u` across (-1…1 over the width), `v` up (0…1 over the height), or null when the sun is behind the pilot.
 */
export function glarePoint(sunLocal, { width, height, y, z, tilt = 0 }) {
  if (!sunLocal || !(sunLocal.z < -1e-4)) return null;
  // The pane's plane: points P = B + s * up + t * right, with up = (0, cos tilt, sin tilt) from the bottom edge B.
  const upY = Math.cos(tilt), upZ = Math.sin(tilt);
  // Solve ray r * sun = B + s * up (in the y/z plane) for r and s: r*sy = y + s*upY; r*sz = z + s*upZ.
  const det = sunLocal.y * upZ - sunLocal.z * upY;
  if (Math.abs(det) < 1e-6) return null;
  const r = (y * upZ - z * upY) / det;
  if (r <= 0) return null;
  const s = (y * sunLocal.z - z * sunLocal.y) / det;
  const v = s / height, u = (sunLocal.x * r) / (width / 2);
  return { u, v, r, inside: Math.abs(u) <= 1 && v >= 0 && v <= 1 };
}

/** Glare strength 0…1 from the sky's sun, the pilot's view of it and the weather; smudges light up with it. */
export function glareStrength(point, sky, wetness = 0) {
  if (!point || !sky) return 0;
  const sunUp = clamp(Number(sky.sunUp ?? 1), 0, 1), night = clamp(Number(sky.night ?? 0), 0, 1);
  const edge = smooth(1.15, 0.85, Math.abs(point.u)) * smooth(-0.12, 0.08, point.v) * smooth(1.12, 0.92, point.v);
  return clamp(sunUp * (1 - night) * (1 - clamp(wetness, 0, 1)) * edge, 0, 1);
}

/** Wiper arm angle for a time in rain, and the eased park angle when dry. */
export function wiperAngle(time, wetness, current = 0, dt = 1 / 60) {
  if (wetness > 0.01) return (1 - Math.cos(time * WIPER.hz * Math.PI * 2)) / 2 * WIPER.sweep;
  return current + (0 - current) * Math.min(1, dt * WIPER.park);
}

function smudgeTexture(seed = 7) {
  const size = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  let state = seed; const rand = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  ctx.clearRect(0, 0, size, size);
  // Vignette toward the frames and a faint cool tint.
  const vignette = ctx.createRadialGradient(size / 2, size * 0.55, size * 0.2, size / 2, size * 0.5, size * 0.78);
  vignette.addColorStop(0, 'rgba(70, 90, 110, 0.02)'); vignette.addColorStop(0.7, 'rgba(20, 30, 40, 0.08)'); vignette.addColorStop(1, 'rgba(10, 18, 26, 0.16)');
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, size, size);
  // A soft reflection band, as the glareshield and sky reflect in raked glass.
  const band = ctx.createLinearGradient(0, size * 0.7, size, size * 0.2);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.45, 'rgba(255,255,255,0.05)'); band.addColorStop(0.55, 'rgba(255,255,255,0.05)'); band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band; ctx.fillRect(0, 0, size, size);
  // Smudges and a few fine scratches.
  for (let i = 0; i < 26; i++) {
    const x = rand() * size, y = rand() * size, r = 20 + rand() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${0.03 + rand() * 0.05})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) { const x = rand() * size, y = rand() * size, a = rand() * Math.PI, l = 40 + rand() * 160; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
function glareTexture() {
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 246, 225, 1)'); g.addColorStop(0.18, 'rgba(255, 228, 180, 0.7)'); g.addColorStop(0.45, 'rgba(255, 200, 140, 0.22)'); g.addColorStop(1, 'rgba(255, 190, 130, 0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

/**
 * Adds the pane, the glare and the wipers to a deck. `pane`: width, height, bottom-edge y and z, tilt, centre x.
 * `wipers`: [{ x, y, z, length, rest }] pivots (y and z default to the pane's bottom edge). Returns the glass with
 * `update(state, extras, dt)`; the deck calls it from its own update with the same extras main.js passes.
 */
function paneGeometry(width, topWidth, height) {
  const g = new THREE.BufferGeometry(), hw = width / 2, ht = topWidth / 2, hh = height / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-hw, -hh, 0, hw, -hh, 0, ht, hh, 0, -ht, hh, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}

export function addCockpitGlass(root, pane, wipers = []) {
  const { width, height, y, z, tilt = 0, centre = 0, topWidth = width } = pane;
  const group = new THREE.Group(); group.name = 'canopy glass'; root.add(group);
  const hasDocument = typeof document !== 'undefined';
  const paneMaterial = new THREE.MeshBasicMaterial({ color: '#e8eef3', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, map: hasDocument ? smudgeTexture() : null });
  const paneMesh = new THREE.Mesh(paneGeometry(width, topWidth, height), paneMaterial);
  paneMesh.name = 'windscreen pane'; paneMesh.frustumCulled = false; paneMesh.renderOrder = 10;
  paneMesh.position.set(centre, y + Math.cos(tilt) * height / 2, z + Math.sin(tilt) * height / 2); paneMesh.rotation.x = tilt; group.add(paneMesh);
  const glareMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, map: hasDocument ? glareTexture() : null });
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glareMaterial); glare.name = 'sun glare'; glare.frustumCulled = false; glare.renderOrder = 11; glare.visible = false; group.add(glare);
  const ghost = new THREE.Mesh(glare.geometry, glareMaterial.clone()); ghost.material.color.set('#8fc4ff'); ghost.name = 'glare ghost'; ghost.frustumCulled = false; ghost.renderOrder = 11; ghost.visible = false; group.add(ghost);
  // Parked on the pane while hidden, so a near-plane sweep of the deck never finds them at the eye.
  glare.position.copy(paneMesh.position); ghost.position.copy(paneMesh.position);
  const arm = new THREE.MeshStandardMaterial({ color: '#111416', roughness: 0.7, metalness: 0.3 });
  const arms = wipers.map(w => {
    const pivot = new THREE.Group(); pivot.name = 'wiper'; pivot.position.set(centre + w.x, w.y ?? y + 0.02, w.z ?? z + 0.03); pivot.rotation.z = w.rest ?? 0; group.add(pivot);
    const length = w.length ?? 0.7;
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(length, 0.022, 0.012), arm); armMesh.name = 'wiper arm'; armMesh.frustumCulled = false; armMesh.position.x = length / 2; pivot.add(armMesh);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(length * 0.82, 0.012, 0.022), arm); blade.name = 'wiper blade'; blade.frustumCulled = false; blade.position.set(length * 0.56, 0.014, 0.004); pivot.add(blade);
    return { pivot, rest: w.rest ?? 0, angle: 0 };
  });
  const sunLocal = new THREE.Vector3(), inverse = new THREE.Quaternion();
  const glass = {
    group, pane: paneMesh, glare, ghost, wipers: arms, strength: 0, point: null,
    update(state, extras, dt = 1 / 60) {
      const sky = extras?.sky, wetness = clamp(Number(extras?.wetness) || 0, 0, 1), time = finite(extras?.time) ? extras.time : 0;
      let point = null;
      if (sky?.sun && state?.quaternion?.isQuaternion) {
        inverse.copy(state.quaternion).invert();
        sunLocal.set(Number(sky.sun.x) || 0, Number(sky.sun.y) || 0, Number(sky.sun.z) || 0).applyQuaternion(inverse);
        point = glarePoint(sunLocal, pane);
      }
      const strength = glareStrength(point, sky, wetness);
      glass.strength = strength; glass.point = point;
      glare.visible = ghost.visible = strength > 0.01;
      if (glare.visible) {
        const px = centre + point.u * width / 2, py = y + Math.cos(tilt) * point.v * height, pz = z + Math.sin(tilt) * point.v * height + 0.01;
        glare.position.set(px, py, pz); glare.rotation.x = tilt; const size = 0.45 + strength * 0.7; glare.scale.set(size, size, 1); glareMaterial.opacity = 0.3 + strength * 0.5;
        // A smaller ghost mirrored through the pane's centre, as lens elements and layered glass do.
        ghost.position.set(centre - point.u * width * 0.25, y + Math.cos(tilt) * height * (0.5 - (point.v - 0.5) * 0.5), pz); ghost.rotation.x = tilt; ghost.scale.set(size * 0.3, size * 0.3, 1); ghost.material.opacity = 0.06 + strength * 0.14;
      }
      paneMaterial.opacity = 0.3 + strength * 0.45;
      for (const w of arms) { w.angle = wiperAngle(time, wetness, w.angle, dt); w.pivot.rotation.z = w.rest + w.angle; }
    },
  };
  root.userData.glass = glass;
  return glass;
}
