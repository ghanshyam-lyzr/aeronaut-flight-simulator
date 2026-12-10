// Argent 2000: a ski resort in the high cirque behind Mont Argent, above the
// alpine lake. A village of snow-roofed chalets and two hotels on the cirque
// floor; four chairlifts climbing to the ridges, their chairs circling; and
// groomed pistes, white corridors cut through the trees, winding back down to
// the village from each lift's top, where a mountain restaurant stands.
// The pistes and the lifts are worked out from the terrain once (pure data
// here, with the meshes built by buildSkiResort).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, hash } from './terrain.js';
import { cableRoute, gondolaPositions } from './landmarks.js';
import { drawnHeight } from './rivers.js';
import { LIT } from './lighting.js';

export const RESORT = Object.freeze({
  name: 'Argent 2000',
  base: [-5900, -5150],     // the village, on the cirque's floor at about 1,460 m
  lifts: Object.freeze([
    Object.freeze({ name: 'Les Crêtes', to: [-5438, -6419] }),
    Object.freeze({ name: 'La Combe', to: [-6276, -6184] }),
    Object.freeze({ name: 'Le Plan', to: [-6379, -3834] }),
    Object.freeze({ name: 'Le Col', to: [-4866, -4968] }),
  ]),
  // A chairlift's cable: short stations, low pylons every couple of hundred metres, chairs on short hangers.
  cable: Object.freeze({ station: 7, sag: .012, clearance: 9, pylon: 13, maxSpan: 210, hang: 2.6, gauge: 5, cabins: 70, speed: 2.4 }),
  piste: Object.freeze({ width: 46, step: 10, across: 5, lift: .15, arrive: 90 }),
  village: Object.freeze({ chalets: 60, radius: [60, 320], hotels: 2 }),
  // The ski jump on the slope above the village: its inrun's start (the hill's top) and the way it faces.
  jump: Object.freeze({ top: [-5600, -5670], tower: 26, inrun: 105, landing: 130, outrun: 70, width: 5, hill: 34 }),
  // Floodlights along the two blue runs for night skiing, and lamps at the lift stations.
  lights: Object.freeze({ spacing: 55, height: 9, pistes: [1, 7] }),
});

/** A lift's bottom station: a little way out from the village towards its top, so the four do not stand together. */
const liftFoot = to => {
  const [bx, bz] = RESORT.base, d = Math.hypot(to[0] - bx, to[1] - bz);
  return [bx + (to[0] - bx) / d * 70, bz + (to[1] - bz) / d * 70];
};

/** The chairlifts: { name, route } each, route as landmarks.js cableRoute gives it. */
export const skiLifts = () => RESORT.lifts.map(l => {
  const [x, z] = liftFoot(l.to);
  return { name: l.name, route: cableRoute({ x, z, to: l.to, cable: RESORT.cable }) };
});

/**
 * A piste from (x, z) down to the village: [{ x, z }] every piste.step metres, down the
 * slope, drawn towards the village, and swinging from side to side (with momentum)
 * as a groomed run does. `lean` sets how much it follows the fall line.
 */
export function pistePath(x, z, lean = .6, swing = 1) {
  const [bx, bz] = RESORT.base, path = [];
  let dx = 0, dz = 0;
  for (let n = 0; n < 600; n++) {
    path.push({ x, z });
    const tx = bx - x, tz = bz - z, t = Math.hypot(tx, tz);
    if (t < RESORT.piste.arrive) break;
    const gx = (groundHeight(x + 8, z) - groundHeight(x - 8, z)) / 16, gz = (groundHeight(x, z + 8) - groundHeight(x, z - 8)) / 16, g = Math.hypot(gx, gz) || 1;
    // Down the fall line, towards the village, and across the slope in long swings.
    // (The longer it runs, the more it makes for the village, so no run loses itself in another hollow.)
    const k = lean * Math.max(.15, 1 - n / 160), across = Math.sin(n * .09 * swing) * .45 * Math.min(1, t / 400);
    const ax = -gx / g * k + tx / t * (1 - k) - gz / g * across, az = -gz / g * k + tz / t * (1 - k) + gx / g * across;
    const mx = dx * .6 + ax, mz = dz * .6 + az, m = Math.hypot(mx, mz) || 1;
    dx = mx / m; dz = mz / m;
    x += dx * RESORT.piste.step; z += dz * RESORT.piste.step;
  }
  return path;
}

