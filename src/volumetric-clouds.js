import * as THREE from 'three';

/**
 * Clouds with volume. On Balanced and High quality every cloud of the sky (world.js's buildClouds) is drawn as a real
 * volume instead of a flat sprite: a box around it whose pixels march a ray through a density field. The density is a
 * shape for the cloud's kind — a cumulus dome with a flat base, a towering column, a thin stratus sheet — eaten away by
 * tileable 3D noise, so every cloud has billows, ragged edges and holes of its own. Each step is lit by the sun (with a
 * short march towards it, so the far side and the belly fall into shade) and by the sky above and the ground below; a
 * forward-scattering phase lights the thin edges when the sun is behind them. Clouds from the side, from below with
 * dark flat bases, from above as lit tops, and flown into, where the world whites out.
 *
 * The cloud positions, kinds and drift stay those of the sprites (which the shadows and rain shafts follow too); the
 * sprites are only hidden. All boxes are one instanced draw, sorted far to near every frame, and the clouds the camera
 * is inside a second one. Overcast and golden hour add a deck: a layer around the camera with gaps in it. The march
 * stops at the ground (a coarse height map of the world), so clouds sit among the mountains, peaks rise through the
 * deck and a ridge in front hides the cloud behind it. Performance keeps the sprites and never synthesises the noise.
 */

/** Ray-march steps through a cloud and towards the sun, per quality; Performance draws no volumes. */
export const CLOUD_VOLUME = Object.freeze({
  high: Object.freeze({ steps: 40, light: 4 }),
  medium: Object.freeze({ steps: 24, light: 3 }),
  low: null,
});
/** A cloud's box as shares of its sprite's width: across, high and deep, by kind. */
export const VOLUME_SHAPE = Object.freeze({
  cumulus: Object.freeze({ width: .8, height: .3, depth: .66 }),
  towering: Object.freeze({ width: .62, height: .62, depth: .56 }),
  stratus: Object.freeze({ width: 1, height: .085, depth: .86 }),
});
const KINDS = ['cumulus', 'towering', 'stratus', 'deck'];
/**
 * The weather's cloud deck, a layer that fills the sky around the camera (m): a clear day's field of fair-weather
 * cumulus, scattered across the whole sky and among the peaks; overcast's thick grey deck the peaks rise through and
 * the aircraft climbs through into sunshine; golden hour's high layer of altocumulus. `cover` is the share of the sky
 * it covers, `scale` the metres its coverage noise tiles over (the size of its cells), and `alone` hides the single
 * clouds it takes over (all but the towers).
 */
export const CLOUD_DECK = Object.freeze({
  clear: Object.freeze({ base: 2900, height: 1000, cover: .3, scale: 5200, alone: true }),
  golden: Object.freeze({ base: 5600, height: 520, cover: .42, scale: 9000, alone: false }),
  overcast: Object.freeze({ base: 2700, height: 1250, cover: .8, scale: 16000, alone: true }),
});
/** How far the deck reaches around the camera (m), and how far a pixel marches through it. */
const DECK_REACH = 36000, DECK_MARCH = 30000;
/** Where the deck's coverage noise is sampled (an offset into the tile), shared with the ground's deck shadows. */
export const DECK_OFFSET = Object.freeze([.31, .5, .77]);
/** The terrain height map the clouds stop at: texels a side. */
export const GROUND_SIZE = 1024;
/** From inside a cloud, everything nearer than this (m) — the aircraft, the cockpit — stays in front of it. */
const INSIDE_DEPTH = 150;
/** The cloud's base sits this share of the sprite's width below the sprite's centre (where the rain shafts start, too). */
const BASE_DROP = .08;
/** Light of each weather: sun strength, the sky's light on tops and on bellies (linear RGB) and the extinction per metre. */
export const VOLUME_LIGHT = Object.freeze({
  clear: Object.freeze({ sun: 2.2, top: [.5, .6, .76], bottom: [.2, .22, .25], extinction: .03 }),
  golden: Object.freeze({ sun: 2.6, top: [.4, .42, .56], bottom: [.2, .17, .18], extinction: .03 }),
  overcast: Object.freeze({ sun: .6, top: [.7, .75, .78], bottom: [.28, .3, .31], extinction: .024 }),
});
export const NOISE_SIZE = 64;
/** Metres one tile of the shape noise and of the detail noise spans. */
const SHAPE_SCALE = 1500, DETAIL_SCALE = 380;

