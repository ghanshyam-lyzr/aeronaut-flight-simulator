// Parked aircraft for airports: one of the game's own aircraft models built once,
// its meshes baked into one geometry per material (in the model's own frame, nose
// along -z, standing on its wheels at y = 0), ready to instance at every stand.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAircraft } from './aircraft.js';

const baked = new Map();

// Beyond this many metres from a field's centre its parked aircraft are drawn as
// card impostors (see impostorCards): a 35 m airliner is then about 13 pixels long.
export const PARKED_DETAIL = 2500;

/** The model's parts as [{ material, geometry }], built and cached the first time each type is asked for. */
export function bakedAircraft(type, create = () => createAircraft(type)) {
  if (baked.has(type)) return baked.get(type);
  const plane = create(), byMaterial = new Map(), box = new THREE.Box3();
  plane.group.updateMatrixWorld(true);
  plane.group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || Array.isArray(o.material) || !o.geometry?.attributes.position) return;
    if (o.userData.noWreck) return;    // parked aircraft stand empty: no crew aboard (src/aircraft-crew.js)
    // Skip anything hidden by a hidden parent (a cockpit, a stowed part).
    for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const textured = !!o.material.map;
    // Keep the livery coordinates (src/livery-schemes.js): the body paint's shader reads them to paint the scheme.
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'livery' && !(textured && name === 'uv')) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (textured && !g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (g.index) g = g.toNonIndexed();
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
  });
  const parts = [];
  for (const [material, list] of byMaterial) {
    const geometry = mergeGeometries(list);
    list.forEach(g => g.dispose());
    if (geometry) parts.push({ material, geometry });
  }
  // Stand it on its wheels: the lowest point at y = 0.
  for (const { geometry } of parts) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
  for (const { geometry } of parts) geometry.translate(0, -box.min.y, 0);
  const result = Object.freeze(parts.map(p => Object.freeze({ ...p, size: box.getSize(new THREE.Vector3()) })));
  baked.set(type, result);
  return result;
}

/**
 * Instanced meshes parking `type` at each of `spots` ([x, y, z, yaw] in the parent's
 * frame, yaw turning the nose from -z). Returns the meshes, one per material, marked
 * userData.lod = 'near', and with a renderer (useImpostorRenderer) one more of card
 * impostors for the same spots, marked 'far' (world.js shows one set by distance).
 */
export function parkAircraft(type, spots, create) {
  const dummy = new THREE.Object3D(), place = mesh => {
    spots.forEach(([x, y, z, yaw], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.name = `parked ${type}`;
    return mesh;
  };
  const meshes = bakedAircraft(type, create).map(({ material, geometry }) => {
    const mesh = place(new THREE.InstancedMesh(geometry, material, spots.length));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.lod = 'near';
    return mesh;
  });
  const cards = impostorCards(type, create);
  if (cards) { const far = place(new THREE.InstancedMesh(cards.geometry, cards.material, spots.length)); far.userData.lod = 'far'; meshes.push(far); }
  return meshes;
}

// Card impostors: like the card trees, three crossed cards (the aircraft seen from
// above, from the side and from the front), each drawn once from the full model into
// one texture. A distant stand is then 6 triangles and one draw for every aircraft of
// a type at a field, instead of the model's thousands of triangles per material.
let impostorRenderer = null;
const impostors = new Map();
/** The renderer that draws the impostors' views (world.js sets it); without one there are none. */
export function useImpostorRenderer(renderer) { impostorRenderer = renderer; }

/** `{ geometry, material }` of `type`'s card impostor, made and cached the first time; null without a renderer. */
export function impostorCards(type, create) {
  if (!impostorRenderer) return null;
  if (impostors.has(type)) return impostors.get(type);
  const parts = bakedAircraft(type, create), box = new THREE.Box3();
  for (const { geometry } of parts) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
  const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), side = Math.max(size.x, size.y, size.z) * 1.04;
  const TILE = 256, target = new THREE.WebGLRenderTarget(TILE * 3, TILE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene();
  for (const { geometry, material } of parts) scene.add(new THREE.Mesh(geometry, material));
  const sun = new THREE.DirectionalLight(0xfff1d9, 2.6); sun.position.set(-.5, 1, -.6);
  scene.add(new THREE.HemisphereLight(0xc9e7ff, 0x666445, 1.6), sun);
  // Above (nose up the image), from the right side (nose to the right) and from ahead.
  const views = [[[0, 1, 0], [0, 0, -1]], [[1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]];
  const camera = new THREE.OrthographicCamera(-side / 2, side / 2, side / 2, -side / 2, .1, side * 4);
  const renderer = impostorRenderer, previous = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear();
  views.forEach(([eye, up], k) => {
    camera.position.copy(centre).addScaledVector(new THREE.Vector3(...eye), side * 2); camera.up.set(...up); camera.lookAt(centre); camera.updateMatrixWorld();
    target.viewport.set(k * TILE, 0, TILE, TILE); target.scissor.set(k * TILE, 0, TILE, TILE); target.scissorTest = true;
    renderer.setRenderTarget(target); renderer.render(scene, camera);
  });
  target.scissorTest = false; renderer.setRenderTarget(previous); renderer.setClearColor(clear, alpha);
  // The cards cross at the model's centre, each the size of its view, its texture a third of the atlas.
  const card = (k, turn) => {
    const g = new THREE.PlaneGeometry(side, side), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + k) / 3);
    return turn(g).translate(centre.x, centre.y, centre.z);
  };
  const geometry = mergeGeometries([card(0, g => g.rotateX(-Math.PI / 2)), card(1, g => g.rotateY(Math.PI / 2)), card(2, g => g.rotateY(Math.PI))]);
  const material = new THREE.MeshBasicMaterial({ map: target.texture, alphaTest: .5, side: THREE.DoubleSide });
  const result = Object.freeze({ geometry, material, size: size.clone() });
  impostors.set(type, result);
  return result;
}
