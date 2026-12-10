// The world map card's 3D preview: the chosen field, air start or mission route as a floating block of terrain built
// from the world's own heights, its top painted with the same chart the 2D preview shows (relief, runways, route),
// its sides cut earth, turning slowly under a sky coloured by the chosen weather. An air start hangs the aircraft at
// its starting altitude over the ground. One small WebGL renderer of its own; it draws only while it is shown.
// The arithmetic (mesh, camera orbit, sky) is pure and exported for the tests.
import * as THREE from 'three';
import { WATER_LEVEL } from './regions.js';

/** Sky colours per weather: zenith and horizon (the horizon is also the fog). */
export const DIORAMA_SKY = Object.freeze({
  clear: Object.freeze({ zenith: '#5f9fd3', horizon: '#d4e6f0' }),
  golden: Object.freeze({ zenith: '#6f6c9c', horizon: '#f3b47c' }),
  overcast: Object.freeze({ zenith: '#7d8893', horizon: '#c3c9ce' }),
});

/**
 * The block's geometry from an n × n grid of ground heights over `bounds` [x0, z0, x1, z1] (row-major, north row
 * first): a top surface (water held flat at its level) with uv 0–1 across the bounds, and four skirts down to `base`.
 * Heights are raised by `exaggeration` about `base`. Returns { positions, uvs, shade, indices, top } as plain arrays:
 * `shade` is 1 on the top and darker down the skirts; `top` is how many indices belong to the top surface.
 */
export function dioramaMesh(heights, n, bounds, base, exaggeration = 1) {
  const [x0, z0, x1, z1] = bounds, positions = [], uvs = [], shade = [], indices = [];
  const lift = h => base + (Math.max(h, WATER_LEVEL) - base) * exaggeration;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / (n - 1), v = j / (n - 1);
    positions.push(x0 + (x1 - x0) * u, lift(heights[j * n + i]), z0 + (z1 - z0) * v); uvs.push(u, 1 - v); shade.push(1);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const top = indices.length;
  // Skirts: each edge of the top, walked so the wall faces outward, dropped to the base.
  const edges = [[...Array(n).keys()].map(i => i), [...Array(n).keys()].map(j => j * n + n - 1), [...Array(n).keys()].map(i => (n - 1) * n + (n - 1 - i)), [...Array(n).keys()].map(j => (n - 1 - j) * n)];
  for (const edge of edges) {
    const start = positions.length / 3;
    for (const k of edge) {
      const x = positions[k * 3], y = positions[k * 3 + 1], z = positions[k * 3 + 2];
      positions.push(x, y, z, x, base, z); uvs.push(uvs[k * 2], uvs[k * 2 + 1], uvs[k * 2], uvs[k * 2 + 1]); shade.push(.55, .3);
    }
    for (let e = 0; e < edge.length - 1; e++) { const a = start + e * 2, b = a + 1, c = a + 2, d = a + 3; indices.push(a, c, b, b, c, d); }
  }
  return { positions, uvs, shade, indices, top };
}

/**
 * How steeply the camera looks down on a block `size` metres across whose highest point stands `rise` metres above
 * the subject: 30°, or steeper (up to 70°) so the line of sight clears that height anywhere within 45% of the block's
 * width from the subject, and the near skirt or a ridge never hides it.
 */
export function orbitElevation(rise, size) {
  return Math.min(70, Math.max(30, Math.atan((Math.max(0, rise) + size * .03) / (size * .45)) * 180 / Math.PI)) * Math.PI / 180;
}

/**
 * The camera at time `t` seconds: circling the subject (x, y, z) once a minute at `distance`, `elevation` radians
 * above it, starting from the south-east. `still` holds the first pose (reduced motion).
 */
export function orbitPose(t, subject, distance, still = false, elevation = Math.PI / 6) {
  const a = (still ? 0 : t * Math.PI * 2 / 60) + Math.PI * .75;
  return { position: { x: subject.x + Math.sin(a) * Math.cos(elevation) * distance, y: subject.y + Math.sin(elevation) * distance, z: subject.z - Math.cos(a) * Math.cos(elevation) * distance },
    target: { ...subject } };
}

/**
 * A diorama on `canvas` (sized by CSS). show(scene) builds it: { heights, n, bounds, texture (a canvas painted over
 * the bounds), subject { x, z }, extent (metres across the subject), marker { x, y, z, heading } or null, weather,
 * route { points: [[x, z]…], colour } or null: a mission's route draped over the block as a tube above the ground }.
 * It draws while shown; hide() stops it, dispose() frees it. Returns null when WebGL is not available. Options: `offset(w, h)`
 * shifts the framing ([x, y] pixels, the card's default lifts it 14%), `minutes` is one orbit's length.
 */
