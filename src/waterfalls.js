// Waterfalls: streams that spill off the walls of the deep valleys, white cascades
// down the mountainside: into the Vérane across Val Verdance's floor, straight into
// the alpine lake from the central valley's walls, and down the walls of the
// Vauclair trough to its floor and its fjord. Each one follows the drawn ground's
// steepest way down from a spring high on the wall (rivers.js drawnHeight), so it
// keeps to the gullies the terrain draws, and is a ribbon over it: white and
// streaming where it falls, clear where it runs; spray hangs at its foot.
import * as THREE from 'three';
import { RIVER, riverX, riverHalf, valleyCurve } from './terrain.js';
import { canopyAt } from './canopy.js';
import { drawnHeight } from './rivers.js';
import { SHAPES, WATER_LEVEL } from './regions.js';

export const FALLS = Object.freeze({
  wall: .5,                 // the least slope a spring sits on
  step: 8,                  // metres between path points
  steep: .3,                // slope above which the water falls white
  runOut: 60,               // path points on the flat floor before a stream that meets no water sinks away
  width: { fall: [14, 40], stream: [3, 6] },    // metres, at the top and the foot (a fall's width takes in its spray)
  lift: { fall: 2, stream: .08 },               // above the drawn ground
  mist: { puffs: 6, size: [26, 46], spread: 22 },
});

