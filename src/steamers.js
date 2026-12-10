// Steamers and ferries: white paddle steamers plying the lakes from pier to pier,
// and car ferries crossing the Mer d'Aurin to its islands, each trailing a long
// wake. Their routes are fixed lines of waypoints over open water (worked out once
// from the terrain with a grid search, kept here, and checked by the tests); along
// them each vessel keeps a timetable that follows from the time alone: under way,
// easing in to the next pier, standing there, and on. buildSteamers draws them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WATER_LEVEL } from './regions.js';

export const STEAMERS = Object.freeze({
  dwell: 45,        // seconds at each pier
  ease: 120,        // metres over which a vessel slows into a pier and gathers way out of it
  wake: 150,        // metres of wake astern at full speed
});

// Each line: its vessel kind, how many ply it, their speed (m/s), and its legs, pier to pier, as waypoints.
export const LINES = Object.freeze([
  Object.freeze({ name: 'Lake Azure', kind: 'paddle', boats: 2, speed: 7,
    legs: [[[-1700, -3100], [1660, 1940], [1724, 1997]], [[1724, 1997], [1640, 2077], [-920, 5437], [-1000, 5500]]] }),
  Object.freeze({ name: 'Lac Serein', kind: 'paddle', boats: 2, speed: 7.5,
    legs: [[[-8088, 21125], [-8088, 21205], [-3688, 29765], [-3600, 29870]], [[-3600, 29870], [-3520, 29817], [11200, 23497], [11255, 23417]]] }),
  Object.freeze({ name: "Aurin – Île d'Est", kind: 'ferry', boats: 1, speed: 9,
    legs: [[[4899, 46493], [4899, 46573], [15299, 57373], [15379, 57693], [15299, 57773], [15230, 57800]]] }),
  Object.freeze({ name: "Aurin – Île d'Ouest", kind: 'ferry', boats: 1, speed: 9,
    legs: [[[4899, 46493], [4834, 46573], [-8926, 56733], [-9006, 56785]]] }),
  Object.freeze({ name: 'Lac Long', kind: 'paddle', boats: 1, speed: 7,
    legs: [[[51928, -42045], [44327, -49647]]] }),
]);

/** A line's route: its points, the distance along it to each, and the distances of its piers (each leg's ends). */
export function lineRoute(line) {
  const points = [], along = [], piers = [0];
  for (const leg of line.legs) leg.forEach((p, k) => {
    if (points.length && k === 0) return;
    const last = points.at(-1);
    along.push(last ? along.at(-1) + Math.hypot(p[0] - last[0], p[1] - last[1]) : 0);
    points.push(p);
    if (k === leg.length - 1) piers.push(along.at(-1));
  });
  return { points, along, piers, length: along.at(-1) };
}

