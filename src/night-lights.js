import * as THREE from 'three';

/**
 * The world's lights by night, seen from the air: every lit building's windows (the instanced walls that carry the
 * facade tiles, house-kit.js and city-scenery.js) show warm points of light on their faces, and the roads through
 * the villages and towns are strung with sodium street lights. Close by the facades' own glowing panes do the work;
 * these points are what is left of a town from a few kilometres up — clusters of warm light along the valley floor,
 * strung together by the roads — so each keeps a minimum size on screen, dims with the haze, and fades with
 * lighting.js's LIT. One points draw for the whole world.
 */

export const NIGHT_LIGHTS = Object.freeze({
  /** Share of buildings with a light on, and the metres between window lights along a facade. */
  lit: .62, windowSpacing: 7,
  /** Street lights: metres apart along a road, how far from a building a road is lit, their height. */
  streetSpacing: 38, streetReach: 320, streetHeight: 7,
  /** Pixel size on screen: never smaller (so far towns still read), never larger. */
  minPixels: 1.7, maxPixels: 9,
});
export const LIGHT_COLORS = Object.freeze({ window: [1, .74, .42], lamp: [1, .9, .72], street: [1, .58, .22] });

const rand = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/**
 * Window lights for the lit buildings among `meshes` (instanced walls with a `facade` attribute: a unit box on its
 * base, scaled to the building): `{ positions, tints, sizes }` as plain arrays. A light sits just outside each long
 * face at window height, more along big facades and up tall ones; a share of the buildings stay dark.
 */
export function buildingLights(meshes, { lit = NIGHT_LIGHTS.lit, spacing = NIGHT_LIGHTS.windowSpacing } = {}) {
  const positions = [], tints = [], sizes = [], m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const local = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.updateMatrixWorld();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld); m.decompose(p, q, s);
      const seed = rand(p.x, p.z);
      if (seed > lit) continue;
      const floors = Math.max(1, Math.min(8, Math.round((s.y - 1.5) / 3))), across = Math.max(1, Math.min(6, Math.round(s.x / spacing)));
      // Both long faces (the box's ±z), so some light shows from every side.
      for (const side of [-1, 1]) for (let f = 0; f < floors; f++) for (let k = 0; k < across; k++) {
        const r = rand(p.x + k * 3.1 + f * 7.7, p.z + side * 5.3);
        if (r > .7 && floors * across > 1) continue;
        local.set(((k + .5) / across - .5) * .8, Math.min(.92, (f + .55) / floors * .9), side * (.5 + .25 / Math.max(s.z, 1)));
        local.multiply(s).applyQuaternion(q).add(p);
        positions.push(local.x, local.y, local.z);
        const warm = r < .12 ? LIGHT_COLORS.lamp : LIGHT_COLORS.window;
        tints.push(warm[0], warm[1] * (.92 + r * .16), warm[2] * (.8 + r * .4));
        sizes.push(2.2 + r * 1.2);
      }
    }
  }
  return { positions, tints, sizes };
}

/**
 * Street lights along `roads` (runs of [x, z] points) wherever a road passes within `reach` metres of a lit
 * place (`near(x, z)`), every `spacing` metres, `height` above `heightAt(x, z)`.
 */
export function streetLights(roads, near, heightAt, { spacing = NIGHT_LIGHTS.streetSpacing, height = NIGHT_LIGHTS.streetHeight } = {}) {
  const positions = [], tints = [], sizes = [];
  for (const road of roads) {
    let travelled = 0, next = 0;
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1], length = Math.hypot(bx - ax, bz - az);
      for (; next <= travelled + length; next += spacing) {
        const t = length > 0 ? (next - travelled) / length : 0, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!near(x, z)) continue;
        positions.push(x, heightAt(x, z) + height, z);
        tints.push(...LIGHT_COLORS.street); sizes.push(4.5);
      }
      travelled += length;
    }
  }
  return { positions, tints, sizes };
}

/** A lookup of places with lit buildings on a `cell`-metre grid, true within `reach` metres (roughly). */
export function litPlaces(positions, reach = NIGHT_LIGHTS.streetReach, cell = 160) {
  const cells = new Set(), key = (i, j) => i * 100003 + j, r = Math.ceil(reach / cell);
  for (let k = 0; k < positions.length; k += 3) {
    const i = Math.floor(positions[k] / cell), j = Math.floor(positions[k + 2] / cell);
    if (cells.has(key(i, j) * 7)) continue;
    cells.add(key(i, j) * 7);
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) cells.add(key(i + di, j + dj));
  }
  return (x, z) => cells.has(key(Math.floor(x / cell), Math.floor(z / cell)));
}