/** The box a cloud sprite's volume fills: `{ x, y, z }` is the centre of its base, then its width, height and depth (m). */
export function cloudBox(cloud, kind = cloud.userData.kind ?? 'cumulus') {
  const shape = VOLUME_SHAPE[kind] ?? VOLUME_SHAPE.cumulus, size = cloud.userData.size ?? cloud.scale.x;
  return { x: cloud.position.x, y: cloud.position.y - size * BASE_DROP, z: cloud.position.z, width: size * shape.width, height: size * shape.height, depth: size * shape.depth };
}

function random(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
/**
 * Adds periodic 3D Worley noise with `period` cells a side, times `weight`, into `out` (`size`³ voxels): 1 at a
 * feature point, falling to 0 a cell away.
 */
function addWorley(out, size, period, seed, weight) {
  const rand = random(seed), points = new Float32Array(period ** 3 * 3);
  for (let i = 0; i < points.length; i++) points[i] = rand();
  // Each voxel's cell and position in cells along an axis, and the wrapped neighbouring cells.
  const cell = new Int32Array(size), at = new Float32Array(size), wrap = new Int32Array(period + 2);
  for (let i = 0; i < size; i++) { at[i] = (i + .5) / size * period; cell[i] = Math.floor(at[i]); }
  for (let c = -1; c <= period; c++) wrap[c + 1] = (c + period) % period;
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const px = at[x], py = at[y], pz = at[z], ix = cell[x], iy = cell[y], iz = cell[z];
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) {
      const kz = wrap[iz + dz + 1] * period;
      for (let dy = -1; dy <= 1; dy++) {
        const ky = (kz + wrap[iy + dy + 1]) * period;
        for (let dx = -1; dx <= 1; dx++) {
          const k = (ky + wrap[ix + dx + 1]) * 3;
          const ox = ix + dx + points[k] - px, oy = iy + dy + points[k + 1] - py, oz = iz + dz + points[k + 2] - pz;
          const d = ox * ox + oy * oy + oz * oz;
          if (d < best) best = d;
        }
      }
    }
    out[i] += Math.max(0, 1 - Math.sqrt(best)) * weight;
  }
}
/** Periodic 3D value noise with `period` lattice points a side, 0–1. */
function value3(period, seed) {
  const rand = random(seed), values = new Float32Array(period ** 3);
  for (let i = 0; i < values.length; i++) values[i] = rand();
  const s = t => t * t * (3 - 2 * t), w = i => ((i % period) + period) % period, at = (x, y, z) => values[(w(z) * period + w(y)) * period + w(x)];
  return (x, y, z) => {
    const px = x * period, py = y * period, pz = z * period, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const fx = s(px - ix), fy = s(py - iy), fz = s(pz - iz), l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(ix, iy, iz), at(ix + 1, iy, iz), fx), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), fx), fy),
      l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), fx), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  };
}

/**
 * The clouds' noise: `size`³ texels, two bytes each, tiling in every direction. Red is the shape — billowy
 * Perlin-Worley, value noise whose low values are carved out by Worley cells — and green the detail that erodes the
 * edges: Worley noise at three finer scales. Plain arrays, the same for every seed.
 */
