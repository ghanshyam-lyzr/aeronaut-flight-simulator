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
  // Soft mottling: a few hundred faint blobs of three or four pixels, so the weave reads as fabric rather than static.
  for (let i = 0; i < size * size * 0.08; i++) { const k = 1 + (rand() - 0.5) * 2 * amount * 0.5, r = 1.5 + rand() * 2; ctx.fillStyle = `rgba(${Math.round(base.r * 255 * k)},${Math.round(base.g * 255 * k)},${Math.round(base.b * 255 * k)},0.35)`; ctx.beginPath(); ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2); ctx.fill(); }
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

/** A circuit-breaker panel: rows of small collared breakers with labels, on a dark plate. */
function breakerTexture(rows = 7, columns = 10, seed = 2) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 352; const ctx = canvas.getContext('2d');
  let state = seed; const rand = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  ctx.fillStyle = '#1f2326'; ctx.fillRect(0, 0, 320, 352);
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = 16 + c * 30, y = 20 + r * 48; ctx.fillStyle = '#0f1113'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rand() < 0.06 ? '#d8d2c0' : '#2d3134'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9c4b6'; ctx.fillRect(x - 10, y + 14, 20, 2);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

/** Removes any mesh whose nearest point comes within `minEye` of the eye (the rig origin), so the near plane never cuts the cabin. */
export function pruneNearEye(group, minEye = CABIN.minEye) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3(), eye = new THREE.Vector3(), doomed = [];
  group.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (box.distanceToPoint(eye) < minEye) doomed.push(o); });
  for (const o of doomed) { o.parent?.remove(o); o.geometry.dispose(); }
  return doomed.length;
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
export function addCabinInterior(root, host, { style = 'highwing', C = 0, panel = null, registration = '', name = '', halfWidth = 1.6, post = 1.62, seats = [-0.74, 0.74] } = {}) {
  const group = new THREE.Group(); group.name = 'cabin'; host.add(group);
  const materials = {
    trim: new THREE.MeshStandardMaterial({ color: '#b6ab97', roughness: 0.9, map: noiseTexture('#b6ab97', { amount: 0.07, seed: 3 }) }),
    trimDark: new THREE.MeshStandardMaterial({ color: '#6c655a', roughness: 0.9 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#676d77', roughness: 1, map: noiseTexture('#676d77', { amount: 0.12, seed: 9, repeat: 6 }) }),
    cushion: new THREE.MeshStandardMaterial({ color: '#8a949f', roughness: 0.95, map: noiseTexture('#8a949f', { amount: 0.1, seed: 11 }) }),
    belt: new THREE.MeshStandardMaterial({ color: '#43474d', roughness: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#d5d8dc', roughness: 0.25, metalness: 0.9 }),
    glass: new THREE.MeshBasicMaterial({ color: '#dce8f0', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    frame: new THREE.MeshStandardMaterial({ color: '#23282c', roughness: 0.75, metalness: 0.1 }),
    grey: new THREE.MeshStandardMaterial({ color: '#a4a9ad', roughness: 1, map: noiseTexture('#a4a9ad', { amount: 0.05, seed: 21 }) }),
    blue: new THREE.MeshStandardMaterial({ color: '#66718a', roughness: 1, map: noiseTexture('#66718a', { amount: 0.1, seed: 17, repeat: 6 }) }),
    sheepskin: new THREE.MeshStandardMaterial({ color: '#cfc4ad', roughness: 1, map: noiseTexture('#cfc4ad', { amount: 0.12, seed: 23 }) }),
    red: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.5, metalness: 0.2 }),
    dome: new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: 0.6, emissive: '#fff4d6', emissiveIntensity: 0.15 }),
  };
  const { doorX, sillY, floorY, roofY, doorFront, doorBack, benchZ, bulkheadZ, rightSeatX } = CABIN;

  /** A seat: cushion, raked back, headrest, armrests and a lap belt; `fabric` for the cushions. */
  const seat = (x, y, z, fabric, { headrest = true, arms = true, width = 0.52 } = {}) => {
    part(new THREE.BoxGeometry(width, 0.14, 0.55), fabric, group, 'seat cushion').position.set(x, y, z);
    const back = part(new THREE.BoxGeometry(width, 0.8, 0.14), fabric, group, 'seat back'); back.position.set(x, y + 0.47, z + 0.35); back.rotation.x = -0.15;
    if (headrest) part(new THREE.BoxGeometry(width * 0.6, 0.2, 0.1), fabric, group, 'headrest').position.set(x, y + 1.0, z + 0.42);
    if (arms) for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.06, 0.05, 0.4), materials.trimDark, group, 'seat armrest').position.set(x + side * (width / 2 + 0.03), y + 0.2, z + 0.05);
    const belt = part(new THREE.BoxGeometry(0.05, 0.01, 0.45), materials.belt, group, 'seat belt'); belt.position.set(x, y + 0.08, z - 0.05); belt.rotation.y = 0.6;
    part(new THREE.BoxGeometry(0.06, 0.02, 0.07), materials.chrome, group, 'belt buckle').position.set(x - 0.12, y + 0.08, z - 0.1);
  };

  if (style === 'flightdeck') {
    // An airliner's flight deck: sidewalls with the sliding windows, the tiller on the captain's side, circuit breaker
    // panels aft, both crew seats on their rails, the aft pedestal, the jump seat and the flight deck door.
    // The walls sit at the posts, or far enough out that the near wall stays clear of an eye set off the centreline.
    const wallX = Math.max(post + 0.1, Math.abs(C) + CABIN.minEye + 0.07), floor = -2.0, roof = 1.55, sill = -1.0;
    for (const side of [-1, 1]) {
      const x = C + side * wallX;
      part(new THREE.BoxGeometry(0.06, sill - floor, 3.2), materials.grey, group, 'sidewall').position.set(x, (sill + floor) / 2, 0.3);
      part(new THREE.BoxGeometry(0.06, roof - sill, 1.6), materials.grey, group, 'sidewall upper').position.set(x, (roof + sill) / 2, 1.1);
      // The sliding window: chrome rails top and bottom, a rear post, the glass, and the roller shade above it.
      for (const y of [sill + 0.02, 0.6]) part(new THREE.BoxGeometry(0.05, 0.04, 1.3), materials.chrome, group, 'window rail').position.set(x - side * 0.02, y, -0.75);
      part(new THREE.BoxGeometry(0.06, 1.6, 0.08), materials.frame, group, 'window post').position.set(x - side * 0.01, (sill + 0.6) / 2, -0.12);
      const pane = part(new THREE.PlaneGeometry(1.2, 1.5), materials.glass, group, 'sliding window'); pane.position.set(x - side * 0.03, (sill + 0.6) / 2, -0.75); pane.rotation.y = -side * Math.PI / 2;
      part(new THREE.BoxGeometry(0.08, 0.08, 1.3), materials.trimDark, group, 'window shade').position.set(x - side * 0.05, 0.68, -0.75);
      // Circuit breakers on the aft sidewall, the oxygen mask box low down, and the tiller (captain's side) or a chart clip.
      const breakers = part(new THREE.PlaneGeometry(1.0, 1.1), new THREE.MeshBasicMaterial({ map: breakerTexture(7, 10, side + 5), color: '#ffffff' }), group, 'breaker panel'); breakers.position.set(x - side * 0.04, 0.3, 1.2); breakers.rotation.y = -side * Math.PI / 2;
      part(new THREE.BoxGeometry(0.2, 0.25, 0.3), materials.trimDark, group, 'oxygen box').position.set(x - side * 0.12, floor + 0.55, 0.5);
      if (side < 0) { const tiller = part(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20), materials.frame, group, 'tiller'); tiller.position.set(x - side * 0.12, -0.78, -0.95); tiller.rotation.z = Math.PI / 2; const hub = part(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), materials.frame, group, 'tiller hub'); hub.position.set(x - side * 0.08, -0.78, -0.95); hub.rotation.z = Math.PI / 2; }
      else part(new THREE.BoxGeometry(0.02, 0.3, 0.22), materials.trim, group, 'chart clip').position.set(x - side * 0.04, -0.6, -0.9);
    }
    part(new THREE.BoxGeometry(wallX * 2, 0.03, 4.2), materials.blue, group, 'floor').position.set(C, floor, 0.3);
    part(new THREE.BoxGeometry(wallX * 2 - 0.3, 0.04, 3.8), materials.grey, group, 'headliner').position.set(C, roof, 0.3);
    for (const z of [-0.6, 1.0]) part(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 16), materials.dome, group, 'dome light').position.set(C, roof - 0.03, z);
    for (const sx of seats) { const x = C + sx; seat(x, -1.15, 0.3, materials.sheepskin); for (const side of [-1, 1]) part(new THREE.BoxGeometry(0.03, 0.04, 0.7), materials.chrome, group, 'seat rail').position.set(x + side * 0.2, floor + 0.04, 0.35); }
    // Aft pedestal with the radio stack, the jump seat folded against the door, and the flight deck door itself.
    const aft = part(new THREE.BoxGeometry(0.6, 0.45, 0.9), materials.frame, group, 'aft pedestal'); aft.position.set(C, floor + 0.4, 0.95);
    for (let i = 0; i < 3; i++) part(new THREE.BoxGeometry(0.5, 0.01, 0.16), materials.trimDark, group, 'radio face').position.set(C, floor + 0.63, 0.62 + i * 0.26);
    part(new THREE.BoxGeometry(0.5, 0.08, 0.45), materials.blue, group, 'jump seat').position.set(C, floor + 0.8, 1.9);
    part(new THREE.BoxGeometry(0.5, 0.7, 0.08), materials.blue, group, 'jump seat back').position.set(C, floor + 1.25, 2.12);
    part(new THREE.BoxGeometry(wallX * 2 + 0.1, roof - floor, 0.06), materials.grey, group, 'rear bulkhead').position.set(C, (roof + floor) / 2, 2.3);
    part(new THREE.BoxGeometry(0.72, 2.0, 0.03), materials.trimDark, group, 'flight deck door').position.set(C + 0.75, floor + 1.05, 2.26);
    const peephole = part(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 12), materials.chrome, group, 'peephole'); peephole.position.set(C + 0.75, floor + 1.7, 2.24); peephole.rotation.x = Math.PI / 2;
    part(new THREE.BoxGeometry(0.12, 0.025, 0.03), materials.chrome, group, 'door handle').position.set(C + 0.48, floor + 1.05, 2.23);
  } else if (style === 'rotorcraft') {
    // A helicopter's cabin: doors with their windows and handles, both seats, the bench behind, the firewall bulkhead
    // with the fire extinguisher, the floor and the headliner.
    const doorXr = Math.max(1.42, Math.abs(C) + CABIN.minEye + 0.07), floor = -1.87, roof = 1.75, sill = -0.9;
    for (const side of [-1, 1]) {
      const x = C + side * doorXr;
      part(new THREE.BoxGeometry(0.05, sill - floor, 1.8), materials.trim, group, 'door skin').position.set(x, (sill + floor) / 2, -0.3);
      const pane = part(new THREE.PlaneGeometry(1.6, 1.2 - sill), materials.glass, group, 'door window'); pane.position.set(x - side * 0.03, (1.2 + sill) / 2, -0.3); pane.rotation.y = -side * Math.PI / 2;
      part(new THREE.BoxGeometry(0.03, 0.025, 0.16), materials.chrome, group, 'door handle').position.set(x - side * 0.05, sill - 0.12, -0.6);
      part(new THREE.BoxGeometry(0.1, 0.06, 0.5), materials.trimDark, group, 'armrest').position.set(x - side * 0.07, sill + 0.03, -0.1);
      const postMesh = part(new THREE.CylinderGeometry(0.04, 0.045, roof - sill, 10), materials.frame, group, 'rear door post'); postMesh.position.set(x - side * 0.1, (roof + sill) / 2, 0.6);
      const rear = part(new THREE.PlaneGeometry(0.9, 1.4), materials.glass, group, 'rear window'); rear.position.set(x - side * 0.15, 0.0, 1.15); rear.rotation.y = -side * Math.PI / 2;
      part(new THREE.BoxGeometry(0.05, sill - floor, 1.1), materials.trim, group, 'rear quarter').position.set(x - side * 0.12, (sill + floor) / 2, 1.2);
    }
    part(new THREE.BoxGeometry(doorXr * 2, 0.03, 3.2), materials.carpet, group, 'floor').position.set(C, floor, 0.1);
    part(new THREE.BoxGeometry(doorXr * 2 - 0.3, 0.04, 3.3), materials.trim, group, 'headliner').position.set(C, roof, 0.15);
    part(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 16), materials.dome, group, 'dome light').position.set(C, roof - 0.03, 0.5);
    for (const sx of [-0.55, 0.55]) seat(C + sx, -1.2, 0.3, materials.cushion, { width: 0.5 });
    part(new THREE.BoxGeometry(doorXr * 2 - 0.5, 0.2, 0.5), materials.cushion, group, 'rear bench').position.set(C, floor + 0.4, 1.15);
    const benchBack = part(new THREE.BoxGeometry(doorXr * 2 - 0.5, 0.7, 0.12), materials.cushion, group, 'rear bench back'); benchBack.position.set(C, floor + 0.9, 1.42); benchBack.rotation.x = -0.15;
    part(new THREE.BoxGeometry(doorXr * 2 + 0.1, roof - floor, 0.05), materials.trim, group, 'rear bulkhead').position.set(C, (roof + floor) / 2, 1.75);
    const extinguisher = part(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12), materials.red, group, 'fire extinguisher'); extinguisher.position.set(C + 0.95, -0.9, 1.68);
  } else if (style === 'bubble') {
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
  const pruned = pruneNearEye(group);
  const cabin = { group, materials, pruned };
  root.userData.cabin = cabin;
  return cabin;
}