/** The pistes: two from each lift's top, one down the fall line and one winding wider. */
export const skiPistes = () => RESORT.lifts.flatMap((l, i) => [
  { name: `${l.name} — piste rouge`, path: pistePath(l.to[0], l.to[1], .7, 1 + i * .13) },
  { name: `${l.name} — piste bleue`, path: pistePath(l.to[0] + 50, l.to[1] + 40, .45, .7 + i * .11) },
]);

// Piste coverage on a 10 m grid, for keeping trees and ground cover off the snow.
let pisteCells = null;
const cellKey = (i, j) => i * 100003 + j;
/** Whether (x, z) is on one of the pistes (or its edge), or by a lift's line. */
export function onPiste(x, z) {
  const [bx, bz] = RESORT.base;
  if (Math.abs(x - bx) > 2600 || Math.abs(z - bz) > 2600) return false;
  if (!pisteCells) {
    pisteCells = new Set();
    const mark = (px, pz, r) => { for (let i = Math.floor((px - r) / 10); i <= Math.floor((px + r) / 10); i++) for (let j = Math.floor((pz - r) / 10); j <= Math.floor((pz + r) / 10); j++) if (Math.hypot(i * 10 + 5 - px, j * 10 + 5 - pz) < r + 7) pisteCells.add(cellKey(i, j)); };
    for (const p of skiPistes()) for (const q of p.path) mark(q.x, q.z, RESORT.piste.width / 2 + 4);
    for (const l of skiLifts()) for (let u = 0; u <= 1; u += .01) { const a = l.route.at(u); mark(a.x, a.z, 10); }
  }
  return pisteCells.has(cellKey(Math.floor(x / 10), Math.floor(z / 10)));
}