export function synthesiseCloudNoise(size = NOISE_SIZE, seed = 1913) {
  const n = size ** 3, data = new Uint8Array(n * 2), cells = new Float32Array(n), detail = new Float32Array(n);
  [[3, .625], [6, .25], [12, .125]].forEach(([period, weight], k) => addWorley(cells, size, period, seed + 3 + k, weight));
  [[5, .625], [10, .25], [20, .125]].forEach(([period, weight], k) => addWorley(detail, size, period, seed + 6 + k, weight));
  const v = [value3(4, seed), value3(8, seed + 1), value3(16, seed + 2)];
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const u = (x + .5) / size, s = (y + .5) / size, t = (z + .5) / size;
    const value = v[0](u, s, t) * .57 + v[1](u, s, t) * .29 + v[2](u, s, t) * .14, c = cells[i];
    // Perlin-Worley: the value noise, remapped so the cells' gaps cut into it.
    const shape = Math.min(1, Math.max(0, (value - (1 - c)) / Math.max(1e-3, c) * .5 + c * .55));
    data[i * 2] = Math.round(shape * 255); data[i * 2 + 1] = Math.round(Math.min(1, detail[i]) * 255);
  }
  return data;
}

/** The terrain's heights on a `size`² grid over `bounds` (world.js's WORLD), row by row along z, for the clouds to stop at. */
export function synthesiseCloudGround(heightAt, bounds, size = GROUND_SIZE) {
  const heights = new Float32Array(size * size);
  for (let j = 0, i = 0; j < size; j++) for (let k = 0; k < size; k++, i++) {
    heights[i] = heightAt(bounds.minX + (k + .5) / size * bounds.size, bounds.minZ + (j + .5) / size * bounds.size);
  }
  return heights;
}
function groundTexture(heights) {
  const size = Math.round(Math.sqrt(heights.length)), half = new Uint16Array(heights.length);
  for (let i = 0; i < heights.length; i++) half[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const texture = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
/** The shape-noise value below which `cover` of the deck's sky stays clear. */
export function deckThreshold(noise, cover) {
  const values = [];
  for (let i = 0; i < noise.length; i += 2 * 61) values.push(noise[i] / 255);
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.max(0, Math.floor((1 - cover) * values.length)))];
}

