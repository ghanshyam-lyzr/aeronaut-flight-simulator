// Airports by night: what makes a field read from far out once the light goes, beyond
// its runway lights (runway-glow.js). The glazing of terminals, towers and hangars
// lights up warm from inside, and the aprons lie in pools of floodlight under their
// masts. world.js sets the level each time the hour changes, together with the towns'
// windows: 0 by day, 1 at night.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Colours and strengths of the night: glazing lit from inside, the floodlights' sodium-white pools. */
export const AIRPORT_NIGHT = Object.freeze({ glazing: 0xffc47a, glazingStrength: 1.6, pool: 0xffd59a, poolOpacity: .85, poolRadius: 46 });

const lit = new Set();
let poolMaterial = null, level = 0;

/** Lets `material` (a MeshStandardMaterial) glow warm from inside at night. Returns it. */
export function litAtNight(material) {
  material.emissive = new THREE.Color(AIRPORT_NIGHT.glazing);
  material.emissiveIntensity = AIRPORT_NIGHT.glazingStrength * level;
  lit.add(material);
  return material;
}

/** A soft round pool of floodlight, brightest under the mast: one canvas texture for all of them (none without a document). */
function poolTexture() {
  if (typeof document === 'undefined') return null;
  const size = 128, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The floodlight pools' material: added light, never written to depth, invisible by day. */
export function floodPoolMaterial() {
  return poolMaterial ??= new THREE.MeshBasicMaterial({
    color: AIRPORT_NIGHT.pool, map: poolTexture(), transparent: true, opacity: AIRPORT_NIGHT.poolOpacity * level,
    blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    // Not fogged: the night haze is dark blue, and fogging added light only darkens it.
    fog: false,
  });
}

const pools = new Set();
/** Pools of floodlight `radius` metres across, flat on the ground at each [x, y, z] of `spots` in a field's frame: one mesh. */
export function floodPools(spots, radius = AIRPORT_NIGHT.poolRadius) {
  const plane = new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), list = spots.map(([x, y, z]) => plane.clone().translate(x, y, z));
  const mesh = new THREE.Mesh(list.length ? mergeGeometries(list) : plane, floodPoolMaterial());
  list.forEach(g => g.dispose()); if (list.length) plane.dispose();
  mesh.renderOrder = 2; mesh.name = 'flood pools'; mesh.visible = level > .01 && spots.length > 0;
  pools.add(mesh);
  return mesh;
}

/** How far into the night it is (0 day, 1 night): the glazing and the pools follow. */
export function setAirportNight(value) {
  level = Math.max(0, Math.min(1, value));
  for (const m of lit) m.emissiveIntensity = AIRPORT_NIGHT.glazingStrength * level;
  if (poolMaterial) poolMaterial.opacity = AIRPORT_NIGHT.poolOpacity * level;
  for (const p of pools) p.visible = level > .01;
}
export const airportNight = () => level;