/** A piste's snow: RESORT.piste.across vertices a step, each on the drawn ground, its colour's alpha fading at the edges. */
export function pisteGeometry(path, width = RESORT.piste.width) {
  const P = RESORT.piste, positions = [], colors = [], index = [], n = P.across - 1, cache = new Map();
  path.forEach((p, i) => {
    const q = path[Math.min(path.length - 1, i + 1)], o = path[Math.max(0, i - 1)], tx = q.x - o.x, tz = q.z - o.z, t = Math.hypot(tx, tz) || 1;
    // Wider where the run is wide open, narrower in the woods: a slow wobble.
    const w = width / 2 * (.85 + .3 * Math.sin(i * .05 + p.x * .01));
    for (let k = 0; k < P.across; k++) {
      const s = (k / n * 2 - 1) * w, x = p.x - tz / t * s, z = p.z + tx / t * s;
      positions.push(x, drawnHeight(x, z, cache) + P.lift, z);
      // Groomed corduroy: rows a shade apart across the run; softer snow at its edges.
      const shade = .93 + (k % 2) * .04, edge = k === 0 || k === n ? 0 : 1;
      colors.push(shade, shade + .01, shade + .03, edge);
    }
    if (i) for (let k = 0; k < n; k++) { const a = (i - 1) * P.across + k, b = i * P.across + k; index.push(a, a + 1, b, a + 1, b + 1, b); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The village: chalets { x, z, w, d, h, turn, tone } round the cirque floor, on gentle ground, off the pistes and lifts; the first RESORT.village.hotels are the hotels. */
export function skiVillage() {
  const [bx, bz] = RESORT.base, V = RESORT.village, out = [];
  for (let n = 0; n < 1500 && out.length < V.chalets + V.hotels; n++) {
    const r = q => hash(n * 31 + q, 7121 + q * 13), hotel = out.length < V.hotels;
    const a = r(1) * Math.PI * 2, d = hotel ? 60 + r(2) * 60 : V.radius[0] + r(2) * (V.radius[1] - V.radius[0]);
    const x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d, y = groundHeight(x, z);
    const slope = Math.hypot(groundHeight(x + 10, z) - y, groundHeight(x, z + 10) - y) / 10;
    if (slope > (hotel ? .3 : .55) || onPiste(x, z)) continue;
    const size = hotel ? [34, 15, 16] : [9 + r(3) * 6, 8 + r(4) * 4, 6 + r(5) * 3];
    if (out.some(o => Math.hypot(o.x - x, o.z - z) < (Math.max(o.w, o.d) + Math.max(size[0], size[1])) * .7)) continue;
    out.push({ x, z, w: size[0], d: size[1], h: size[2], turn: Math.atan2(groundHeight(x + 10, z) - y, groundHeight(x, z + 10) - y) + (r(6) - .5) * .3, tone: r(7) });
  }
  return out;
}

/**
 * The ski jump: { start, takeoff, judges } points ({ x, y, z, ground }), the inrun's
 * trestle points, and the snow path of its landing hill and outrun, down the slope
 * from RESORT.jump.top towards the village.
 */
export function skiJump() {
  const J = RESORT.jump, [tx, tz] = J.top, [bx, bz] = RESORT.base, d = Math.hypot(bx - tx, bz - tz), ux = (bx - tx) / d, uz = (bz - tz) / d;
  // On the drawn ground where that stands higher than the true ground, so no part is buried in the coarse slope.
  const point = (along, lift) => { const x = tx + ux * along, z = tz + uz * along, ground = Math.max(groundHeight(x, z), drawnHeight(x, z)); return { x, y: ground + lift, z, ground }; };
  const start = point(0, J.tower), takeoff = point(J.inrun, 3.5);
  const inrun = Array.from({ length: 9 }, (_, k) => { const p = point(J.inrun * (k + 1) / 10, 0); return { ...p, y: start.y + (takeoff.y - start.y) * (k + 1) / 10 }; });
  const hill = [];
  for (let a = J.inrun + 4; a <= J.inrun + J.landing + J.outrun; a += 8) hill.push({ x: tx + ux * a, z: tz + uz * a });
  // The judges' tower beside the landing hill, a third of the way down.
  const judges = { ...point(J.inrun + J.landing * .35, 0) };
  judges.x += -uz * 32; judges.z += ux * 32; judges.ground = Math.max(groundHeight(judges.x, judges.z), drawnHeight(judges.x, judges.z));
  return { start, takeoff, inrun, hill, judges };
}

/** Night lights: { positions, tints, sizes } for night-lights.js: floodlights along the blue runs and lamps at the lift stations. */
export function skiLights() {
  const L = RESORT.lights, positions = [], tints = [], sizes = [], pistes = skiPistes();
  for (const index of L.pistes) {
    const path = pistes[index].path;
    let since = L.spacing;
    for (let i = 1; i < path.length; i++) {
      since += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
      if (since < L.spacing) continue;
      since = 0;
      const tx = path[i].x - path[i - 1].x, tz = path[i].z - path[i - 1].z, t = Math.hypot(tx, tz) || 1, side = i % 2 ? 1 : -1, off = RESORT.piste.width / 2 + 3;
      const x = path[i].x - tz / t * off * side, z = path[i].z + tx / t * off * side;
      positions.push(x, drawnHeight(x, z) + L.height, z); tints.push(.95, .97, 1); sizes.push(8);
    }
  }
  for (const { route } of skiLifts()) for (const p of [route.supports[0], route.supports.at(-1)]) { positions.push(p.x, p.ground + 8, p.z); tints.push(1, .85, .6); sizes.push(4); }
  return { positions, tints, sizes };
}

/** A gable roof over a unit box (1 by 1 in plan, from y 0 up to 1), its ridge along x, its eaves overhanging. */
function roofGeometry() {
  const e = .14, shape = new THREE.Shape([new THREE.Vector2(-.5 - e, 0), new THREE.Vector2(.5 + e, 0), new THREE.Vector2(0, .55)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1 + e * 2, bevelEnabled: false });
  g.translate(0, 0, -.5 - e); g.rotateY(Math.PI / 2);
  return g;
}

/**
 * The resort's meshes: village, lift stations, pylons, cables, chairs (posed by
 * group.userData.update(time)) and pistes, in one group.
 */
export function buildSkiResort() {
  const group = new THREE.Group(); group.name = RESORT.name;
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  // The pistes.
  const snow = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const all = skiPistes(), floodlit = RESORT.lights.pistes;
  const pistes = new THREE.Mesh(mergeGeometries(all.filter((_, i) => !floodlit.includes(i)).map(p => pisteGeometry(p.path))), snow); pistes.name = 'pistes'; pistes.renderOrder = 1;
  // The floodlit runs glow under their lamps after dark (LIT: lighting.js, 0 by day, 1 at night).
  const lit = snow.clone(); lit.emissive.set(0xdde6ff);
  const night = new THREE.Mesh(mergeGeometries(floodlit.map(i => pisteGeometry(all[i].path))), lit); night.name = 'floodlit pistes'; night.renderOrder = 1;
  night.onBeforeRender = () => { lit.emissiveIntensity = LIT.value * .75; };
  group.add(pistes, night);
  // The village: timber chalets on stone plinths under snowy roofs, and two big hotels; a restaurant at each lift's top.
  const houses = [...skiVillage(), ...RESORT.lifts.map((l, i) => {
    const [x, z] = l.to, d = Math.hypot(x - RESORT.base[0], z - RESORT.base[1]);
    return { x: x + (x - RESORT.base[0]) / d * 40, z: z + (z - RESORT.base[1]) / d * 40, w: 18, d: 11, h: 6, turn: i, tone: .5 };
  })];
  const bodyMaterial = new THREE.MeshStandardMaterial({ roughness: .85 });
  // Lit windows at night: night-lights.js lights the instanced boxes marked as having windows (facade, unused by day here).
  bodyMaterial.userData.windows = true;
  const bodyGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  bodyGeometry.setAttribute('facade', new THREE.InstancedBufferAttribute(new Float32Array(houses.length * 3), 3));
  const body = new THREE.InstancedMesh(bodyGeometry, bodyMaterial, houses.length);
  const roof = new THREE.InstancedMesh(roofGeometry(), new THREE.MeshStandardMaterial({ roughness: .7 }), houses.length);
  houses.forEach((c, i) => {
    // On a slope a chalet stands on its lowest corner, its stone plinth going into the hill.
    let y = Infinity;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const px = c.x + (Math.cos(c.turn) * sx * c.w + Math.sin(c.turn) * sz * c.d) / 2, pz = c.z + (-Math.sin(c.turn) * sx * c.w + Math.cos(c.turn) * sz * c.d) / 2;
      y = Math.min(y, groundHeight(px, pz), drawnHeight(px, pz));
    }
    y -= 1.5;
    dummy.position.set(c.x, y, c.z); dummy.rotation.set(0, c.turn, 0); dummy.scale.set(c.w, c.h + 1.5, c.d); dummy.updateMatrix();
    body.setMatrixAt(i, dummy.matrix); body.setColorAt(i, color.setHSL(.07 + c.tone * .03, .45, .26 + c.tone * .14));
    dummy.position.y = y + c.h + 1.5; dummy.scale.set(c.w, Math.min(c.w, c.d) * .9, c.d); dummy.updateMatrix();
    roof.setMatrixAt(i, dummy.matrix); roof.setColorAt(i, color.setRGB(.9, .92, .95));
  });
  group.add(body, roof);
  // The ski jump: start tower, inrun on its trestles, takeoff and judges' tower; its landing hill and outrun in snow.
  const jump = skiJump(), J = RESORT.jump, concrete = [], snowHill = [];
  const beam = (a, b, w, h, list = concrete) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), g = new THREE.BoxGeometry(w, h, len);
    dummy.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); dummy.scale.set(1, 1, 1); dummy.lookAt(b.x, b.y, b.z); dummy.updateMatrix();
    list.push(g.applyMatrix4(dummy.matrix).toNonIndexed());
  };
  beam(jump.start, jump.takeoff, J.width, .8);
  for (const [k, p] of jump.inrun.entries()) if (k % 2 === 0) beam({ x: p.x, y: p.ground - 2, z: p.z }, { x: p.x, y: p.y - .4, z: p.z }, .9, .9);
  beam({ x: jump.start.x, y: jump.start.ground - 2, z: jump.start.z }, { x: jump.start.x, y: jump.start.y + 6, z: jump.start.z }, 8, 8);
  beam({ x: jump.judges.x, y: jump.judges.ground - 1, z: jump.judges.z }, { x: jump.judges.x, y: jump.judges.ground + 14, z: jump.judges.z }, 5, 6);
  const tower = new THREE.Mesh(mergeGeometries(concrete.map(g => { g.deleteAttribute('uv'); return g; })), new THREE.MeshStandardMaterial({ color: 0x6f747c, roughness: .75, metalness: .2 }));
  tower.name = 'ski jump'; group.add(tower);
  const hill = new THREE.Mesh(pisteGeometry(jump.hill, J.hill), snow); hill.renderOrder = 1; group.add(hill);
  // The snowpark at the foot of a blue run: kickers and rails.
  const park = [], parkPath = skiPistes()[3].path, at = Math.max(2, parkPath.length - 22);
  for (let k = 0; k < 6; k++) {
    const p = parkPath[at + k * 3] ?? parkPath.at(-2), q = parkPath[Math.min(parkPath.length - 1, at + k * 3 + 1)], y = drawnHeight(p.x, p.z);
    const kicker = k % 2 ? new THREE.BoxGeometry(.3, .6, 12).translate((k % 4 - 1.5) * 6, 1, 0) : new THREE.CylinderGeometry(0, 1, 1, 4, 1).scale(7, 2.6, 7).rotateY(Math.PI / 4).translate((k % 4 - 1.5) * 6, 1.1, 0);
    dummy.position.set(p.x, y, p.z); dummy.scale.set(1, 1, 1); dummy.lookAt(q.x, y, q.z); dummy.updateMatrix();
    park.push(kicker.applyMatrix4(dummy.matrix).toNonIndexed());
  }
  const parkMesh = new THREE.Mesh(mergeGeometries(park.map(g => { g.deleteAttribute('uv'); return g; })), new THREE.MeshStandardMaterial({ color: 0xf2f5f9, roughness: .7 }));
  parkMesh.name = 'snowpark'; group.add(parkMesh);
  // The lights for night-lights.js (world.js lights the resort with the towns).
  group.userData.lights = skiLights();
  // The lifts: a station at each end, pylons, two cables, and the chairs going round.
  dummy.scale.set(1, 1, 1);
  const lifts = skiLifts(), C = RESORT.cable, metal = new THREE.MeshStandardMaterial({ color: 0x8a9099, metalness: .5, roughness: .45 });
  const parts = [];
  for (const { route } of lifts) {
    const s = route.supports, [a, b] = [s[0], s.at(-1)], heading = Math.atan2(b.x - a.x, b.z - a.z);
    for (const [k, p] of s.entries()) {
      const station = k === 0 || k === s.length - 1;
      const g = station ? new THREE.BoxGeometry(9, 6, 14).translate(0, 3, 0) : new THREE.CylinderGeometry(.45, .6, p.y - p.ground + 1, 6).translate(0, (p.y - p.ground + 1) / 2, 0);
      g.rotateY(heading); g.translate(p.x, p.ground - .5, p.z); parts.push(g);
      if (!station) { const arm = new THREE.BoxGeometry(C.gauge + 1.6, .35, .5); arm.rotateY(heading + Math.PI / 2); arm.translate(p.x, p.y + .2, p.z); parts.push(arm); }
    }
    // The cables, both sides, as thin boxes from support to support.
    for (const side of [-1, 1]) for (let u = 0; u < 1; u += .02) {
      const p = route.at(u), q = route.at(Math.min(1, u + .02)), ox = Math.cos(heading) * side * C.gauge / 2, oz = -Math.sin(heading) * side * C.gauge / 2;
      const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), cable = new THREE.BoxGeometry(.09, .09, len);
      dummy.position.set((p.x + q.x) / 2 + ox, (p.y + q.y) / 2, (p.z + q.z) / 2 + oz); dummy.lookAt(q.x + ox, q.y, q.z + oz); dummy.updateMatrix();
      cable.applyMatrix4(dummy.matrix); parts.push(cable);
    }
  }
  const structure = new THREE.Mesh(mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)), metal); structure.name = 'chairlifts';
  group.add(structure);
  // The chairs: a hanger and a four-seat bench, coloured per lift.
  const chair = mergeGeometries([new THREE.BoxGeometry(.12, C.hang, .12).translate(0, -C.hang / 2, 0), new THREE.BoxGeometry(2.4, .25, .8).translate(0, -C.hang, 0), new THREE.BoxGeometry(2.4, .9, .15).translate(0, -C.hang + .5, -.35)]);
  const chairs = new THREE.InstancedMesh(chair, new THREE.MeshStandardMaterial({ roughness: .6 }), lifts.length * C.cabins);
  chairs.frustumCulled = false;
  const tints = [0xc8372d, 0x2d6fc8, 0xe0a628, 0x3a9b5c];
  for (let i = 0; i < chairs.count; i++) chairs.setColorAt(i, color.set(tints[Math.floor(i / C.cabins) % tints.length]));
  group.add(chairs);
  group.userData.update = time => {
    let n = 0;
    lifts.forEach(({ route }) => {
      const s = route.supports, a = s[0], b = s.at(-1), heading = Math.atan2(b.x - a.x, b.z - a.z);
      for (const { u, side } of gondolaPositions(route, time)) {
        const p = route.at(u), ox = Math.cos(heading) * side * C.gauge / 2, oz = -Math.sin(heading) * side * C.gauge / 2;
        dummy.position.set(p.x + ox, p.y, p.z + oz); dummy.rotation.set(0, heading + (side < 0 ? 0 : Math.PI), 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        chairs.setMatrixAt(n++, dummy.matrix);
      }
    });
    chairs.instanceMatrix.needsUpdate = true;
  };
  group.userData.update(0);
  return group;
}