function noiseTexture(data, size = NOISE_SIZE) {
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RGFormat; texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1; texture.generateMipmaps = false; texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */`
  attribute vec4 cloudBase; // centre of the base x, y, z; kind (0 cumulus, 1 towering, 2 stratus, 3 deck)
  attribute vec4 cloudSize; // width, height, depth; seed
  varying vec3 vWorld, vBoxMin, vBoxMax;
  varying float vKind, vSeed;
  void main() {
    vec3 lo = cloudBase.xyz - vec3(cloudSize.x * .5, 0., cloudSize.z * .5), hi = lo + cloudSize.xyz;
    vec3 world = mix(lo, hi, position + .5);
    vWorld = world; vBoxMin = lo; vBoxMax = hi; vKind = cloudBase.w; vSeed = cloudSize.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;

const fragmentShader = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D cloudNoise;
  uniform sampler2D cloudGround;
  uniform vec4 cloudGroundFrame; // world min x, min z, 1 / size, 1 when the map is there
  uniform mat4 cloudProjection;  // the camera's projection, for the depth of a point
  uniform vec3 sunDirection, sunLight, skyTop, skyBottom;
  uniform float time, steps, lightSteps, extinction, deckThreshold, deckScale;
  #ifdef USE_FOG
    uniform vec3 fogColor;
    uniform float fogDensity;
  #endif
  varying vec3 vWorld, vBoxMin, vBoxMax;
  varying float vKind, vSeed;

  // Henyey-Greenstein, scaled so that scattering the same way in every direction is 1.
  float hg(float c, float g) { float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }

  float groundAt(vec2 xz) { return texture(cloudGround, (xz - cloudGroundFrame.xy) * cloudGroundFrame.z).r; }

  // The deck: cells of cloud and gaps where the coverage noise is low, flat-based, domed where it is dense.
  float deckEnvelope(vec3 q, vec3 p) {
    float cover = texture(cloudNoise, vec3(p.x, 0., p.z) / deckScale + vec3(${DECK_OFFSET.join(', ')})).r;
    float cell = smoothstep(deckThreshold - .05, deckThreshold + .12, cover);
    if (cell <= 0.) return 0.;
    float top = mix(.4, 1., smoothstep(deckThreshold, deckThreshold + .3, cover));
    return cell * smoothstep(0., .1, q.y) * (1. - smoothstep(top * .55, top, q.y));
  }

  // The cloud's envelope for its kind at q (0–1 across the box): 1 in the core, 0 outside. warp is low-frequency noise
  // that makes the outline and the height of the tops uneven.
  float envelope(vec3 q, float warp) {
    float h = q.y;
    vec2 xz = q.xz * 2. - 1.;
    float r = length(xz) + (warp - .4) * .8;
    if (vKind > 1.5) {
      // Stratus: a sheet of uneven thickness with a ragged edge.
      float top = .45 + warp * .6;
      return (1. - smoothstep(.55, 1., r)) * smoothstep(0., .2, h) * (1. - smoothstep(top * .5, top, h));
    }
    if (vKind > .5) r /= mix(1., .55, h);            // a towering cloud narrows as it climbs
    // A dome, highest in the middle and lumpy, over a flat base.
    float top = mix(.22, 1., 1. - smoothstep(.1, 1., r)) * (.65 + .7 * warp);
    return (1. - smoothstep(.45, 1., r)) * smoothstep(0., .04, h) * (1. - smoothstep(top * .55, top, h));
  }

  // Density at world point p: 0 outside the cloud, up to 1 in its core. Without detail for the light march.
  float density(vec3 p, bool detailed, float detailAmount) {
    vec3 q = (p - vBoxMin) / (vBoxMax - vBoxMin);
    if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 0.;
    vec3 offset = vec3(vSeed * 17.31, vSeed * 3.7, vSeed * 11.13);
    // The deck's gaps cost one lookup; a single cloud's outline needs the warp first.
    float shell = vKind > 2.5 ? deckEnvelope(q, p) : envelope(q, texture(cloudNoise, p / ${SHAPE_SCALE * 2.5}. + offset).r);
    if (shell < .01) return 0.;
    vec3 stretch = vKind > 1.5 ? vec3(1., 2.5, 1.) : vec3(1.);
    float shape = texture(cloudNoise, p * stretch / ${SHAPE_SCALE}. + offset + vec3(time * .0012, 0., 0.)).r;
    // Billows: the shape noise survives where the envelope is thick, only its peaks near the edges.
    float d = clamp((shape * .9 + .25 - (1. - shell)) / max(shell, .05), 0., 1.) * shell;
    if (!detailed || d <= 0.) return d;
    float detail = texture(cloudNoise, p / ${DETAIL_SCALE}. + offset * 2.3 + vec3(time * .004, time * -.002, 0.)).g;
    // Detail eats the thin parts most, and the flat base least.
    float erosion = (1. - detail) * .7 * mix(.3, 1., smoothstep(0., .15, q.y)) * detailAmount;
    return clamp((d - erosion * (1. - d) * .5) / (1. - erosion * .3), 0., 1.);
  }

  void main() {
    vec3 rd = normalize(vWorld - cameraPosition);
    vec3 inv = 1. / (rd + vec3(equal(rd, vec3(0.))) * 1e-6);
    vec3 a = (vBoxMin - cameraPosition) * inv, b = (vBoxMax - cameraPosition) * inv;
    vec3 tNear = min(a, b), tFar = max(a, b);
    float t0 = max(max(max(tNear.x, tNear.y), tNear.z), 0.), t1 = min(min(tFar.x, tFar.y), tFar.z);
    #ifdef CLOUD_INSIDE
      // Inside the box the far side is drawn, but whatever is just in front of the eye (the aircraft, the cockpit)
      // must still hide the cloud: test the depth of a point a little way ahead instead.
      vec4 ahead = cloudProjection * viewMatrix * vec4(cameraPosition + rd * min(t1, ${INSIDE_DEPTH}.), 1.);
      gl_FragDepth = clamp(ahead.z / ahead.w * .5 + .5, 0., 1.);
      t0 = 0.;
    #endif
    if (vKind > 2.5) t1 = min(t1, t0 + ${DECK_MARCH}.);
    if (t1 <= t0) discard;
    #ifdef CLOUD_DEPTH_ONLY
      // The half-resolution pass's depth: only where the nearest cloud begins (see createVolumetricClouds).
      gl_FragColor = vec4(0.);
      return;
    #endif
    float n = max(4., floor(steps * mix(1., .4, smoothstep(9000., 40000., t0))));
    float dt = (t1 - t0) / n;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float detailAmount = 1. - smoothstep(14000., 42000., t0) * .8;
    float c = dot(rd, sunDirection);
    float phase = mix(1., mix(hg(c, .6), hg(c, -.25), .3), .7);
    vec3 colour = vec3(0.);
    float transmit = 1., fogT = 0., fogW = 0.;
    for (int i = 0; i < 64; i++) {
      if (float(i) >= n || transmit < .02) break;
      float t = t0 + (float(i) + jitter) * dt;
      vec3 p = cameraPosition + rd * t;
      // The ray has reached the ground: the mountain hides the rest of the cloud.
      if (cloudGroundFrame.w > .5 && p.y < 5400. && p.y < groundAt(p.xz)) break;
      float d = density(p, true, detailAmount);
      if (d <= .003) continue;
      // Towards the sun: how much cloud the light crosses to reach this point.
      float toward = 0., reach = 45.;
      for (int j = 0; j < 6; j++) {
        if (float(j) >= lightSteps) break;
        toward += density(p + sunDirection * reach, false, 0.) * reach;
        reach *= 2.1;
      }
      float beer = exp(-toward * extinction * .55);
      // Multiple scattering keeps the shaded side from turning black.
      float sunlit = max(beer, exp(-toward * extinction * .1) * .2);
      float h = clamp((p.y - vBoxMin.y) / (vBoxMax.y - vBoxMin.y), 0., 1.);
      vec3 ambient = mix(skyBottom, skyTop, h * (2. - h)) * (1. - .3 * d);
      vec3 light = sunLight * sunlit * phase + ambient;
      float stepT = exp(-d * extinction * dt);
      float absorbed = transmit * (1. - stepT);
      colour += light * absorbed;
      fogT += t * absorbed; fogW += absorbed;
      transmit *= stepT;
    }
    float alpha = 1. - transmit;
    if (alpha < .004) discard;
    gl_FragColor = vec4(colour / alpha, alpha);
    #ifdef USE_FOG
      vec3 vFogView = (viewMatrix * vec4(cameraPosition + rd * (fogT / max(fogW, 1e-5)), 1.)).xyz;
      #include <fog_fragment>
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** True when `eye` is inside the box (with `margin` metres to spare, so a box face never clips at the near plane). */
export function insideBox(eye, b, margin = 2) {
  return Math.abs(eye.x - b.x) < b.width / 2 + margin && Math.abs(eye.z - b.z) < b.depth / 2 + margin && eye.y > b.y - margin && eye.y < b.y + b.height + margin;
}
/** The deck's box around `eye` for `deck` (CLOUD_DECK's entry), snapped to a 500 m grid. */
export function deckBox(eye, deck) {
  return { x: Math.round(eye.x / 500) * 500, y: deck.base, z: Math.round(eye.z / 500) * 500, width: DECK_REACH * 2, height: deck.height, depth: DECK_REACH * 2 };
}

/**
 * Volumes for `clouds` (the sprites of world.js). `sunDirection` and `sunColor` are the live sun's; the sprites stay
 * the clouds' data (position, size, kind, enabled, visible within range) and are hidden while the volumes draw.
 * `worker` starts a cloud-noise-worker.js that makes the noise and the ground's height map off the main thread; until
 * it delivers, the sprites stay. Without one, `noise()` and `ground()` make them on the first frame that wants volumes.
 * `bounds` is the world the height map covers.
 */
/**
 * Half-resolution clouds. The ray march costs the same for every pixel a cloud covers, so the cloud layers are drawn
 * into a target of half the width and height (a quarter of the pixels): first the depth where the nearest cloud
 * begins, then the clouds themselves, blended over one another. A full-screen `composite` in `scene`, drawn where the
 * clouds were, lays them over the frame at that depth, so the frame's own depth still hides them behind mountains,
 * buildings and the aircraft, edge-sharp at full resolution. Each target drawn to (the screen, the water's mirror)
 * gets its own. `drawing(target)` tells the clouds which target they are being drawn for, undefined after.
 */
function halfResolution(scene, layers, drawing) {
  const clouds = new THREE.Scene(), targets = new Map(), size = new THREE.Vector2(), clear = new THREE.Color();
  for (const { mesh, colour } of layers) {
    clouds.add(mesh);
    // Blended into a cleared target as premultiplied colour and coverage; the composite blends that over the frame.
    Object.assign(colour, { depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  }
  const triangle = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { cloudColour: { value: null }, cloudDepth: { value: null }, viewSize: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */`void main() { gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D cloudColour, cloudDepth;
      uniform vec2 viewSize;
      void main() {
        vec2 uv = gl_FragCoord.xy / viewSize;
        vec4 c = texture2D(cloudColour, uv);
        if (c.a < .004) discard;
        gl_FragDepth = texture2D(cloudDepth, uv).r;
        gl_FragColor = vec4(c.rgb / c.a, c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const composite = new THREE.Mesh(triangle, material);
  composite.name = 'volumetric-clouds-composite'; composite.frustumCulled = false; composite.renderOrder = -2; composite.visible = false;
  scene.add(composite);
  composite.onBeforeRender = (renderer, world, camera) => {
    const target = renderer.getRenderTarget();
    if (target) size.set(target.width, target.height); else renderer.getDrawingBufferSize(size);
    const w = Math.max(1, Math.ceil(size.x / 2)), h = Math.max(1, Math.ceil(size.y / 2));
    let half = targets.get(target);
    if (!half) {
      half = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h) });
      half.depthTexture.minFilter = half.depthTexture.magFilter = THREE.NearestFilter;
      targets.set(target, half);
    } else if (half.width !== w || half.height !== h) half.setSize(w, h);
    clouds.fog = world.fog;
    const autoClear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    drawing(target);
    renderer.setRenderTarget(half); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    renderer.autoClear = false;
    for (const layer of layers) layer.mesh.material = layer.depth;
    renderer.render(clouds, camera);
    for (const layer of layers) layer.mesh.material = layer.colour;
    renderer.render(clouds, camera);
    renderer.autoClear = autoClear; renderer.setClearColor(clear, alpha); renderer.setRenderTarget(target);
    drawing(undefined);
    material.uniforms.cloudColour.value = half.texture; material.uniforms.cloudDepth.value = half.depthTexture;
    material.uniforms.viewSize.value.copy(size);
  };
  return composite;
}

