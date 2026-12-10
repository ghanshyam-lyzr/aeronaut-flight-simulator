// Rivers in the outer valleys, beside the Vérane (rivers.js): the Vauclair down its
// trough from the glacier's snout to Lac Long, and the meltwater of La Calotte's
// southern glaciers, which leaves Lac de la Vigie and Lac Noir in braided channels
// over a wide plain of grey outwash gravel and gathers in Lac des Graviers. Like the
// Vérane, each is narrower than the drawn terrain's grid, so its water is a ribbon
// laid flush on the drawn ground, with the Vérane's own water shader; its line is
// found on the ground, along the lowest ground near the line given for it, kept off
// the runways and Vauclair's streets, and wandering in meanders where it is free to.
import * as THREE from 'three';
import { hash } from './terrain.js';
import { drawnHeight, riverShaderMaterial } from './rivers.js';
import { AIRPORTS, footprint, localCoordinates } from './airports.js';
import { inVauclair } from './vauclair.js';
import { WATER_LEVEL } from './regions.js';

/**
 * Each river: its rough line (points [x, z] from source to mouth), its half-width at source and mouth (m), how far
 * either side the lowest ground is sought (m), its meanders' amplitude (m), and for an outwash river, its braids
 * (how many channels) and the half-width of the gravel plain they cross. `ends` says where it stops: at the sea level
 * water (`sea`) or at its last point (a lake of its own).
 */
export const VALLEY_RIVERS = Object.freeze([
  { name: 'Vauclair', half: [7, 19], search: 420, meander: 130, ends: 'sea',
    points: [[-31200, -55450], [-30000, -55000], [-24500, -53200], [-19000, -51500], [-14000, -50500], [-9500, -49600], [-5000, -49200], [-500, -48800], [5000, -48200],
      [9500, -47600], [15000, -46800], [20000, -46000], [25000, -45100], [29500, -44200], [33000, -43400], [36000, -42600], [40000, -41500]] },
  { name: 'Vigie', half: [4, 6], search: 220, meander: 30, braids: 3, gravel: 100, ends: 'lake',
    points: [[-55300, -40750], [-56100, -40500], [-56700, -39900], [-57200, -39100], [-57500, -38400], [-57000, -37900]] },
  { name: 'Noir', half: [3.5, 5], search: 220, meander: 25, braids: 3, gravel: 80, ends: 'lake',
    points: [[-61450, -41100], [-60600, -40900], [-59700, -40500], [-58900, -40000], [-58200, -39300], [-57600, -38500], [-57100, -38000]] },
]);
/** Ribbon and line: metres between cross-sections, between the line's knots, the water's lift and overlap, vertices across. */
export const VALLEY_RIBBON = Object.freeze({ step: 12, knot: 100, lift: .07, overlap: 1.4, across: 5, clear: 45 });

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** True where a river may not run: a runway, apron or their margin (and `extra` metres more), or Vauclair's streets. */
export function offLimits(x, z, extra = 0) {
  if (inVauclair(x, z)) return true;
  return AIRPORTS.some(a => {
    if (Math.abs(x - a.x) > a.runwayLength + 800 || Math.abs(z - a.z) > a.runwayLength + 800) return false;
    const f = footprint(a), { along, cross } = localCoordinates(a, x, z), m = VALLEY_RIBBON.clear + extra;
    return along > f.along[0] - m && along < f.along[1] + m && cross > f.cross[0] - m && cross < f.cross[1] + m;
  });
}

/** Resample a polyline every `step` metres along it: [x, z] points, the last one the polyline's end. */
function resample(points, step) {
  const out = [];
  let carry = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1], length = Math.hypot(bx - ax, bz - az);
    let d = carry;
    for (; d < length; d += step) out.push([ax + (bx - ax) * d / length, az + (bz - az) * d / length]);
    carry = d - length;
  }
  const end = points.at(-1), last = out.at(-1);
  if (!last || Math.hypot(end[0] - last[0], end[1] - last[1]) > step * .25) out.push(end); else out[out.length - 1] = end;
  return out;
}

/**
 * A river's line on the ground: [x, z] every VALLEY_RIBBON.step metres, from the lowest drawn ground within its search
 * either side of its rough line (a knot every VALLEY_RIBBON.knot metres), off limits avoided, smoothed, then meandering.
 */
