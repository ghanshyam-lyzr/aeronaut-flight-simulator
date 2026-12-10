import * as THREE from 'three';

// The cabin around the pilot. The decks modelled the panel, the controls and the window posts; beyond them the
// cabin was empty: no doors, no side windows, no seats, no floor, no ceiling. This builds the rest of the cabin for
// the light-aircraft decks: door skins with armrests, handles and map pockets, the side windows in their frames with
// the rear posts and the top rail, the rear bench with its belts, the rear bulkhead, a headliner with a dome light,
// a carpet floor, the pilot's seat cushion and the empty right seat, plus placards and screws on the panel.
// Parts beside and behind the eye go into the deck's exterior group (which rides beside the deck on the rig and may
// run past the eye's plane, staying more than a metre from the eye); parts ahead go into the deck itself.

/** Cabin dimensions (metres, rig-local: eye at the origin, -z ahead). */
export const CABIN = Object.freeze({ doorX: 1.62, sillY: -0.95, floorY: -1.42, roofY: 1.52, doorFront: -1.1, doorBack: 0.9, benchZ: 1.5, bulkheadZ: 2.3, rightSeatX: 1.35, minEye: 1.08 });

/** Rocker switch placards, left to right as the deck mounts them. */
export const ROCKER_LABELS = Object.freeze(['MASTER', 'ALT', 'AVIONICS', 'FUEL PUMP', 'NAV LTS', 'STROBE']);

function part(geometry, material, parent, name) {
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.frustumCulled = false; parent.add(mesh); return mesh;
}

/** A fine noise texture tinted toward `color`, for trim, carpet and the panel's painted metal. */
function noiseTexture(color, { size = 128, amount = 0.08, seed = 5, repeat = 4 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const ctx = canvas.getContext('2d');
  const base = new THREE.Color(color); let state = seed; const rand = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  ctx.fillStyle = `#${base.getHexString()}`; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size * 0.6; i++) { const k = 1 + (rand() - 0.5) * 2 * amount; ctx.fillStyle = `rgb(${Math.round(base.r * 255 * k)},${Math.round(base.g * 255 * k)},${Math.round(base.b * 255 * k)})`; ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5); }
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeat, repeat); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