export function createVolumetricClouds(scene, clouds, { sunDirection, sunColor, bounds = null, worker = null, noise = synthesiseCloudNoise, ground = null } = {}) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    cloudNoise: { value: null }, cloudGround: { value: null }, cloudGroundFrame: { value: new THREE.Vector4() }, cloudProjection: { value: new THREE.Matrix4() },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color() },
    skyTop: { value: new THREE.Color() }, skyBottom: { value: new THREE.Color() }, deckThreshold: { value: .5 }, deckScale: { value: CLOUD_DECK.overcast.scale },
    time: { value: 0 }, steps: { value: CLOUD_VOLUME.high.steps }, lightSteps: { value: CLOUD_VOLUME.high.light }, extinction: { value: VOLUME_LIGHT.clear.extinction },
  }]);
  if (bounds) uniforms.cloudGroundFrame.value.set(bounds.minX, bounds.minZ, 1 / bounds.size, 0);
  // Two draws sharing the uniforms: the clouds seen from outside (their near faces), then those the eye is in.
  function layer(inside) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = box.index; geometry.setAttribute('position', box.getAttribute('position'));
    const base = new THREE.InstancedBufferAttribute(new Float32Array((clouds.length + 1) * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const size = new THREE.InstancedBufferAttribute(new Float32Array((clouds.length + 1) * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('cloudBase', base); geometry.setAttribute('cloudSize', size);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, fog: true,
      side: inside ? THREE.BackSide : THREE.FrontSide, defines: inside ? { CLOUD_INSIDE: 1 } : {},
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = inside ? 'volumetric-clouds-inside' : 'volumetric-clouds'; mesh.frustumCulled = false; mesh.renderOrder = inside ? -1 : -2; mesh.visible = false;
    // The same box with the same uniforms, writing only where the cloud begins (the half-resolution pass's depth).
    const depth = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms, fog: true, colorWrite: false, side: material.side,
      defines: { ...material.defines, CLOUD_DEPTH_ONLY: 1 },
    });
    let n = 0;
    return {
      mesh, depth, colour: material,
      clear() { n = 0; },
      add(b, kind, seed) { base.setXYZW(n, b.x, b.y, b.z, KINDS.indexOf(kind)); size.setXYZW(n, b.width, b.height, b.depth, seed); n++; },
      done() { geometry.instanceCount = n; base.needsUpdate = size.needsUpdate = true; },
      get count() { return n; },
    };
  }
  const outside = layer(false), within = layer(true), mesh = outside.mesh;
  const composite = halfResolution(scene, [outside, within], target => { drawingFor = target; });
  const daylight = { sun: 1, sky: 1 };
  let settings = CLOUD_VOLUME.high, light = VOLUME_LIGHT.clear, deck = CLOUD_DECK.clear, noiseData = null;
  const eye = new THREE.Vector3(), order = [];

  /**
   * Fills the instances: the deck first (it lies behind or around everything else), then the clouds in range,
   * farthest first, so they blend over one another correctly; each in the draw for outside or inside.
   */
  function place(camera) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    outside.clear(); within.clear();
    if (deck) { const b = deckBox(eye, deck); (insideBox(eye, b) ? within : outside).add(b, 'deck', 0); }
    order.length = 0;
    for (const cloud of clouds) {
      if (!cloud.visible || cloud.userData.enabled === false) continue;
      if (deck?.alone && cloud.userData.kind !== 'towering') continue;
      order.push(cloud);
    }
    order.sort((a, b) => b.position.distanceToSquared(eye) - a.position.distanceToSquared(eye));
    order.forEach((cloud, i) => {
      const kind = cloud.userData.kind ?? 'cumulus', b = cloudBox(cloud, kind);
      (insideBox(eye, b) ? within : outside).add(b, kind, ((cloud.userData.index ?? i) * .618034) % 1);
    });
    outside.done(); within.done();
  }
  let busy = false;
  function useData({ noise: data, ground: heights }) {
    if (data && !uniforms.cloudNoise.value) { noiseData = data; uniforms.cloudNoise.value = noiseTexture(data); refreshDeck(); }
    if (heights && !uniforms.cloudGround.value && bounds) { uniforms.cloudGround.value = groundTexture(heights); uniforms.cloudGroundFrame.value.w = 1; }
    show();
  }
  try {
    const started = worker?.();
    if (started) {
      busy = true;
      started.onmessage = ({ data }) => { if (data.done || !bounds) { busy = false; started.terminate(); } useData(data); };
      started.onerror = event => { event.preventDefault?.(); busy = false; started.terminate(); };
      started.postMessage(bounds);
    }
  } catch { busy = false; }
  // The target the composite is drawing the clouds for (null: the screen), while it draws them at half resolution.
  let drawingFor;
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    place(camera);
    // The water's mirror draws them again at a fraction of the resolution: fewer steps there.
    // The main view may draw into a target of its own (bloom.js's HDR view marks it `mainView`): that is no mirror.
    const drawingTo = drawingFor !== undefined ? drawingFor : renderer.getRenderTarget();
    const mirrored = drawingTo !== null && !drawingTo.mainView;
    uniforms.steps.value = Math.round(settings.steps * (mirrored ? .5 : 1)); uniforms.lightSteps.value = mirrored ? 2 : settings.light;
    uniforms.sunDirection.value.copy(sunDirection); uniforms.cloudProjection.value.copy(camera.projectionMatrix);
    uniforms.sunLight.value.copy(sunColor).multiplyScalar(light.sun * daylight.sun);
  };
  // What the ground's cloud shadows need of the deck (world.js's cloudShade): the noise, and the deck's middle height,
  // coverage threshold, 1 / scale and whether it casts (0 or 1).
  const shadow = { cloudDeckNoise: uniforms.cloudNoise, cloudDeck: { value: new THREE.Vector4() } };
  function skyLight() {
    uniforms.skyTop.value.setRGB(...light.top).multiplyScalar(daylight.sky); uniforms.skyBottom.value.setRGB(...light.bottom).multiplyScalar(daylight.sky);
  }
  function refreshDeck() {
    if (deck) uniforms.deckScale.value = deck.scale;
    if (deck && noiseData) uniforms.deckThreshold.value = deckThreshold(noiseData, deck.cover);
    const casts = Boolean(deck && settings && uniforms.cloudNoise.value);
    shadow.cloudDeck.value.set(deck ? deck.base + deck.height * .4 : 0, uniforms.deckThreshold.value, deck ? 1 / deck.scale : 0, casts ? 1 : 0);
  }
  /** Volumes once quality wants them and the noise is there; the sprites otherwise. */
  function show() {
    const volumes = Boolean(settings && uniforms.cloudNoise.value);
    outside.mesh.visible = within.mesh.visible = composite.visible = volumes;
    for (const cloud of clouds) cloud.material.visible = !volumes;
    refreshDeck();
  }

  return {
    mesh, inside: within.mesh, composite, shadow,
    /** True when the weather's deck stands in for `cloud` on this quality (its shadow and its volume are the deck's). */
    takesOver(cloud) { return Boolean(settings && deck?.alone && cloud.userData.kind !== 'towering'); },
    /** Volumes on Balanced and High (more steps), sprites on Performance. */
    setQuality(value) {
      settings = value in CLOUD_VOLUME ? CLOUD_VOLUME[value] : CLOUD_VOLUME.high;
      show();
    },
    setWeather(value) {
      light = VOLUME_LIGHT[value] ?? VOLUME_LIGHT.clear;
      deck = value in CLOUD_DECK ? CLOUD_DECK[value] : null;
      skyLight();
      uniforms.extinction.value = light.extinction;
      refreshDeck();
    },
    /** The hour's light (time-of-day.js): `sun` scales the direct light (the moon's at night), `sky` the sky's. */
    setDaylight(sun = 1, sky = 1) { daylight.sun = sun; daylight.sky = sky; skyLight(); },
    update(time) {
      uniforms.time.value = time;
      if (settings && !busy && !uniforms.cloudNoise.value) useData({ noise: noise(), ground: ground?.() ?? null });
    },
    get enabled() { return outside.mesh.visible; },
    get count() { return outside.count + within.count; },
    get insideCount() { return within.count; },
    /** True once the clouds know where the ground is. */
    get grounded() { return uniforms.cloudGroundFrame.value.w > 0; },
    /** The terrain's height texture (half-float metres over `bounds`), once made: terrain-shadows.js marches it too. */
    get groundTexture() { return uniforms.cloudGround.value; },
  };
}
