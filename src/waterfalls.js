// Waterfalls: streams that spill off the walls of Val Verdance, white cascades
// down the mountainside, and run on across the meadow floor into the Vérane.
// Each one follows the drawn ground's steepest way down from a spring high on the
// wall (rivers.js drawnHeight), so it keeps to the gullies the terrain draws, and
// is a ribbon over it: white and streaming where it falls, clear where it runs.
import * as THREE from 'three';
import { RIVER, riverX, riverHalf } from './terrain.js';
import { canopyAt } from './canopy.js';
import { drawnHeight } from './rivers.js';

export const FALLS = Object.freeze({
  count: 7,                 // waterfalls down the valley's walls
  spacing: 2800,            // metres apart along the valley at least
  from: [-12000, 13000],    // z range of the springs
  rise: [450, 750],         // the spring's height above the river's floor
  wall: .5,                 // the least slope the spring sits on
  step: 8,                  // metres between path points
  steep: .3,                // slope above which the water falls white
  width: { fall: [10, 26], stream: [3, 6] },    // metres, at the top and the foot (a fall's width takes in its spray)
  lift: { fall: 2, stream: .08 },               // above the drawn ground
});

/**
 * A stream's path from its spring (x, z) to the river: [{ x, z, y, slope }] each, down the
 * drawn ground's steepest way (with a little momentum, so it does not wander in a hollow),
 * then, once on the floor, bending towards the river until it meets it.
 */
export function streamPath(x, z, cache = new Map()) {
  const h = (a, b) => drawnHeight(a, b, cache), path = [];
  let dx = 0, dz = 0;
  for (let n = 0; n < 1800; n++) {
    const y = h(x, z), gx = (h(x + 6, z) - h(x - 6, z)) / 12, gz = (h(x, z + 6) - h(x, z - 6)) / 12, slope = Math.hypot(gx, gz);
    path.push({ x, z, y, slope });
    const rx = riverX(z), toRiver = Math.sign(rx - x);
    if (z > RIVER.from && Math.abs(x - rx) < riverHalf(z) + 1) break;
    // Downhill, then (on the flat floor) more and more straight for the river.
    const flat = 1 - Math.min(1, slope / .06), ax = -gx / (slope || 1) * (1 - flat * .8) + toRiver * flat * .8, az = -gz / (slope || 1) * (1 - flat * .8);
    const mx = dx * .55 + ax, mz = dz * .55 + az, m = Math.hypot(mx, mz) || 1;
    dx = mx / m; dz = mz / m;
    x += dx * FALLS.step; z += dz * FALLS.step;
  }
  return path;
}

/** The waterfalls: { x, z, drop, path } each, the same every time, spread along the valley's two walls. */
export function waterfalls() {
  const cache = new Map(), candidates = [];
  for (let z = FALLS.from[0]; z <= FALLS.from[1]; z += 500) for (const side of [-1, 1]) {
    const rx = riverX(z), floor = drawnHeight(rx, z, cache);
    for (let d = 600; d <= 5000; d += 100) {
      const x = rx + side * d, y = drawnHeight(x, z, cache), rise = y - floor;
      if (rise > FALLS.rise[1]) break;
      const slope = Math.hypot(drawnHeight(x + 20, z, cache) - drawnHeight(x - 20, z, cache), drawnHeight(x, z + 20, cache) - drawnHeight(x, z - 20, cache)) / 40;
      if (rise < FALLS.rise[0] || slope < FALLS.wall) continue;
      const path = streamPath(x, z, cache), end = path.at(-1);
      // Only those that reach the river, and fall a good height on the way.
      if (Math.abs(end.x - riverX(end.z)) > riverHalf(end.z) + 2) break;
      // The height it falls white, counted only where no wood hides it: open walls first.
      let steep = 0;
      for (let i = 1; i < path.length; i++) if (path[i].slope > FALLS.steep) steep += Math.max(0, path[i - 1].y - path[i].y) * (1 - Math.min(1, canopyAt(path[i].x, path[i].z, path[i].y, path[i].slope * .3) * 1.4));
      candidates.push({ x, z, drop: path[0].y - end.y, steep, path });
      break;
    }
  }
  candidates.sort((a, b) => b.steep - a.steep);
  const chosen = [];
  for (const c of candidates) if (chosen.length < FALLS.count && chosen.every(o => Math.abs(o.z - c.z) > FALLS.spacing || Math.sign(o.x - riverX(o.z)) !== Math.sign(c.x - riverX(c.z)))) chosen.push(c);
  return chosen;
}

