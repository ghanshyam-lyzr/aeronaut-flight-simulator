// The main menu's hangar: a procedural arched hangar built around the parked aircraft while the menu is open, and
// removed when it closes. Local frame: origin on the floor under the aircraft, -Z toward the nose and the open door,
// +Z to the back wall. Sized from the aircraft's bounding radius so a microlight and an airliner both fill it well.
// No scene lights are added (they would recompile every material in the world): the strip lights and the sign are
// emissive (a wall of light panels behind the aircraft), the aircraft keeps the sun. High quality floors are a tinted mirror (three's Reflector); other presets
// get a glossy concrete floor that only reflects the sky.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** Hangar dimensions for an aircraft of bounding radius `r` (metres): arch radius, back wall and door positions. */
export function hangarSize(r) {
  const radius = Math.min(64, Math.max(13, r * 1.32 + 3));
  return { radius, back: r * 1.5 + 7, door: -(r * 3.1 + 10), ribs: 7 };
}

/**
 * The menu's camera shots, cut between in turn: a front quarter, a low side profile, and a high rear shot looking out
 * through the open door. `menuShot(i, t, r, lift, portrait)` gives shot i at progress t (0–1, a slow drift) for an
 * aircraft of bounding radius r whose origin sits `lift` metres above the floor: camera and target in the hangar's
 * local frame (floor origin under the aircraft, -Z to the nose and the door, +Z to the back wall). Every pose stays
 * inside the arch and between the back wall and the door (tests/menu-hangar.test.js).
 */
export const MENU_SHOTS = Object.freeze([
  { id: 'front', label: 'Front quarter' },
  { id: 'side', label: 'Low quarter' },
  { id: 'rear', label: 'Out of the door' },
]);
export function menuShot(index, t, r, lift = 2.8, portrait = false) {
  const s = hangarSize(r), R = s.radius, id = MENU_SHOTS[((index % MENU_SHOTS.length) + MENU_SHOTS.length) % MENU_SHOTS.length].id;
  const centre = { x: 0, y: lift + r * .15, z: 0 };
  // Keep a point inside the arch with a margin, whatever the aircraft size.
  const fit = (x, y) => { const k = Math.min(1, (R - 1.2) / Math.hypot(x, y)); return { x: x * k, y: Math.max(1, y * k) }; };
  if (id === 'front') {
    const off = portrait ? .25 + Math.sin(t * Math.PI * 2) * .12 : .42 + Math.sin(t * Math.PI * 2) * .2, d = r * (portrait ? 2.6 : 2.1);
    const p = fit(Math.sin(off) * d, lift + r * .32 + 1.2);
    return { id, position: { x: p.x, y: p.y, z: -Math.cos(off) * d }, target: centre, fov: portrait ? 46 : 34 };
  }
  if (id === 'side') {
    // Low off the left quarter, behind the wing: the long side profile, drifting slowly forward. The diagonal gives
    // the camera room the arch does not have abeam.
    const p = fit(-Math.min(r * 1.25, R - 2), lift * .5 + r * .1 + .6), z = Math.min(r * (1.35 - .3 * t), s.back - 1.6);
    return { id, position: { x: p.x, y: p.y, z }, target: { x: 0, y: lift + r * .1, z: -r * .1 }, fov: portrait ? 60 : 42 };
  }
  // Rear: behind and above the tail, looking past the aircraft at the daylight in the door.
  const behind = Math.min(r * 1.9, s.back - 1.6), p = fit(r * (.5 - .3 * t), lift + r * .62 + 1.8);
  return { id, position: { x: p.x, y: p.y, z: behind }, target: { x: 0, y: lift + r * .05, z: -r * 1.4 }, fov: portrait ? 64 : 40 };
}

function daylightTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  // A half disc samples only the top half of its texture (v 0.5–1): sky down to a hazy horizon, then the meadow.
  grad.addColorStop(0, '#dcebf7'); grad.addColorStop(.3, '#f7f3e9'); grad.addColorStop(.4, '#efe2c4'); grad.addColorStop(.415, '#8d9663'); grad.addColorStop(.5, '#66724a'); grad.addColorStop(1, '#66724a');
  g.fillStyle = grad; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Builds the hangar for an aircraft of bounding radius `r`. `quality` 'high' gets the mirror floor (needs the
 * renderer's pixel size for its render target). Returns { group, size, dispose }.
 */
export function createMenuHangar(r, { quality = 'high', width = 1280, height = 720, layer = 0 } = {}) {
  const s = hangarSize(r), R = s.radius, length = s.back - s.door, mid = (s.back + s.door) / 2;
  const group = new THREE.Group(); group.name = 'menu-hangar';
  const owned = [];
  const mesh = (geometry, material) => { const m = new THREE.Mesh(geometry, material); owned.push(geometry); if (!owned.includes(material)) owned.push(material); group.add(m); return m; };

  // Skin and back wall: dark graphite, lit evenly as if from inside.
  const skin = new THREE.MeshStandardMaterial({ color: 0x343a41, roughness: .9, metalness: .1, side: THREE.DoubleSide, emissive: 0x1a1d21, emissiveIntensity: 1 });
  const shell = mesh(new THREE.CylinderGeometry(R, R, length, 48, 1, true, Math.PI / 2, Math.PI), skin);
  shell.rotation.x = Math.PI / 2; shell.position.z = mid;
  const wall = mesh(new THREE.CircleGeometry(R, 48, 0, Math.PI), skin); wall.position.z = s.back; wall.rotation.y = Math.PI;

  // Steel ribs across the arch, and a heavier frame around the door.
  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4f56, roughness: .38, metalness: .75 });
  const ribGeometry = new THREE.TorusGeometry(R - .2, .16, 6, 48, Math.PI);
  owned.push(ribGeometry);
  for (let i = 0; i <= s.ribs; i++) { const rib = new THREE.Mesh(ribGeometry, steel); rib.position.z = s.door + 1 + (length - 2) * i / s.ribs; group.add(rib); }
  owned.push(steel);
  const frame = mesh(new THREE.TorusGeometry(R - .35, .55, 8, 56, Math.PI), steel); frame.position.z = s.door + .3;
  // Daylight in the open door: a bright sky-to-meadow glow (the world outside is not drawn under the menu).
  const daylight = daylightTexture(); owned.push(daylight);
  const door = mesh(new THREE.CircleGeometry(R - .4, 48, 0, Math.PI), new THREE.MeshBasicMaterial({ map: daylight, toneMapped: false }));
  door.position.z = s.door - .1;

  // Strip lights along the roof, and a row of floor-level lights along each wall.
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff3dc, toneMapped: false });
  const stripGeometry = new THREE.BoxGeometry(.35, .1, length - 4);
  owned.push(stripGeometry, glow);
  for (const angle of [-1.05, -.45, .45, 1.05]) {
    const strip = new THREE.Mesh(stripGeometry, glow);
    strip.position.set(Math.sin(angle) * (R - .6), Math.cos(angle) * (R - .6), mid); strip.rotation.z = -angle; group.add(strip);
  }
  const lampGeometry = new THREE.BoxGeometry(.18, .5, 1.4); owned.push(lampGeometry);
  for (let i = 1; i < s.ribs; i++) for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(lampGeometry, glow); lamp.position.set(side * (R - .45), 1.1, s.door + 1 + (length - 2) * i / s.ribs); group.add(lamp);
  }

  // A studio backdrop: tall light panels across the back wall, so the aircraft stands out against light.
  const panelMaterial = new THREE.MeshBasicMaterial({ color: 0xe9eef2, toneMapped: false, transparent: true, opacity: .9 });
  const panels = 7, panelWidth = R * 1.5 / panels * .78;
  const panelGeometry = new THREE.PlaneGeometry(panelWidth, 1); owned.push(panelGeometry, panelMaterial);
  for (let i = 0; i < panels; i++) {
    const x = -R * .75 + R * 1.5 * (i + .5) / panels, top = Math.sqrt(Math.max(0, (R - 1.2) ** 2 - x * x)) - .6, height = Math.max(1, top - 1.4);
    const panel = new THREE.Mesh(panelGeometry, panelMaterial); panel.scale.y = height; panel.position.set(x, 1.4 + height / 2, s.back - .2); panel.rotation.y = Math.PI; group.add(panel);
  }

  // Floor: a tinted mirror on High, glossy concrete otherwise, with chartreuse parking markings on top.
  const floorWidth = R * 2, floorLength = length;
  if (quality === 'high') {
    const pixels = Math.min(1, 1024 / Math.max(width, height));
    const mirror = new Reflector(new THREE.PlaneGeometry(floorWidth, floorLength), { color: 0x5c6168, textureWidth: Math.round(width * pixels), textureHeight: Math.round(height * pixels), clipBias: .003 });
    mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, .16, mid); group.add(mirror);
    if (layer) mirror.camera.layers.set(layer); // the mirror sees what the menu camera sees
    owned.push(mirror.geometry, { dispose: () => mirror.dispose() });
  }
  const concrete = new THREE.MeshStandardMaterial({ color: 0x4a4f56, roughness: quality === 'high' ? .5 : .3, metalness: .05, transparent: quality === 'high', opacity: quality === 'high' ? .68 : 1 });
  const floor = mesh(new THREE.PlaneGeometry(floorWidth, floorLength), concrete);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, .2, mid); floor.receiveShadow = true;
  const paint = new THREE.MeshBasicMaterial({ color: 0xc9f461, transparent: true, opacity: .55 });
  const line = (w, l, x, z) => { const m = mesh(new THREE.PlaneGeometry(w, l), paint); m.rotation.x = -Math.PI / 2; m.position.set(x, .23, z); return m; };
  line(.22, length - 6, 0, mid);                       // centreline under the aircraft
  line(r * 1.4, .22, 0, -r * .9);                       // stop bar ahead of the nose
  for (const side of [-1, 1]) line(.18, r * 1.2, side * r * 1.05, -r * .3); // wing-walk guides

  group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true; } if (layer) o.layers.enable(layer); });
  return {
    group, size: s,
    dispose() { group.removeFromParent(); for (const item of owned) item.dispose?.(); },
  };
}