export function createDiorama(canvas, { reducedMotion = () => false, offset = (w, h) => [0, h * .14], minutes = 1 } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 2, 10, 400000), group = new THREE.Group();
  scene.add(group);
  let frame = 0, start = 0, shown = null, owned = [], flight = null;
  const clear = () => { for (const o of owned) o.dispose(); owned = []; group.clear(); flight = null; };

  function show({ heights, n, bounds, texture, subject, extent, marker = null, weather = 'clear', route = null }) {
    clear();
    let lo = Infinity, hi = -Infinity; for (const h of heights) { lo = Math.min(lo, Math.max(h, WATER_LEVEL)); hi = Math.max(hi, h); }
    const size = bounds[2] - bounds[0], base = lo - size * .06, exaggeration = size > 30000 ? 1.6 : 1.25;
    const mesh = dioramaMesh(heights, n, bounds, base, exaggeration), geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(mesh.uvs, 2));
    // The top wears the chart; the skirts are cut earth, darkening toward the base (vertex colours).
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(mesh.shade.flatMap(s => s === 1 ? [1, 1, 1] : [s * .78, s * .64, s * .5]), 3));
    geometry.setIndex(mesh.indices);
    geometry.addGroup(0, mesh.top, 0); geometry.addGroup(mesh.top, mesh.indices.length - mesh.top, 1);
    const map = new THREE.CanvasTexture(texture); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const top = new THREE.MeshBasicMaterial({ map, fog: true }), earth = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    group.add(new THREE.Mesh(geometry, [top, earth])); owned.push(geometry, map, top, earth);
    // The ground at the subject, for the orbit's target.
    const at = (x, z) => { const i = Math.round((x - bounds[0]) / size * (n - 1)), j = Math.round((z - bounds[1]) / (bounds[3] - bounds[1]) * (n - 1));
      const k = Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i)); return base + (Math.max(heights[k], WATER_LEVEL) - base) * exaggeration; };
    let target = { x: subject.x, y: at(subject.x, subject.z), z: subject.z };
    if (marker) {
      // The aircraft at its starting altitude: a chartreuse dart along its heading, a drop line to the ground below.
      const ground = at(marker.x, marker.z), y = base + (marker.y - base) * exaggeration, s = extent * .035;
      const shape = new THREE.Shape([new THREE.Vector2(0, -1.3), new THREE.Vector2(1, .9), new THREE.Vector2(0, .45), new THREE.Vector2(-1, .9)].map(p => p.multiplyScalar(s)));
      const dart = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xc9f461, side: THREE.DoubleSide, fog: false }));
      dart.rotation.x = -Math.PI / 2; dart.rotation.z = -marker.heading; dart.position.set(marker.x, y, marker.z);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(marker.x, y, marker.z), new THREE.Vector3(marker.x, ground, marker.z)]),
        new THREE.LineDashedMaterial({ color: 0xc9f461, dashSize: s * .6, gapSize: s * .4, fog: false }));
      line.computeLineDistances();
      group.add(dart, line); owned.push(dart.geometry, dart.material, line.geometry, line.material);
      target = { x: marker.x, y: (y + ground) / 2, z: marker.z };
    }
    if (route?.points.length) { addRoute(route, at, extent); target = { ...target, y: target.y + extent * .02 }; }
    const sky = DIORAMA_SKY[weather] ?? DIORAMA_SKY.clear;
    canvas.style.background = `linear-gradient(${sky.zenith}, ${sky.horizon} 78%)`;
    scene.fog = new THREE.Fog(sky.horizon, extent * 1.8, extent * 4.5);
    shown = { target, distance: extent * 1.3, elevation: orbitElevation(base + (hi - base) * exaggeration - target.y, size) };
    start = performance.now(); loop();
  }

  // The route: a tube a little above the ground (sampled along each leg so it clears every ridge), dashed drop
  // lines from each turn point, a white ring at the start and a disc in the route's colour at the end.
  function addRoute({ points, colour }, at, extent) {
    const clear = extent * .028, step = extent / 70, path = [];
    points.forEach(([x, z], i) => {
      if (i) {
        const [px, pz] = points[i - 1], d = Math.hypot(x - px, z - pz), k = Math.max(1, Math.ceil(d / step));
        for (let j = 1; j < k; j++) { const t = j / k; path.push([px + (x - px) * t, pz + (z - pz) * t, false]); }
      }
      path.push([x, z, true]);
    });
    // Height: the ground plus clearance, eased so the tube glides over ridges instead of tracing every bump.
    let ys = path.map(([x, z]) => at(x, z) + clear);
    for (let pass = 0; pass < 3; pass++) ys = ys.map((y, i) => Math.max(y, ((ys[i - 1] ?? y) + y + (ys[i + 1] ?? y)) / 3));
    const vs = path.map(([x, z], i) => new THREE.Vector3(x, ys[i], z)), color = new THREE.Color(colour);
    const own = (...o) => { owned.push(...o); };
    if (vs.length > 1) {
      const curve = new THREE.CatmullRomCurve3(vs, false, 'centripetal', .2);
      // A small aircraft flies the route, round and round: a white dart edged in the route's colour, nose along the
      // tangent (the shape's +Y turned to +Z, which lookAt points down the path).
      const s = extent * .042, nose = [[0, 1.4], [1, -.9], [0, -.45], [-1, -.9]];
      const dartGeo = new THREE.ShapeGeometry(new THREE.Shape(nose.map(([x, y]) => new THREE.Vector2(x * s, y * s)))); dartGeo.rotateX(Math.PI / 2);
      const edgeGeo = new THREE.ShapeGeometry(new THREE.Shape(nose.map(([x, y]) => new THREE.Vector2(x * s * 1.45, y * s * 1.45)))); edgeGeo.rotateX(Math.PI / 2); edgeGeo.translate(0, -extent * .0008, 0);
      const flyer = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: 0xf6f6f1, side: THREE.DoubleSide, fog: false }), edge = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false });
      flyer.add(new THREE.Mesh(edgeGeo, edge), new THREE.Mesh(dartGeo, white)); flyer.position.copy(vs[0]); flyer.lookAt(vs[1]);
      group.add(flyer); own(dartGeo, edgeGeo, white, edge);
      const length = curve.getLength();
      flight = { curve, flyer, seconds: Math.min(24, Math.max(9, length / extent * 8)), lift: extent * .016 };
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(600, vs.length * 6), extent * .0065, 6, false), new THREE.MeshBasicMaterial({ color, fog: false }));
      const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(600, vs.length * 6), extent * .016, 6, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .25, depthWrite: false, fog: false }));
      group.add(tube, halo); own(tube.geometry, tube.material, halo.geometry, halo.material);
    }
    const dashes = new THREE.LineDashedMaterial({ color, dashSize: extent * .006, gapSize: extent * .005, transparent: true, opacity: .8, fog: false });
    own(dashes);
    path.forEach(([x, z, turn], i) => {
      if (!turn) return;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([vs[i], new THREE.Vector3(x, at(x, z), z)]), dashes);
      line.computeLineDistances(); group.add(line); own(line.geometry);
    });
    const ball = (v, r, c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: c, fog: false })); m.position.copy(v); group.add(m); own(m.geometry, m.material); };
    if (vs.length > 1) ball(vs.at(-1), extent * .012, color);
    ball(vs[0], extent * .011, 0xf4f4ef);
  }

  function loop() {
    cancelAnimationFrame(frame);
    if (!shown) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && h) {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
      // The card's title fades over the bottom of the preview: frame the subject a little above the middle.
      camera.aspect = w / h; const [ox, oy] = offset(w, h); camera.setViewOffset(w, h, ox, oy, w, h); camera.updateProjectionMatrix();
      const still = reducedMotion(), pose = orbitPose((performance.now() - start) / 1000 / minutes, shown.target, shown.distance, still, shown.elevation);
      camera.position.set(pose.position.x, pose.position.y, pose.position.z); camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      if (flight && !still) {
        const u = ((performance.now() - start) / 1000 / flight.seconds) % 1, p = flight.curve.getPointAt(u), ahead = flight.curve.getPointAt(Math.min(1, u + .004));
        flight.flyer.position.set(p.x, p.y + flight.lift, p.z);
        if (ahead.distanceToSquared(p) > 1e-6) flight.flyer.lookAt(ahead.x, ahead.y + flight.lift, ahead.z);
      }
      renderer.render(scene, camera);
      if (still) return;
    }
    frame = requestAnimationFrame(loop);
  }

  return {
    show,
    hide() { shown = null; cancelAnimationFrame(frame); },
    dispose() { this.hide(); clear(); renderer.dispose(); },
  };
}