export function riverLine(river, ground = drawnHeight) {
  const cache = new Map(), knots = resample(river.points, VALLEY_RIBBON.knot), offsets = [];
  knots.forEach(([x, z], k) => {
    const [px, pz] = knots[Math.max(0, k - 1)], [nx, nz] = knots[Math.min(knots.length - 1, k + 1)], l = Math.hypot(nx - px, nz - pz) || 1;
    const sx = -(nz - pz) / l, sz = (nx - px) / l;
    let best = null;
    for (let o = -river.search; o <= river.search; o += river.search / 8) {
      const qx = x + sx * o, qz = z + sz * o;
      // The knots keep well clear, so the smoothed line between them does too.
      if (offLimits(qx, qz, 150)) continue;
      // The lowest ground, with a little pull back to the given line so a flat floor does not toss it about.
      const cost = ground(qx, qz, cache) + Math.abs(o) * .025;
      if (!best || cost < best.cost) best = { cost, o };
    }
    offsets.push({ x, z, sx, sz, o: best ? best.o : 0 });
  });
  // Smooth the offsets twice over five knots, so the line bends rather than jumps.
  for (let pass = 0; pass < 3; pass++) {
    const o = offsets.map(k => k.o);
    offsets.forEach((k, i) => { let sum = 0, n = 0; for (let d = -2; d <= 2; d++) { const j = i + d; if (j >= 0 && j < o.length) { sum += o[j]; n++; } } k.o = sum / n; });
  }
  // Ends stay where they were given (the lakes' outlets and mouths).
  offsets[0].o = 0; offsets.at(-1).o = 0;
  const line = resample(offsets.map(k => [k.x + k.sx * k.o, k.z + k.sz * k.o]), VALLEY_RIBBON.step);
  // Meanders: a slow swing across the line, fading out at both ends, and held back near anything off limits: each
  // point's room (the share of its swing that stays clear) is eased along the line, so the river bends away smoothly.
  const seed = hash(river.points.length * 31 + Math.round(river.points[0][0]), 7) * 6.283;
  const swings = line.map(([x, z], i) => {
    // The swing's direction from the line's course over a few knots' length, so a bend never flips it.
    const [px, pz] = line[Math.max(0, i - 6)], [nx, nz] = line[Math.min(line.length - 1, i + 6)], l = Math.hypot(nx - px, nz - pz) || 1;
    const t = i * VALLEY_RIBBON.step, fade = smooth(0, 800, t) * smooth(0, 800, (line.length - 1 - i) * VALLEY_RIBBON.step);
    const swing = (Math.sin(t / 640 + seed) * .7 + Math.sin(t / 260 + seed * 2.3) * .3) * river.meander * fade;
    const sx = -(nz - pz) / l, sz = (nx - px) / l;
    let room = 1;
    while (room > 0 && offLimits(x + sx * swing * room, z + sz * swing * room)) room -= .25;
    return { x, z, sx, sz, swing, room: Math.max(0, room) };
  });
  const eased = swings.map((_, i) => { let low = 1; for (let d = -12; d <= 12; d++) low = Math.min(low, swings[Math.min(swings.length - 1, Math.max(0, i + d))].room); return low; });
  const bent = swings.map((p, i) => {
    let sum = 0, n = 0;
    for (let d = -12; d <= 12; d++) { const j = i + d; if (j >= 0 && j < eased.length) { sum += eased[j]; n++; } }
    const room = Math.min(p.room, sum / n);
    return [p.x + p.sx * p.swing * room, p.z + p.sz * p.swing * room];
  });
  // Last, wherever the line still grazes something off limits (past a runway's end, where it must swing wide), push
  // it aside just far enough, the push tapering off over 40 sections either way so the bend stays smooth.
  const push = bent.map(([x, z], i) => {
    if (!offLimits(x, z, 5)) return 0;
    const { sx, sz } = swings[i];
    for (let d = 8; d <= river.search; d += 8) for (const side of [1, -1]) if (!offLimits(x + sx * d * side, z + sz * d * side, 15)) return d * side;
    return 0;
  });
  return bent.map(([x, z], i) => {
    let best = 0;
    for (let d = -40; d <= 40; d++) { const j = i + d; if (j >= 0 && j < push.length && push[j]) { const v = push[j] * (1 - Math.abs(d) / 41); if (Math.abs(v) > Math.abs(best)) best = v; } }
    return [x + swings[i].sx * best, z + swings[i].sz * best];
  });
}

/**
 * A river's channels as ribbons: [{ points: [{ x, z, half }], braided }] — one channel, or for an outwash river
 * `braids` channels weaving across its gravel plain, splitting and rejoining.
 */
export function riverChannels(river, line = riverLine(river)) {
  const n = line.length, total = (n - 1) * VALLEY_RIBBON.step;
  const at = i => {
    const [x, z] = line[i], [px, pz] = line[Math.max(0, i - 1)], [nx, nz] = line[Math.min(n - 1, i + 1)], l = Math.hypot(nx - px, nz - pz) || 1;
    return { x, z, sx: -(nz - pz) / l, sz: (nx - px) / l, t: i * VALLEY_RIBBON.step };
  };
  const half = t => river.half[0] + (river.half[1] - river.half[0]) * t / total;
  if (!river.braids) return [{ points: line.map((_, i) => { const p = at(i); return { x: p.x, z: p.z, half: half(p.t) }; }), braided: false }];
  return Array.from({ length: river.braids }, (_, c) => ({
    braided: true,
    points: line.map((_, i) => {
      const p = at(i), spread = smooth(0, 500, p.t) * smooth(0, 350, total - p.t);
      // Each channel swings across the plain at its own pace, so the channels cross and part again.
      const o = Math.sin(p.t / (170 + c * 63) + c * 2.1) * river.gravel * .78 * spread;
      return { x: p.x + p.sx * o, z: p.z + p.sz * o, half: half(p.t) * (c ? .7 : 1) };
    }),
  }));
}