/** A placard: engraved-look white text on a dark (or coloured) plate. */
export function placardTexture(lines, { width = 256, height = 64, background = '#1b1e21', ink = '#f1efe6', size = 22 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; const ctx = canvas.getContext('2d');
  ctx.fillStyle = background; ctx.fillRect(0, 0, width, height); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(2, 2, width - 4, height - 4);
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${size}px "Helvetica Neue", Arial, sans-serif`;
  const list = Array.isArray(lines) ? lines : [lines];
  list.forEach((line, i) => ctx.fillText(line, width / 2, height / 2 + (i - (list.length - 1) / 2) * size * 1.25));
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

/** A row of labels under a row of switches, one centred under each. */
function labelStripTexture(labels, { width = 512, height = 48 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15181b'; ctx.fillRect(0, 0, width, height); ctx.fillStyle = '#e9e6dd'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '600 15px "Helvetica Neue", Arial, sans-serif';
  labels.forEach((label, i) => ctx.fillText(label, (i + 0.5) / labels.length * width, height / 2));
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

/**
 * Builds the cabin. `root` is the deck (parts ahead of the eye), `host` the deck's exterior group (parts beside and
 * behind it), `panel` the deck's panel group for the placards and screws. `style` is the deck's cabin style
 * ('highwing', 'lowwing' or 'bubble'); `C` the aircraft centreline's x. Returns { group, materials }.
 */
export function addCabinInterior(root, host, { style = 'highwing', C = 0, panel = null, registration = '', name = '' } = {}) {
  const group = new THREE.Group(); group.name = 'cabin'; host.add(group);
  const materials = {
    trim: new THREE.MeshStandardMaterial({ color: '#b6ab97', roughness: 0.9, map: noiseTexture('#b6ab97', { amount: 0.07, seed: 3 }) }),
    trimDark: new THREE.MeshStandardMaterial({ color: '#6c655a', roughness: 0.9 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#555b64', roughness: 1, map: noiseTexture('#555b64', { amount: 0.16, seed: 9, repeat: 6 }) }),
    cushion: new THREE.MeshStandardMaterial({ color: '#8a949f', roughness: 0.95, map: noiseTexture('#8a949f', { amount: 0.1, seed: 11 }) }),
    belt: new THREE.MeshStandardMaterial({ color: '#43474d', roughness: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#d5d8dc', roughness: 0.25, metalness: 0.9 }),
    glass: new THREE.MeshBasicMaterial({ color: '#dce8f0', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    frame: new THREE.MeshStandardMaterial({ color: '#23282c', roughness: 0.75, metalness: 0.1 }),
    dome: new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: 0.6, emissive: '#fff4d6', emissiveIntensity: 0.15 }),
  };
  const { doorX, sillY, floorY, roofY, doorFront, doorBack, benchZ, bulkheadZ, rightSeatX } = CABIN;

  if (style === 'bubble') {
    // A single-seat tub: sidewalls below the sill, the floor, a rollover hoop and headrest behind the seat.
    for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.05, 0.5, 2.4), materials.frame, group, 'sidewall').position.set(C + side * 1.47, -1.22, -0.3);
    part(new THREE.BoxGeometry(2.9, 0.03, 2.6), materials.carpet, group, 'floor').position.set(C, floorY, -0.2);
    const hoop = part(new THREE.TorusGeometry(0.6, 0.035, 10, 24, Math.PI), materials.frame, group, 'rollover hoop'); hoop.position.set(0, 0.2, 1.15);
    const headrest = part(new THREE.BoxGeometry(0.34, 0.3, 0.12), materials.cushion, group, 'headrest'); headrest.position.set(0, 0.35, 1.2);
    const seatBack = part(new THREE.BoxGeometry(0.6, 0.9, 0.12), materials.cushion, group, 'seat back'); seatBack.position.set(0, -0.6, 1.22);
    part(new THREE.BoxGeometry(0.6, 0.12, 0.55), materials.cushion, group, 'seat cushion').position.set(0, -1.16, 0.4);
  } else {
    for (const side of [-1, 1]) {
      const x = C + side * doorX;
      // The door: skin below the sill, armrest, handle, map pocket; the window above in its frame.
      part(new THREE.BoxGeometry(0.05, floorY * -1 + sillY, doorBack - doorFront), materials.trim, group, 'door skin').position.set(x, (floorY + sillY) / 2, (doorFront + doorBack) / 2);
      part(new THREE.BoxGeometry(0.12, 0.07, 0.55), materials.trimDark, group, 'armrest').position.set(x - side * 0.08, sillY + 0.03, 0.15);
      const handle = part(new THREE.BoxGeometry(0.03, 0.025, 0.16), materials.chrome, group, 'door handle'); handle.position.set(x - side * 0.05, sillY - 0.12, -0.55);
      part(new THREE.BoxGeometry(0.03, 0.22, 0.5), materials.trimDark, group, 'map pocket').position.set(x - side * 0.035, floorY + 0.25, -0.3);
      // Rear door post, the top rail along the roof edge, and the glass between.
      const post = part(new THREE.CylinderGeometry(0.045, 0.05, roofY - sillY + 0.1, 10), materials.frame, group, 'rear door post'); post.position.set(x - side * 0.18, (sillY + roofY) / 2, doorBack); post.rotation.z = side * 0.15;
      part(new THREE.BoxGeometry(0.08, 0.08, bulkheadZ - doorFront + 1.0), materials.frame, group, 'top rail').position.set(x - side * 0.3, roofY - 0.08, (bulkheadZ + doorFront - 1.0) / 2);
      const window = part(new THREE.PlaneGeometry(doorBack - doorFront - 0.3, roofY - sillY - 0.2), materials.glass, group, 'side window'); window.position.set(x - side * 0.1, (sillY + roofY) / 2, (doorFront + doorBack) / 2); window.rotation.y = -side * Math.PI / 2;
      // Rear side window and the rear quarter skin.
      const rear = part(new THREE.PlaneGeometry(bulkheadZ - doorBack - 0.4, roofY - sillY - 0.5), materials.glass, group, 'rear window'); rear.position.set(x - side * 0.2, (sillY + roofY) / 2 - 0.1, (doorBack + bulkheadZ) / 2); rear.rotation.y = -side * Math.PI / 2;
      part(new THREE.BoxGeometry(0.05, floorY * -1 + sillY, bulkheadZ - doorBack), materials.trim, group, 'rear quarter').position.set(x - side * 0.1, (floorY + sillY) / 2, (doorBack + bulkheadZ) / 2);
    }
    // Floor, the rear bench with belts, the bulkhead behind it, the headliner and the dome light.
    part(new THREE.BoxGeometry(doorX * 2, 0.03, bulkheadZ - doorFront + 0.6), materials.carpet, group, 'floor').position.set(C, floorY, (bulkheadZ + doorFront - 0.6) / 2);
    const bench = part(new THREE.BoxGeometry(doorX * 2 - 0.5, 0.22, 0.6), materials.cushion, group, 'rear bench'); bench.position.set(C, floorY + 0.4, benchZ);
    const back = part(new THREE.BoxGeometry(doorX * 2 - 0.5, 0.8, 0.14), materials.cushion, group, 'rear bench back'); back.position.set(C, floorY + 0.9, benchZ + 0.32); back.rotation.x = -0.18;
    for (const side of [-1, 1]) { const belt = part(new THREE.BoxGeometry(0.05, 0.01, 0.5), materials.belt, group, 'seat belt'); belt.position.set(C + side * 0.7, floorY + 0.52, benchZ - 0.05); belt.rotation.y = side * 0.5; const buckle = part(new THREE.BoxGeometry(0.06, 0.02, 0.07), materials.chrome, group, 'belt buckle'); buckle.position.set(C + side * 0.5, floorY + 0.52, benchZ - 0.2); }
    part(new THREE.BoxGeometry(doorX * 2 + 0.1, roofY - floorY, 0.05), materials.trim, group, 'rear bulkhead').position.set(C, (roofY + floorY) / 2, bulkheadZ);
    part(new THREE.BoxGeometry(doorX * 2 - 0.4, 0.04, bulkheadZ - doorFront + 1.4), materials.trim, group, 'headliner').position.set(C, roofY, (bulkheadZ + doorFront - 1.4) / 2);
    const dome = part(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 16), materials.dome, group, 'dome light'); dome.position.set(C, roofY - 0.03, 0.4);
    // The pilot's own seat cushion under the eye, and the empty right seat against the far door.
    part(new THREE.BoxGeometry(0.55, 0.1, 0.55), materials.cushion, group, 'pilot seat cushion').position.set(0, -1.17, 0.3);
    const seatX = C + rightSeatX;
    part(new THREE.BoxGeometry(0.5, 0.14, 0.55), materials.cushion, group, 'right seat cushion').position.set(seatX, floorY + 0.36, 0.25);
    const seatBack = part(new THREE.BoxGeometry(0.5, 0.75, 0.12), materials.cushion, group, 'right seat back'); seatBack.position.set(seatX, floorY + 0.8, 0.58); seatBack.rotation.x = -0.15;
    part(new THREE.BoxGeometry(0.3, 0.2, 0.1), materials.cushion, group, 'right headrest').position.set(seatX, floorY + 1.3, 0.62);
    const belt = part(new THREE.BoxGeometry(0.05, 0.01, 0.45), materials.belt, group, 'seat belt'); belt.position.set(seatX, floorY + 0.44, 0.15); belt.rotation.y = 0.6;
    for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.03, 0.04, 0.6), materials.chrome, group, 'seat rail').position.set(seatX + side * 0.2, floorY + 0.04, 0.3);
  }

  // Placards and screws on the panel: labels under the rockers, the registration plate, the limits card, a warning.
  if (panel) {
    const plate = (texture, w, h, x, y, z = 0.012, nameLabel = 'placard') => { const m = new THREE.MeshBasicMaterial({ map: texture, color: texture ? '#ffffff' : '#1b1e21' }); const p = part(new THREE.PlaneGeometry(w, h), m, panel, nameLabel); p.position.set(x, y, z); return p; };
    plate(labelStripTexture(ROCKER_LABELS), 0.42, 0.04, -1.2, -1.035, 0.012, 'switch labels');
    plate(placardTexture([registration || 'A-MT02', name || 'MIRA T2'], { width: 256, height: 96, size: 26 }), 0.2, 0.075, 1.34, -0.1, 0.012, 'registration placard');
    plate(placardTexture(['NO SMOKING', 'FASTEN SEAT BELTS'], { width: 320, height: 80, background: '#8f1d1d', size: 20 }), 0.26, 0.065, 1.1, -0.1, 0.012, 'warning placard');
    plate(placardTexture(['MAX RPM 2700 · OIL 50-100 PSI', 'VNE 160 KT · VFE 85 KT', 'FUEL 100LL ONLY'], { width: 320, height: 110, background: '#2a2d31', size: 18 }), 0.3, 0.1, -1.3, -0.62, 0.012, 'limits placard');
    for (const [x, y] of [[-1.48, -0.04], [-0.5, -0.04], [0.5, -0.04], [1.48, -0.04], [-1.48, -1.12], [1.48, -1.12], [-0.5, -1.12], [0.5, -1.12]]) { const screw = part(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8), materials.chrome, panel, 'screw'); screw.rotation.x = Math.PI / 2; screw.position.set(x, y, 0.012); }
  }
  const cabin = { group, materials };
  root.userData.cabin = cabin;
  return cabin;
}
