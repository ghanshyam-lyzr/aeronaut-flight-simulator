import * as THREE from 'three';

/**
 * Houses, towns and trees cast shadows. Everything that casts here stands still, so its shadow map is drawn once and
 * kept: a depth view from the sun over a few kilometres around the camera, drawn again only when the camera has
 * moved a good way, the sun has moved, or now and then as the world streams in. The lit materials (world.js
 * cloudShade: terrain, forest, lake, buildings) look their point up in it, four taps for a soft edge, and lose the
 * direct sunlight where something stands between them and the sun. The aircraft keeps its own, sharper shadow from
 * the sun's light. Balanced and High only.
 */

export const OBJECT_SHADOW = Object.freeze({
  /** Texels a side; the half-width of the area it covers (m); how far the sun's camera stands back (m). */
  resolution: 3072, half: 2200, depth: 6000,
  /** Depth bias (m) against a surface shadowing itself, and how much of the direct light a full shadow takes. */
  bias: 1.6, strength: .85,
  /** Draw it again once the camera has moved this far (m), the sun this much (radians), or after this many seconds. */
  move: 450, turn: THREE.MathUtils.degToRad(.5), every: 6,
});
/** The layer casters are put on, so the sun's camera draws only them. */
export const CASTER_LAYER = 5;

/**
 * Where the sun's camera looks: `focus` slid along the light's own axes to whole texels, so the shadows do not
 * shimmer as the camera moves. Returns the snapped centre.
 */
export function snapToTexels(focus, sun, texel, target = new THREE.Vector3()) {
  const forward = sun.clone().negate().normalize();
  const right = new THREE.Vector3().crossVectors(Math.abs(forward.y) > .99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right);
  const a = focus.dot(right), b = focus.dot(up), c = focus.dot(forward);
  const snap = v => Math.round(v / texel) * texel;
  return target.copy(right).multiplyScalar(snap(a)).addScaledVector(up, snap(b)).addScaledVector(forward, c);
}

export function createObjectShadows(renderer, scene, { resolution = OBJECT_SHADOW.resolution, half = OBJECT_SHADOW.half, depth = OBJECT_SHADOW.depth } = {}) {
  const depthTexture = new THREE.DepthTexture(resolution, resolution, THREE.UnsignedShortType);
  depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
  const target = new THREE.WebGLRenderTarget(resolution, resolution, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, depthTexture });
  target.texture.generateMipmaps = false;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, depth * 2);
  camera.layers.set(CASTER_LAYER);
  // Depth only, both faces (tree cards, open roofs), no colour.
  const material = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const uniforms = {
    objectShadowMap: { value: depthTexture },
    objectShadowMatrix: { value: new THREE.Matrix4() },
    // on (1/0), one texel in uv, the depth bias in depth units, the strength
    objectShadowParams: { value: new THREE.Vector4(0, 1 / resolution, OBJECT_SHADOW.bias / (depth * 2 - 1), OBJECT_SHADOW.strength) },
  };
  const centre = new THREE.Vector3(), lastFocus = new THREE.Vector3(Infinity, 0, 0), lastSun = new THREE.Vector3(), texel = 2 * half / resolution;
  let enabled = true, lastTime = -Infinity, dirty = true, draws = 0;
  const casters = [];

  function draw(focus, sun) {
    snapToTexels(focus, sun, texel, centre);
    camera.position.copy(centre).addScaledVector(sun, depth);
    camera.up.set(0, 1, 0); if (Math.abs(sun.y) > .99) camera.up.set(1, 0, 0);
    camera.lookAt(centre); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const previous = renderer.getRenderTarget(), background = scene.background, autoClear = renderer.autoClear;
    // Each caster draws with its depth stand-in (alpha-tested for the trees' cards), then gets its own back.
    for (let i = casters.length - 1; i >= 0; i--) if (!casters[i].object.parent) casters.splice(i, 1);
    for (const c of casters) { c.own = c.object.material; c.object.material = c.depth ?? material; }
    scene.background = null; renderer.autoClear = true;
    renderer.setRenderTarget(target);
    try { renderer.render(scene, camera); } finally {
      renderer.setRenderTarget(previous);
      scene.background = background; renderer.autoClear = autoClear;
      for (const c of casters) { c.object.material = c.own; c.own = null; }
    }
    uniforms.objectShadowMatrix.value.copy(bias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    uniforms.objectShadowParams.value.x = 1;
    draws++;
  }

  return {
    uniforms, camera,
    /**
     * Puts `object` (and all of its meshes) among the casters; `depth` is the material it draws its shadow with
     * (one that keeps its alpha cut-outs), or the plain depth-only one.
     */
    cast(object, depth = null) {
      object.traverse(o => { if (!o.isMesh || o.layers.isEnabled(CASTER_LAYER)) return; o.layers.enable(CASTER_LAYER); casters.push({ object: o, depth, own: null }); });
      dirty = true;
    },
    /** Something new was built: draw again at the next update. */
    changed() { dirty = true; },
    /**
     * Each frame: `focus` (the camera's or aircraft's position), `sun` (unit vector to the light) and the time in
     * seconds; `prepare()` runs just before a draw (to gather new casters). Draws again only when needed; returns true
     * when it drew.
     */
    update(focus, sun, time, prepare = null) {
      if (!enabled || sun.y <= .02) { uniforms.objectShadowParams.value.x = 0; return false; }
      const moved = Math.hypot(focus.x - lastFocus.x, focus.z - lastFocus.z) > OBJECT_SHADOW.move;
      const turned = lastSun.angleTo(sun) > OBJECT_SHADOW.turn, stale = time - lastTime > OBJECT_SHADOW.every;
      if (!(dirty || moved || turned || stale)) return false;
      prepare?.();
      draw(focus, sun);
      lastFocus.copy(focus); lastSun.copy(sun); lastTime = time; dirty = false;
      return true;
    },
    setEnabled(value) { enabled = value; if (!value) uniforms.objectShadowParams.value.x = 0; else dirty = true; },
    get active() { return uniforms.objectShadowParams.value.x > 0; },
    get draws() { return draws; },
    dispose() { target.dispose(); depthTexture.dispose(); material.dispose(); },
  };
}