/** The point and heading at distance d along a route: { x, z, heading } (heading: radians from +x towards +z). */
function along(route, d) {
  const { points, along: at } = route;
  let i = 1;
  while (i < at.length - 1 && at[i] < d) i++;
  const a = points[i - 1], b = points[i], t = Math.min(1, Math.max(0, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/**
 * Where vessel `k` of a line is at `time`: { x, z, heading, speed } (speed 0 to 1 of its
 * service speed). It runs the line out and back, standing STEAMERS.dwell seconds at
 * every pier, slowing into each over STEAMERS.ease metres; its fellows on the line keep
 * the same timetable spread evenly through it.
 */
export function steamerPose(line, route, k, time) {
  const S = STEAMERS, v = line.speed;
  // One leg's time: the run at speed, plus the slower ends (average half speed over each ease), plus the stop.
  const legs = [];
  for (let i = 0; i < route.piers.length - 1; i++) {
    const length = route.piers[i + 1] - route.piers[i], ease = Math.min(S.ease, length / 2);
    legs.push({ from: route.piers[i], length, ease, run: (length - 2 * ease) / v + 4 * ease / v });
  }
  const out = legs.reduce((s, l) => s + l.run + S.dwell, 0), cycle = 2 * out;
  let t = ((time + k / line.boats * cycle + line.name.length * 37) % cycle + cycle) % cycle;
  const back = t >= out;
  if (back) t -= out;
  const order = back ? [...legs].reverse() : legs;
  for (const leg of order) {
    if (t < S.dwell) return pose(route, back ? leg.from + leg.length : leg.from, back, 0);
    t -= S.dwell;
    if (t < leg.run) {
      // Easing: accelerate over the first `ease` metres, cruise, slow over the last; s is the distance run so far.
      const te = 2 * leg.ease / v, cruise = leg.run - 2 * te;
      let s, speed;
      if (t < te) { const u = t / te; s = leg.ease * u * u; speed = u; }
      else if (t < te + cruise) { s = leg.ease + (t - te) * v; speed = 1; }
      else { const u = (t - te - cruise) / te; s = leg.length - leg.ease * (1 - u) * (1 - u); speed = 1 - u; }
      return pose(route, back ? leg.from + leg.length - s : leg.from + s, back, speed);
    }
    t -= leg.run;
  }
  return pose(route, back ? 0 : route.length, back, 0);
}
function pose(route, d, back, speed) {
  const p = along(route, Math.min(route.length - .01, Math.max(.01, d)));
  return { x: p.x, z: p.z, heading: p.heading + (back ? Math.PI : 0), speed };
}

// ---- Geometry: bows towards +z, the waterline at y = 0 --------------------------------
const WHITE = [.95, .95, .93], CREAM = [.93, .89, .78], GLASS = [.12, .16, .2], BLACK = [.08, .08, .08], RED = [.6, .12, .1], YELLOW = [.92, .72, .2], WOOD = [.55, .4, .26], BLUE = [.12, .25, .5];
function painted(geometry, colour) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry; g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(colour).flat(), 3));
  return g;
}
const box = (w, h, d, x, y, z, c) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
/** A hull: a deck outline with a pointed bow and a rounded stern, extruded down to its keel. */
function hull(length, beam, depth, colour, freeboard) {
  const s = new THREE.Shape(), l = length / 2, b = beam / 2;
  s.moveTo(-b, -l + b * .6); s.quadraticCurveTo(-b, -l, 0, -l); s.quadraticCurveTo(b, -l, b, -l + b * .6);
  s.lineTo(b, l * .45); s.quadraticCurveTo(b * .9, l * .9, 0, l); s.quadraticCurveTo(-b * .9, l * .9, -b, l * .45); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: depth + freeboard, bevelEnabled: false });
  // The shape is in x-y; lay it flat (y → z) with its deck at y = freeboard.
  g.rotateX(Math.PI / 2); g.translate(0, freeboard, 0);
  return painted(g, colour);
}

