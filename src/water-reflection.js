import * as THREE from 'three';

/**
 * Water that reflects: a planar mirror for the water level. Just before the water draws, the scene is drawn again from
 * the camera mirrored in the water plane, into a texture the water shader samples (distorted by its waves). The
 * mountains, the sky, the clouds and the shoreline appear upside down in the lake, as they do on a calm alpine lake.
 *
 * The mirrored view uses an oblique near plane at the water (Lengyel's method, as in three's Reflector), so nothing
 * under the surface leaks into it. It renders at a fraction of the view's resolution, without re-rendering shadow
 * maps, and with the small clutter (trees, vehicles, boats) left out unless the quality asks for it.
 */

/** Reflection resolution as a share of the drawing buffer, per quality; Performance draws none. */
export const REFLECTION = Object.freeze({ high: .5, medium: .3, low: 0, clipBias: .003 });

/** The texture matrix for a world-space point: bias × projection × view of the mirrored camera (exported for tests). */
export function mirrorTextureMatrix(projection, viewInverse, target = new THREE.Matrix4()) {
  return target.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(projection).multiply(viewInverse);
}

/** Mirrors `position` (and a look direction) in the horizontal plane at `level`. */
export function mirrorPoint(position, level, target = new THREE.Vector3()) {
  return target.set(position.x, 2 * level - position.y, position.z);
}

export function createWaterReflection(renderer, scene, level) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, samples: 0 });
  target.texture.generateMipmaps = false; target.texture.minFilter = THREE.LinearFilter;
  const virtualCamera = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4();
  const lookAt = new THREE.Vector3(), forward = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2();
  let share = REFLECTION.high, rendering = false;
  const skipped = [];

  /** Objects (or functions returning lists of them) the mirror leaves out; hidden only while the reflection draws. */
  function skip(...objects) { skipped.push(...objects.filter(Boolean)); }

  /** Draws the reflection for `camera`, hiding `water` (the mirror itself) meanwhile. Returns false when off. */
  function render(camera, water) {
    if (rendering || !share) return false;
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (eye.y <= level) return false;                       // under the surface nothing reflects
    rendering = true;
    renderer.getDrawingBufferSize(size);
    const w = Math.max(64, Math.round(size.x * share)), h = Math.max(64, Math.round(size.y * share));
    if (target.width !== w || target.height !== h) target.setSize(w, h);

    // Mirror the eye and where it looks.
    forward.set(0, 0, -1).transformDirection(camera.matrixWorld);
    up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    mirrorPoint(eye, level, virtualCamera.position);
    lookAt.copy(eye).add(forward); mirrorPoint(lookAt, level, lookAt);
    virtualCamera.up.set(up.x, -up.y, up.z);
    virtualCamera.lookAt(lookAt);
    virtualCamera.far = camera.far; virtualCamera.near = camera.near;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);
    mirrorTextureMatrix(virtualCamera.projectionMatrix, virtualCamera.matrixWorldInverse, matrix);

    // Oblique near plane at the water surface: clip everything beneath it.
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, level, 0)).applyMatrix4(virtualCamera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = virtualCamera.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - REFLECTION.clipBias; e[14] = clip.w;

    const hidden = skipped.flatMap(o => typeof o === 'function' ? o() : [o]).filter(o => o?.visible);
    hidden.forEach(o => { o.visible = false; });
    const waterVisible = water.visible, autoShadow = renderer.shadowMap.autoUpdate, previous = renderer.getRenderTarget();
    water.visible = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate = autoShadow; water.visible = waterVisible;
    hidden.forEach(o => { o.visible = true; });
    rendering = false;
    return true;
  }

  return {
    texture: target.texture, matrix, skip, render,
    setQuality(value) { share = REFLECTION[value] ?? REFLECTION.high; },
    get enabled() { return share > 0; },
    dispose() { target.dispose(); },
  };
}