const vertexShader = /* glsl */`
  attribute vec3 tint;
  attribute float size;
  uniform float lit, viewScale, fogDensity, minPixels, maxPixels;
  varying vec3 vTint;
  varying float vAlpha;
  void main() {
    vec4 mvPosition = viewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    float depth = max(-mvPosition.z, 1.), pixels = size * viewScale / depth;
    // Far lights keep a few pixels but give up brightness instead; the haze swallows them with distance.
    float haze = exp(-pow(fogDensity * depth, 2.) * .8);
    vAlpha = lit * haze * clamp(pixels / minPixels, .35, 1.);
    gl_PointSize = clamp(pixels, minPixels, maxPixels);
    vTint = tint;
    if (vAlpha < .01) gl_Position = vec4(2., 2., 2., 1.);
  }
`;
const fragmentShader = /* glsl */`
  varying vec3 vTint;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float core = 1. - smoothstep(.0, .45, r), halo = (1. - smoothstep(.3, 1., r)) * .45;
    float a = (core + halo) * vAlpha;
    if (a < .004) discard;
    gl_FragColor = vec4(vTint * (1.2 + core * 1.6) * a, 1.);
    #include <colorspace_fragment>
  }
`;

/** One points draw of `lights` ({ positions, tints, sizes }), lit by `lit` (lighting.js's LIT), added to `scene`. */
export function createNightLights(scene, lights, lit) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lights.positions, 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(lights.tints, 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(lights.sizes, 1));
  const uniforms = { lit, viewScale: { value: 800 }, fogDensity: { value: 0 }, minPixels: { value: NIGHT_LIGHTS.minPixels }, maxPixels: { value: NIGHT_LIGHTS.maxPixels } };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'night lights'; points.frustumCulled = false; points.renderOrder = 2;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer, sceneNow, camera) => {
    renderer.getDrawingBufferSize(size);
    // Pixels per metre at unit distance: the drawing buffer's height over the view's height there.
    uniforms.viewScale.value = camera.isPerspectiveCamera ? size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) : size.y;
    uniforms.fogDensity.value = sceneNow.fog?.density ?? 0;
  };
  scene.add(points);
  return {
    points,
    /** Shown only while the towns are lit. */
    update() { points.visible = lit.value > .01; },
    get count() { return lights.positions.length / 3; },
  };
}

/** Head- and tail-lights: white ahead of each vehicle, red behind it (metres from its centre along its heading). */
export const VEHICLE_LIGHTS = Object.freeze({ head: [1, .95, .82], tail: [1, .12, .06], ahead: 2.4, behind: 2.3, height: .8, range: 14000 });

/**
 * Lights that move: the road traffic's head- and tail-lights, written each frame. `capacity` vehicles at most;
 * `write(i, x, y, z, heading)` places vehicle i's pair and `done(n)` draws the first n. Same look and haze as the towns.
 */
export function createMovingLights(scene, capacity, lit) {
  const positions = new Float32Array(capacity * 6), tints = new Float32Array(capacity * 6), sizes = new Float32Array(capacity * 2);
  for (let i = 0; i < capacity; i++) { tints.set(VEHICLE_LIGHTS.head, i * 6); tints.set(VEHICLE_LIGHTS.tail, i * 6 + 3); sizes[i * 2] = 2.6; sizes[i * 2 + 1] = 1.8; }
  const geometry = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position); geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3)); geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setDrawRange(0, 0);
  const lights = createNightLights(scene, { positions: [], tints: [], sizes: [] }, lit);
  lights.points.geometry.dispose(); lights.points.geometry = geometry; lights.points.name = 'vehicle lights';
  let drawn = 0;
  return {
    points: lights.points,
    write(i, x, y, z, heading) {
      const cx = Math.cos(heading), sz = Math.sin(heading), h = y + VEHICLE_LIGHTS.height;
      positions[i * 6] = x + cx * VEHICLE_LIGHTS.ahead; positions[i * 6 + 1] = h; positions[i * 6 + 2] = z + sz * VEHICLE_LIGHTS.ahead;
      positions[i * 6 + 3] = x - cx * VEHICLE_LIGHTS.behind; positions[i * 6 + 4] = h; positions[i * 6 + 5] = z - sz * VEHICLE_LIGHTS.behind;
    },
    done(n) { drawn = Math.min(n, capacity); geometry.setDrawRange(0, drawn * 2); position.needsUpdate = true; lights.update(); },
    update() { lights.update(); },
    get count() { return drawn; },
  };
}