/** A paddle steamer, 54 m: a white hull with a red boot-top, two decks of saloons with windows, paddle boxes and a yellow funnel. */
export function paddleSteamerGeometry() {
  return mergeGeometries([
    hull(54, 9, 2, WHITE, 1.6), hull(54.3, 9.3, .6, RED, .2),
    box(32, 2.6, 7.4, 0, 2.9, -2, CREAM), box(32.2, .9, 7.5, 0, 3.1, -2, GLASS), box(34, .25, 8.6, 0, 4.3, -2, WHITE),
    box(20, 2.2, 6.4, 0, 5.5, -5, CREAM), box(20.2, .8, 6.5, 0, 5.7, -5, GLASS), box(22, .25, 7.4, 0, 6.7, -5, WHITE),
    box(4, 2, 3, 0, 7.8, 6, WHITE), box(4.1, .7, 3.1, 0, 8.1, 6, GLASS),
    // The paddle boxes amidships, either side.
    ...[-1, 1].map(s => painted(new THREE.CylinderGeometry(3.4, 3.4, 2.2, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(s * 5.6, 2.2, 2), WHITE)),
    painted(new THREE.CylinderGeometry(1.1, 1.2, 6, 12).translate(0, 9.5, 0), YELLOW), painted(new THREE.CylinderGeometry(1.15, 1.15, 1, 12).translate(0, 12.6, 0), BLACK),
    box(.2, 9, .2, 0, 9, 20, WOOD), box(.2, 9, .2, 0, 10, -18, WOOD),
  ]);
}

/** A car ferry, 78 m: a blue hull, a white superstructure of three decks with a bridge, and a funnel. */
export function ferryGeometry() {
  return mergeGeometries([
    hull(78, 15, 3, BLUE, 3.2), hull(78.3, 15.3, .8, RED, .2),
    box(52, 3, 13.5, 0, 4.7, -6, WHITE), box(52.2, 1, 13.6, 0, 5.1, -6, GLASS),
    box(40, 2.8, 12, 0, 7.6, -8, WHITE), box(40.2, .9, 12.1, 0, 7.9, -8, GLASS),
    box(14, 2.4, 13, 0, 10.2, 10, WHITE), box(14.2, 1.1, 13.1, 0, 10.6, 10, GLASS),
    painted(new THREE.CylinderGeometry(1.8, 2.1, 6, 12).translate(0, 12, -18), WHITE), painted(new THREE.CylinderGeometry(1.85, 1.85, 1.4, 12).translate(0, 15.3, -18), BLUE),
    box(.3, 7, .3, 0, 14, 12, [.4, .4, .42]),
  ]);
}

/** A wake: two arms of foam spreading from the stern with clear water between, and a churned trail down the middle, fading astern. 1 long. */
export function wakeGeometry() {
  // Across the wake, as fractions of its half-width there, and the foam's alpha: the two arms (thin bright
  // lines with clear water inside them) and the churned trail down the middle.
  const across = [[-1.1, 0], [-1, .85], [-.9, 0], [-.16, 0], [-.07, .5], [0, .65], [.07, .5], [.16, 0], [.9, 0], [1, .85], [1.1, 0]];
  const positions = [], colors = [], index = [], n = 30, m = across.length;
  for (let i = 0; i <= n; i++) {
    const u = i / n, w = .03 + u * .5, fade = (1 - u) ** 1.4;
    for (const [f, a] of across) { positions.push(f * w, 0, -u); colors.push(1, 1, 1, a * fade); }
    if (i) for (let k = 0; k < m - 1; k++) { const a = (i - 1) * m + k, b = i * m + k; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  return g;
}

/** The steamers and ferries with their wakes; group.userData.update(time) moves them. */
export function buildSteamers() {
  const group = new THREE.Group(); group.name = 'steamers';
  const routes = LINES.map(lineRoute), dummy = new THREE.Object3D();
  const count = kind => LINES.filter(l => l.kind === kind).reduce((s, l) => s + l.boats, 0);
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .05 });
  const meshes = { paddle: new THREE.InstancedMesh(paddleSteamerGeometry(), solid, count('paddle')), ferry: new THREE.InstancedMesh(ferryGeometry(), solid, count('ferry')) };
  const wakes = new THREE.InstancedMesh(wakeGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), count('paddle') + count('ferry'));
  for (const m of [meshes.paddle, meshes.ferry, wakes]) { m.frustumCulled = false; group.add(m); }
  group.userData.update = time => {
    const n = { paddle: 0, ferry: 0 };
    let w = 0;
    LINES.forEach((line, l) => {
      const length = line.kind === 'ferry' ? 78 : 54, beam = line.kind === 'ferry' ? 15 : 9;
      for (let k = 0; k < line.boats; k++) {
        const p = steamerPose(line, routes[l], k, time);
        dummy.position.set(p.x, WATER_LEVEL, p.z); dummy.rotation.set(0, Math.PI / 2 - p.heading, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        meshes[line.kind].setMatrixAt(n[line.kind]++, dummy.matrix);
        // The wake from the stern, as long as the way the vessel has on it (a stub at a pier).
        const sx = p.x - Math.cos(p.heading) * length * .45, sz = p.z - Math.sin(p.heading) * length * .45, long = STEAMERS.wake * (.03 + p.speed);
        dummy.position.set(sx, WATER_LEVEL + .15, sz); // A Kelvin wake: its arms spread at about 19.5° either side of the track (tan 19.5° ≈ .35).
        dummy.scale.set(long * .7 + beam, 1, long); dummy.updateMatrix();
        wakes.setMatrixAt(w++, dummy.matrix);
      }
    });
    for (const m of [meshes.paddle, meshes.ferry, wakes]) m.instanceMatrix.needsUpdate = true;
  };
  group.userData.update(0);
  return group;
}