// The valleys with waterfalls: each a line along its floor (points every 500 m or so),
// how many falls, how far apart along it at least, and the springs' height above the floor.
const along = (points, step = 500) => {
  const out = [];
  for (let k = 0; k < points.length - 1; k++) {
    const [ax, az] = points[k], [bx, bz] = points[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let i = 0; i < n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  }
  return out;
};
export const VALLEYS = Object.freeze([
  { name: 'Val Verdance', count: 7, spacing: 2800, rise: [450, 750], toRiver: true, line: () => along(Array.from({ length: 51 }, (_, k) => [riverX(-12000 + k * 500), -12000 + k * 500])) },
  { name: 'the alpine lake', count: 6, spacing: 2500, rise: [350, 700], line: () => along(Array.from({ length: 47 }, (_, k) => [valleyCurve(-9000 + k * 500), -9000 + k * 500])) },
  { name: 'Vauclair', count: 7, spacing: 3500, rise: [500, 1000], line: () => along(SHAPES.trough.points.slice(3).map(([x, z]) => [x, z])) },
]);

/**
 * A stream's path from its spring (x, z): [{ x, z, y, slope }] each, down the drawn ground's
 * steepest way (with a little momentum, so it does not wander in a hollow). It ends in the
 * lake's water, in the Vérane (toRiver: once on the floor it bends for the river), or,
 * when it meets neither, after FALLS.runOut points across the flat floor.
 */
export function streamPath(x, z, { toRiver = false } = {}, cache = new Map()) {
  const h = (a, b) => drawnHeight(a, b, cache), path = [];
  let dx = 0, dz = 0, flatRun = 0;
  for (let n = 0; n < 1800; n++) {
    const y = h(x, z), gx = (h(x + 6, z) - h(x - 6, z)) / 12, gz = (h(x, z + 6) - h(x, z - 6)) / 12, slope = Math.hypot(gx, gz);
    path.push({ x, z, y, slope });
    if (y < WATER_LEVEL) break;
    const rx = riverX(z);
    if (toRiver && z > RIVER.from && Math.abs(x - rx) < riverHalf(z) + 1) break;
    flatRun = slope < .04 ? flatRun + 1 : 0;
    if (!toRiver && flatRun > FALLS.runOut) break;
    // Downhill, then (on the flat floor, for the Vérane's streams) more and more straight for the river.
    const flat = toRiver ? 1 - Math.min(1, slope / .06) : 0, toward = Math.sign(rx - x);
    const ax = -gx / (slope || 1) * (1 - flat * .8) + toward * flat * .8, az = -gz / (slope || 1) * (1 - flat * .8);
    const mx = dx * .55 + ax, mz = dz * .55 + az, m = Math.hypot(mx, mz) || 1;
    dx = mx / m; dz = mz / m;
    x += dx * FALLS.step; z += dz * FALLS.step;
  }
  return path;
}

/** Where a path ends: in the river, in the lake's water, or on the floor, where it sinks away. */
export const pathEnd = (path, valley) => {
  const end = path.at(-1);
  if (end.y < WATER_LEVEL) return 'water';
  if (valley.toRiver && Math.abs(end.x - riverX(end.z)) < riverHalf(end.z) + 2) return 'river';
  return 'floor';
};

/**
 * Finds the waterfalls, a valley's line point at a time (yielding after each, so the
 * search can be spread over frames), and returns them: { x, z, drop, steep, valley,
 * ends, path } each, the same every time, spread along each valley's two walls.
 */
export function* findWaterfalls() {
  const cache = new Map(), all = [];
  for (const valley of VALLEYS) {
    const line = valley.line(), candidates = [];
    for (let k = 0; k < line.length; k++) {
      const [px, pz] = line[k], [qx, qz] = line[Math.min(line.length - 1, k + 1)], [ox, oz] = line[Math.max(0, k - 1)], t = Math.hypot(qx - ox, qz - oz) || 1, nx = -(qz - oz) / t, nz = (qx - ox) / t;
      const floor = drawnHeight(px, pz, cache);
      for (const side of [-1, 1]) for (let d = 400; d <= 6000; d += 100) {
        const x = px + nx * side * d, z = pz + nz * side * d, rise = drawnHeight(x, z, cache) - floor;
        if (rise > valley.rise[1]) break;
        const slope = Math.hypot(drawnHeight(x + 20, z, cache) - drawnHeight(x - 20, z, cache), drawnHeight(x, z + 20, cache) - drawnHeight(x, z - 20, cache)) / 40;
        if (rise < valley.rise[0] || slope < FALLS.wall) continue;
        const path = streamPath(x, z, valley, cache), ends = pathEnd(path, valley);
        // The Vérane's streams must reach it; the others fall into the water or onto the floor.
        if (valley.toRiver && ends !== 'river') break;
        // The height it falls white, counted only where no wood hides it: open walls first.
        let steep = 0;
        for (let i = 1; i < path.length; i++) if (path[i].slope > FALLS.steep) steep += Math.max(0, path[i - 1].y - path[i].y) * (1 - Math.min(1, canopyAt(path[i].x, path[i].z, path[i].y, path[i].slope * .3) * 1.4));
        candidates.push({ x, z, side, drop: path[0].y - path.at(-1).y, steep, valley: valley.name, ends, path });
        break;
      }
      yield;
    }
    candidates.sort((a, b) => b.steep - a.steep);
    const chosen = [];
    for (const c of candidates) if (chosen.length < valley.count && c.steep > 150 && c.drop > 250 && chosen.every(o => Math.hypot(o.x - c.x, o.z - c.z) > valley.spacing || o.side !== c.side)) chosen.push(c);
    all.push(...chosen.map(({ side, ...fall }) => fall));
  }
  return all;
}

/** The waterfalls, all at once (see findWaterfalls). */
export function waterfalls() {
  const search = findWaterfalls();
  let step;
  while (!(step = search.next()).done);
  return step.value;
}

/**
 * The spray at a fall's foot: [x, y, z, size] puffs where its last white drop ends,
 * where the steep water meets the floor or the lake.
 */
export function mistPuffs(fall) {
  const path = fall.path, puffs = [];
  let foot = -1;
  for (let i = path.length - 1; i > 0; i--) if (path[i - 1].slope > FALLS.steep) { foot = i; break; }
  if (foot < 0) return puffs;
  const p = path[foot], M = FALLS.mist;
  for (let k = 0; k < M.puffs; k++) {
    const a = k * 2.399, r = M.spread * Math.sqrt((k + .5) / M.puffs), size = M.size[0] + (M.size[1] - M.size[0]) * ((k * 37) % 7) / 6;
    puffs.push([p.x + Math.cos(a) * r, Math.max(p.y, WATER_LEVEL) + size * .3, p.z + Math.sin(a) * r, size]);
  }
  return puffs;
}

/**
 * The ribbon of one stream: two vertices a path point, uv (across, metres down), its slope there,
 * and fade (1, falling to 0 over its last stretch when it sinks away into the floor).
 */
export function streamGeometry(path, sinks = false) {
  const positions = [], uvs = [], slopes = [], fades = [], index = [];
  let along = 0;
  const n = path.length;
  path.forEach((p, i) => {
    const q = path[Math.min(n - 1, i + 1)], o = path[Math.max(0, i - 1)], tx = q.x - o.x, tz = q.z - o.z, t = Math.hypot(tx, tz) || 1;
    if (i) along += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z, p.y - path[i - 1].y);
    const k = i / Math.max(1, n - 1);
    // A fall comes down in steps: it flares out in spray over each and narrows between them, and wavers side to side.
    const steps = .72 + .7 * Math.max(0, Math.sin(along * .021 + p.x * .001)) ** 2 + .15 * Math.sin(along * .067);
    // How far it is falling rather than running, eased so width, waver and lift change without a jump.
    const fall = Math.min(1, Math.max(0, (p.slope - FALLS.steep * .3) / (FALLS.steep * .5)));
    const fallW = (FALLS.width.fall[0] + (FALLS.width.fall[1] - FALLS.width.fall[0]) * Math.min(1, k * 3)) * steps, runW = FALLS.width.stream[0] + (FALLS.width.stream[1] - FALLS.width.stream[0]) * k;
    const w = (runW + (fallW - runW) * fall) / 2, waver = (Math.sin(along * .013) * 9 + Math.sin(along * .041) * 3) * fall;
    const lift = FALLS.lift.stream + (FALLS.lift.fall - FALLS.lift.stream) * fall, sx = -tz / t, sz = tx / t, cx = p.x + sx * waver, cz = p.z + sz * waver, nx = sx * w, nz = sz * w;
    // Each edge on the drawn ground beneath it, so the water hugs the slope across as well as down.
    positions.push(cx + nx, drawnHeight(cx + nx, cz + nz) + lift, cz + nz, cx - nx, drawnHeight(cx - nx, cz - nz) + lift, cz - nz);
    const fade = sinks ? Math.min(1, (n - 1 - i) / 25) : 1;
    uvs.push(0, along, 1, along); slopes.push(p.slope, p.slope); fades.push(fade, fade);
    if (i) { const a = (i - 1) * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('slope', new THREE.Float32BufferAttribute(slopes, 1));
  g.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1));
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
      attribute float slope, fade;
      varying vec2 vUv;
      varying float vSlope, vFade;
      varying vec3 vWorld;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vSlope = slope; vFade = fade; vWorld = (modelMatrix * vec4(position, 1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 waterColor, skyColor, sunColor, sunDirection;
      uniform float waterLight;
      varying vec2 vUv;
      varying float vSlope, vFade;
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
        // (Dimmed with the lake's light at dusk and by night.)
        vec3 foam = mix(vec3(.72, .8, .82), vec3(.96, .97, .97), smoothstep(.3, .75, streaks)) * waterLight;
        float ripple = fallNoise(vec2(vUv.x * 3., vUv.y * .6 - time * 1.5));
        vec3 stream = mix(mix(waterColor * vec3(.5, .62, .7), vec3(.1, .13, .11) * waterLight, .4), skyColor * .9, .25 + ripple * .15);
        stream = mix(stream, vec3(.34, .32, .27) * waterLight, (1. - smoothstep(.0, .35, edge)) * .5);
        vec3 color = mix(stream, foam, white) * (.8 + .2 * max(sunDirection.y, 0.));
        float alpha = smoothstep(.0, mix(.35, .6, white), edge) * mix(1., .78 + streaks * .22, white);
        gl_FragColor = vec4(color, alpha * vFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

/**
 * The waterfalls, their streams and their spray, as a group that fills itself: call
 * group.userData.update(budget) each frame, and the search runs for up to `budget`
 * milliseconds until it is done (group.userData.done). The streams share the lake's
 * uniform objects (clock, sun, sky, water colour), so weather and time of day change them too.
 */
export function buildWaterfalls(lakeUniforms) {
  const material = fallsMaterial();
  for (const key of ['time', 'waterColor', 'skyColor', 'sunColor', 'sunDirection', 'waterLight']) material.uniforms[key] = lakeUniforms[key] ?? { value: 1 };
  const group = new THREE.Group();
  group.name = 'waterfalls';
  // Spray: soft white puffs at each fall's foot.
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d'), grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.5, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = grad; c.fillRect(0, 0, 64, 64);
  const mist = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), color: 0xf1f5f7, transparent: true, opacity: .3, depthWrite: false, fog: true });
  const search = findWaterfalls();
  group.userData.done = false;
  group.userData.update = budget => {
    mist.opacity = .3 * (lakeUniforms.waterLight?.value ?? 1);
    if (group.userData.done) return;
    const start = performance.now();
    while (performance.now() - start < budget) {
      const step = search.next();
      if (!step.done) continue;
      for (const fall of step.value) {
        group.add(new THREE.Mesh(streamGeometry(fall.path, fall.ends === 'floor'), material));
        for (const [x, y, z, size] of mistPuffs(fall)) { const puff = new THREE.Sprite(mist); puff.position.set(x, y, z); puff.scale.setScalar(size); group.add(puff); }
      }
      group.userData.done = true;
      break;
    }
  };
  return group;
}
