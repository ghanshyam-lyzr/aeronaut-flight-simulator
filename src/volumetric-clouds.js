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
 * sprites are only hidden. All boxes are one instanced draw, sorted far to near every frame. Performance keeps the
 * sprites and never synthesises the noise.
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
const KINDS = ['cumulus', 'towering', 'stratus'];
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

function noiseTexture(data, size = NOISE_SIZE) {
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RGFormat; texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1; texture.generateMipmaps = false; texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */`
  attribute vec4 cloudBase; // centre of the base x, y, z; kind (0 cumulus, 1 towering, 2 stratus)
  attribute vec4 cloudSize; // width, height, depth; seed
  varying vec3 vWorld, vBoxMin, vBoxMax;
  varying float vKind, vSeed, vInside;
  void main() {
    vec3 lo = cloudBase.xyz - vec3(cloudSize.x * .5, 0., cloudSize.z * .5), hi = lo + cloudSize.xyz;
    vec3 world = mix(lo, hi, position + .5);
    vWorld = world; vBoxMin = lo; vBoxMax = hi; vKind = cloudBase.w; vSeed = cloudSize.w;
    vInside = distance(clamp(cameraPosition, lo, hi), cameraPosition) < .5 ? 1. : 0.;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;

const fragmentShader = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D cloudNoise;
  uniform vec3 sunDirection, sunLight, skyTop, skyBottom;
  uniform float time, steps, lightSteps, extinction;
  #ifdef USE_FOG
    uniform vec3 fogColor;
    uniform float fogDensity;
  #endif
  varying vec3 vWorld, vBoxMin, vBoxMax;
  varying float vKind, vSeed, vInside;

  // Henyey-Greenstein, scaled so that scattering the same way in every direction is 1.
  float hg(float c, float g) { float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }

  // The cloud's envelope for its kind at q (0–1 across the box): 1 in the core, 0 outside. warp is low-frequency noise
  // that makes the outline and the height of the tops uneven.
  float envelope(vec3 q, float warp) {
    vec2 xz = q.xz * 2. - 1.;
    float h = q.y, r = length(xz) + (warp - .4) * .8;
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
    vec3 offset = vec3(vSeed * 17.31, vSeed * 3.7, vSeed * 11.13);
    float warp = texture(cloudNoise, p / ${SHAPE_SCALE * 2.5}. + offset).r;
    float shell = envelope(q, warp);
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
    if (vInside < .5 && !gl_FrontFacing) discard;   // from outside, the box's near side; from inside, its far side
    vec3 rd = normalize(vWorld - cameraPosition);
    vec3 inv = 1. / (rd + vec3(equal(rd, vec3(0.))) * 1e-6);
    vec3 a = (vBoxMin - cameraPosition) * inv, b = (vBoxMax - cameraPosition) * inv;
    vec3 tNear = min(a, b), tFar = max(a, b);
    float t0 = max(max(max(tNear.x, tNear.y), tNear.z), 0.), t1 = min(min(tFar.x, tFar.y), tFar.z);
    if (t1 <= t0) discard;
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

/**
 * Volumes for `clouds` (the sprites of world.js). `sunDirection` and `sunColor` are the live sun's; the sprites stay
 * the clouds' data (position, size, kind, enabled, visible within range) and are hidden while the volumes draw.
 * `worker` starts a cloud-noise-worker.js that makes the noise off the main thread; until it delivers, the sprites
 * stay. Without one, the noise is made on the first frame that wants volumes.
 */
export function createVolumetricClouds(scene, clouds, { sunDirection, sunColor, worker = null, noise = synthesiseCloudNoise } = {}) {
  const box = new THREE.BoxGeometry(1, 1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = box.index; geometry.setAttribute('position', box.getAttribute('position'));
  const base = new THREE.InstancedBufferAttribute(new Float32Array(clouds.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.InstancedBufferAttribute(new Float32Array(clouds.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('cloudBase', base); geometry.setAttribute('cloudSize', size);
  geometry.instanceCount = 0;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    cloudNoise: { value: null }, sunDirection: { value: new THREE.Vector3(0, 1, 0) }, sunLight: { value: new THREE.Color() },
    skyTop: { value: new THREE.Color() }, skyBottom: { value: new THREE.Color() },
    time: { value: 0 }, steps: { value: CLOUD_VOLUME.high.steps }, lightSteps: { value: CLOUD_VOLUME.high.light }, extinction: { value: VOLUME_LIGHT.clear.extinction },
  }]);
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'volumetric-clouds'; mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.visible = false;
  scene.add(mesh);
  let settings = CLOUD_VOLUME.high, light = VOLUME_LIGHT.clear;
  const eye = new THREE.Vector3(), order = [];

  /** Fills the instances with the clouds in range, farthest first, so they blend over one another correctly. */
  function place(camera) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    order.length = 0;
    for (const cloud of clouds) if (cloud.visible && cloud.userData.enabled !== false) order.push(cloud);
    order.sort((a, b) => b.position.distanceToSquared(eye) - a.position.distanceToSquared(eye));
    order.forEach((cloud, i) => {
      const kind = cloud.userData.kind ?? 'cumulus', b = cloudBox(cloud, kind);
      base.setXYZW(i, b.x, b.y, b.z, KINDS.indexOf(kind));
      size.setXYZW(i, b.width, b.height, b.depth, ((cloud.userData.index ?? i) * .618034) % 1);
    });
    geometry.instanceCount = order.length; base.needsUpdate = size.needsUpdate = true;
  }
  let busy = false;
  function useNoise(data) { if (!uniforms.cloudNoise.value) uniforms.cloudNoise.value = noiseTexture(data); show(); }
  try {
    const started = worker?.();
    if (started) {
      busy = true;
      started.onmessage = ({ data }) => { busy = false; started.terminate(); useNoise(data); };
      started.onerror = event => { event.preventDefault?.(); busy = false; started.terminate(); };
      started.postMessage(null);
    }
  } catch { busy = false; }
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    place(camera);
    // The water's mirror draws them again at a fraction of the resolution: fewer steps there.
    const mirrored = renderer.getRenderTarget() !== null;
    uniforms.steps.value = Math.round(settings.steps * (mirrored ? .5 : 1)); uniforms.lightSteps.value = mirrored ? 2 : settings.light;
    uniforms.sunDirection.value.copy(sunDirection);
    uniforms.sunLight.value.copy(sunColor).multiplyScalar(light.sun);
  };
  /** Volumes once quality wants them and the noise is there; the sprites otherwise. */
  function show() {
    const volumes = Boolean(settings && uniforms.cloudNoise.value);
    mesh.visible = volumes;
    for (const cloud of clouds) cloud.material.visible = !volumes;
  }

  return {
    mesh,
    /** Volumes on Balanced and High (more steps), sprites on Performance. */
    setQuality(value) {
      settings = value in CLOUD_VOLUME ? CLOUD_VOLUME[value] : CLOUD_VOLUME.high;
      show();
    },
    setWeather(value) {
      light = VOLUME_LIGHT[value] ?? VOLUME_LIGHT.clear;
      uniforms.skyTop.value.setRGB(...light.top); uniforms.skyBottom.value.setRGB(...light.bottom);
      uniforms.extinction.value = light.extinction;
    },
    update(time) {
      uniforms.time.value = time;
      if (settings && !busy && !uniforms.cloudNoise.value) useNoise(noise());
    },
    get enabled() { return mesh.visible; },
    get count() { return geometry.instanceCount; },
  };
}