/** The ribbon of one stream: two vertices a path point, uv (across, metres down), and its slope there. */
export function streamGeometry(path) {
  const positions = [], uvs = [], slopes = [], index = [];
  let along = 0;
  const n = path.length;
  path.forEach((p, i) => {
    const q = path[Math.min(n - 1, i + 1)], o = path[Math.max(0, i - 1)], tx = q.x - o.x, tz = q.z - o.z, t = Math.hypot(tx, tz) || 1;
    if (i) along += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z, p.y - path[i - 1].y);
    const k = i / Math.max(1, n - 1);
    // A fall comes down in steps: it flares out in spray over each and narrows between them, and wavers side to side.
    const steps = .45 + 1.1 * Math.max(0, Math.sin(along * .021 + p.x * .001)) ** 2 + .25 * Math.sin(along * .067);
    // How far it is falling rather than running, eased so width, waver and lift change without a jump.
    const fall = Math.min(1, Math.max(0, (p.slope - FALLS.steep * .3) / (FALLS.steep * .5)));
    const fallW = (FALLS.width.fall[0] + (FALLS.width.fall[1] - FALLS.width.fall[0]) * Math.min(1, k * 3)) * steps, runW = FALLS.width.stream[0] + (FALLS.width.stream[1] - FALLS.width.stream[0]) * k;
    const w = (runW + (fallW - runW) * fall) / 2, waver = (Math.sin(along * .013) * 9 + Math.sin(along * .041) * 3) * fall;
    const lift = FALLS.lift.stream + (FALLS.lift.fall - FALLS.lift.stream) * fall, sx = -tz / t, sz = tx / t, cx = p.x + sx * waver, cz = p.z + sz * waver, nx = sx * w, nz = sz * w;
    // Each edge on the drawn ground beneath it, so the water hugs the slope across as well as down.
    positions.push(cx + nx, drawnHeight(cx + nx, cz + nz) + lift, cz + nz, cx - nx, drawnHeight(cx - nx, cz - nz) + lift, cz - nz);
    uvs.push(0, along, 1, along); slopes.push(p.slope, p.slope);
    if (i) { const a = (i - 1) * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('slope', new THREE.Float32BufferAttribute(slopes, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

function fallsMaterial() {
  return new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: /* glsl */`
      attribute float slope;
      varying vec2 vUv;
      varying float vSlope;
      varying vec3 vWorld;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vSlope = slope; vWorld = (modelMatrix * vec4(position, 1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 waterColor, skyColor, sunColor, sunDirection;
      varying vec2 vUv;
      varying float vSlope;
      varying vec3 vWorld;
      #include <common>
      #include <fog_pars_fragment>
      float fallHash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float fallNoise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(fallHash(i), fallHash(i + vec2(1., 0.)), f.x), mix(fallHash(i + vec2(0., 1.)), fallHash(i + 1.), f.x), f.y); }
      void main() {
        float edge = 1. - abs(vUv.x * 2. - 1.), white = smoothstep(${(FALLS.steep * .5).toFixed(3)}, ${(FALLS.steep * 1.4).toFixed(3)}, vSlope);
        float range = length(cameraPosition - vWorld);
        // Falling water: streaks of foam pouring down, faster where it is steeper; the stream: clear water over stones.
        float pour = time * (3. + vSlope * 9.);
        float streaks = fallNoise(vec2(vUv.x * 7., vUv.y * .09 - pour * .1)) * .6 + fallNoise(vec2(vUv.x * 17., vUv.y * .3 - pour * .3)) * .4;
        vec3 foam = mix(vec3(.72, .8, .82), vec3(.96, .97, .97), smoothstep(.3, .75, streaks));
        float ripple = fallNoise(vec2(vUv.x * 3., vUv.y * .6 - time * 1.5));
        vec3 stream = mix(mix(waterColor * vec3(.5, .62, .7), vec3(.1, .13, .11), .4), skyColor * .9, .25 + ripple * .15);
        stream = mix(stream, vec3(.34, .32, .27), (1. - smoothstep(.0, .35, edge)) * .5);
        vec3 color = mix(stream, foam, white) * (.8 + .2 * max(sunDirection.y, 0.));
        float alpha = smoothstep(.0, mix(.35, .6, white), edge) * mix(1., .78 + streaks * .22, white);
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

/**
 * The waterfalls and their streams, as one mesh; they share the lake's uniform objects
 * (clock, sun, sky, water colour), so weather and time of day change them too.
 */
export function buildWaterfalls(lakeUniforms) {
  const material = fallsMaterial();
  for (const key of ['time', 'waterColor', 'skyColor', 'sunColor', 'sunDirection']) material.uniforms[key] = lakeUniforms[key];
  const group = new THREE.Group();
  group.name = 'waterfalls';
  for (const fall of waterfalls()) group.add(new THREE.Mesh(streamGeometry(fall.path), material));
  return group;
}