/** A ribbon along `points` ({ x, z, half }), laid on the drawn ground, with uv (across, metres along) and its fall. */
export function ribbonGeometry(points, widen = 0, lift = VALLEY_RIBBON.lift, ground = drawnHeight) {
  const positions = [], uvs = [], falls = [], index = [], m = VALLEY_RIBBON.across, k = m - 1, cache = new Map();
  let along = 0, until = null;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[Math.max(0, i - 1)], r = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(r.x - q.x, r.z - q.z) || 1;
    // Across from the river's right bank to its left (as the Vérane's ribbon runs), so its faces look up.
    const sx = (r.z - q.z) / l, sz = -(r.x - q.x) / l, w = p.half + widen + VALLEY_RIBBON.overlap;
    if (i) along += Math.hypot(p.x - q.x, p.z - q.z);
    const centre = ground(p.x, p.z, cache);
    // A sea-bound river stops where the world's water covers the drawn ground.
    if (centre < WATER_LEVEL - .3) { until = i; break; }
    const fall = Math.max(0, (ground(q.x, q.z, cache) - ground(r.x, r.z, cache)) / Math.max(1, Math.hypot(r.x - q.x, r.z - q.z)));
    for (let j = 0; j < m; j++) {
      const o = (j / k * 2 - 1) * w, x = p.x + sx * o, z = p.z + sz * o;
      positions.push(x, ground(x, z, cache) + lift, z); uvs.push(j / k, along); falls.push(fall);
    }
    if (i) for (let j = 0; j < k; j++) { const a = (i - 1) * m + j, b = i * m + j; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('fall', new THREE.Float32BufferAttribute(falls, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.until = until;
  return g;
}

/** The gravel of an outwash plain: pale grey, stony, darker where it is wet near the channels. */
function gravelMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0x8e8c84, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vGravelUv;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvGravelUv = uv;');
    shader.fragmentShader = 'varying vec2 vGravelUv;\nfloat gravelHash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Stones and bars: a coarse mottle along the plain, fading to the ground's own colour at its edges.
      vec2 q = vec2(vGravelUv.x * 9., vGravelUv.y * .11);
      float mottle = gravelHash(floor(q)) * .5 + gravelHash(floor(q * 3.1)) * .3 + gravelHash(floor(q * 9.7)) * .2;
      diffuseColor.rgb *= .78 + mottle * .38;
      float edge = 1. - abs(vGravelUv.x * 2. - 1.);
      diffuseColor.a = smoothstep(.0, .3, edge);`);
  };
  material.transparent = true; material.depthWrite = false;
  return material;
}

/**
 * The valley rivers, ready to add to the scene: one draw of water for all of them (the Vérane's shader, sharing the
 * lake's uniforms as buildRiver does) and one of outwash gravel.
 */
export function buildValleyRivers(lakeUniforms) {
  const group = new THREE.Group(); group.name = 'valley rivers';
  const water = [], gravel = [];
  for (const river of VALLEY_RIVERS) {
    const line = riverLine(river);
    for (const channel of riverChannels(river, line)) water.push(ribbonGeometry(channel.points));
    if (river.braids) gravel.push(ribbonGeometry(riverChannels({ ...river, braids: 0, half: [river.gravel, river.gravel] }, line)[0].points, 0, VALLEY_RIBBON.lift * .5));
  }
  const material = riverShaderMaterial();
  for (const key of ['time', 'waterColor', 'skyColor', 'sunColor', 'sunDirection', 'waterLight']) material.uniforms[key] = lakeUniforms?.[key] ?? { value: key === 'time' ? 0 : key === 'waterLight' ? 1 : new THREE.Color(.3, .4, .45) };
  if (lakeUniforms?.fogColor) for (const key of ['fogColor', 'fogNear', 'fogFar', 'fogDensity']) if (lakeUniforms[key]) material.uniforms[key] = lakeUniforms[key];
  material.polygonOffsetFactor = -3; material.polygonOffsetUnits = -12;
  const waterMesh = new THREE.Mesh(merge(water), material); waterMesh.name = 'valley river water';
  group.add(waterMesh);
  if (gravel.length) { const g = new THREE.Mesh(merge(gravel), gravelMaterial()); g.name = 'outwash gravel'; g.renderOrder = -1; group.add(g); }
  return group;
}

function merge(parts) {
  let count = 0, indices = 0;
  for (const p of parts) { count += p.attributes.position.count; indices += p.index.count; }
  const position = new Float32Array(count * 3), uv = new Float32Array(count * 2), fall = new Float32Array(count), index = new Uint32Array(indices);
  let v = 0, f = 0;
  for (const p of parts) {
    position.set(p.attributes.position.array, v * 3); uv.set(p.attributes.uv.array, v * 2); fall.set(p.attributes.fall.array, v);
    for (let i = 0; i < p.index.count; i++) index[f + i] = p.index.array[i] + v;
    v += p.attributes.position.count; f += p.index.count; p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('fall', new THREE.BufferAttribute(fall, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
