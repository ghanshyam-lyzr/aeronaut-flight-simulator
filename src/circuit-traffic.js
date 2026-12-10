// Circuit traffic: at every field but the hub, one of its own light aircraft
// leaves its stand, taxis out, takes off, flies a full circuit (upwind,
// crosswind, downwind, base and final), lands, taxis back and parks, all day.
// Each field's circuit is laid out for it and checked against the terrain: both
// directions off the runway, both sides of it, several widths and heights, the
// first that clears the ground everywhere wins, and a field with none has no
// circuit traffic. All in the field's frame (cross metres right of the runway's
// centreline, along from its primary threshold, y above the field).
import * as THREE from 'three';
import { groundHeight } from './terrain.js';
import { WATER_LEVEL } from './regions.js';
import { parkingSpots, apronFrame } from './airfield-dressing.js';
import { routeLegs } from './hub-airport.js';
import { bakedAircraft } from './parked-aircraft.js';
import { aircraftLights } from './nav-lights.js';

/** The aircraft that may fly circuits, the clearance asked of a circuit, and the candidates tried, in order. */
export const CIRCUIT = Object.freeze({
  types: Object.freeze(['trainer', 'bush', 'biplane', 'utility', 'ultralight', 'motorglider', 'commuter']),
  clearance: 80, widths: Object.freeze([900, 1200, 700]), heights: Object.freeze([300, 420, 560]),
  climb: .1, final: 1300, radius: 340,
});

/** The stand the circuit aircraft parks at: the first of the field's stands holding a type that flies circuits. */
export function circuitStand(airport) {
  return parkingSpots(airport).find(s => CIRCUIT.types.includes(s.type)) ?? null;
}

/** A point in the field's frame to the world's [x, z]. */
export function fieldToWorld(airport, cross, along) {
  const s = Math.sin(airport.heading), c = Math.cos(airport.heading), zl = airport.runwayLength / 2 - along;
  return [airport.x + cross * c - zl * s, airport.z + cross * s + zl * c];
}

const pt = (u, v, y = 0, speed = 0, hold = 0) => ({ u, v, y, v_: speed, hold });

/** The corner from `a` through `b` to `c` rounded into an arc of `radius` (points between a and c). */
function rounded(a, b, c, radius, steps = 6) {
  const d1 = norm(b.u - a.u, b.v - a.v), d2 = norm(c.u - b.u, c.v - b.v);
  const turn = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));
  const cut = Math.min(radius * Math.tan(turn / 2), Math.hypot(b.u - a.u, b.v - a.v) * .45, Math.hypot(c.u - b.u, c.v - b.v) * .45);
  const p0 = [b.u - d1[0] * cut, b.v - d1[1] * cut], p2 = [b.u + d2[0] * cut, b.v + d2[1] * cut], points = [];
  // A quadratic curve through the cut corner: close enough to an arc, and tangent at both ends.
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, k0 = (1 - t) ** 2, k1 = 2 * t * (1 - t), k2 = t * t;
    const y0 = a.y + (b.y - a.y) * (1 - cut / Math.hypot(b.u - a.u, b.v - a.v)), y2 = b.y + (c.y - b.y) * (cut / Math.hypot(c.u - b.u, c.v - b.v));
    points.push(pt(k0 * p0[0] + k1 * b.u + k2 * p2[0], k0 * p0[1] + k1 * b.v + k2 * p2[1], y0 + (y2 - y0) * t, b.v_));
  }
  return points;
}
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/**
 * The circuit in runway terms (u along the take-off direction from its
 * threshold, v to its right): `dir` +1 takes off from the primary threshold,
 * `side` +1 flies the circuit to the right of the runway.
 */
function layout(airport, stand, dir, side, width, height) {
  const L = airport.runwayLength, W = airport.runwayWidth, { side: apronSide, near, along: apron } = apronFrame(airport);
  // Field frame to runway terms and back.
  const toU = along => dir > 0 ? along : L - along, toV = cross => dir * cross;
  const lane = toV(near + apronSide * 7), standU = toU(stand.along), standV = toV(stand.cross), stubU = toU((apron[0] + apron[1]) / 2);
  const apronV = Math.sign(lane), edge = apronV * Math.max(3, Math.min(9, W / 2 - 3));
  const rotate = Math.min(380, L * .45), aim = Math.min(160, L * .15), H = height, D = side * width;
  const upwind = Math.max(L + 400, rotate + .7 * H / CIRCUIT.climb), finalY = Math.tan(4 * Math.PI / 180) * (CIRCUIT.final + aim);
  const stop = Math.max(stubU, Math.min(L - 40, aim + 420));
  const taxiOut = [pt(standU, standV, 0, 0, 40), pt(standU, lane, 0, 4), pt(stubU, lane, 0, 5), pt(stubU, edge, 0, 8),
    // Back down the runway's edge to the threshold, round, and onto the centreline facing down it.
    pt(32, edge, 0, 8), pt(12, edge * .4, 0, 3), pt(10, -edge * .5, 0, 3), pt(22, 0, 0, 0, 18)];
  const corners = [pt(rotate, 0, 0, 30), pt(upwind, 0, .7 * H, 40), pt(upwind, D, H, 44), pt(-CIRCUIT.final, D, .8 * H, 42), pt(-CIRCUIT.final, 0, finalY, 36), pt(aim, 0, 0, 28)];
  const air = [corners[0]];
  for (let i = 1; i < corners.length - 1; i++) air.push(...rounded(corners[i - 1], corners[i], corners[i + 1], CIRCUIT.radius));
  air.push(corners.at(-1));
  // Roll out, and turn back if the way off the runway is behind.
  const taxiIn = [pt(stop, 0, 0, 6)];
  if (stop > stubU + 1) taxiIn.push(pt(stop + 8, edge * .5, 0, 3), pt(stop - 4, edge, 0, 4));
  taxiIn.push(pt(stubU, edge, 0, 8), pt(stubU, lane, 0, 5), pt(standU, lane, 0, 4), pt(standU, standV, 0, 0));
  const points = [...taxiOut, ...air, ...taxiIn].map(p => ({ cross: dir * p.v, along: dir > 0 ? p.u : L - p.u, y: p.y, v: p.v_, hold: p.hold }));
  return { dir, side, width, height, points };
}

/**
 * How far (m) a circuit's flight stays above the clearance it needs over the
 * ground at its worst: CIRCUIT.clearance, or 60% of its height low on the
 * climb-out and final (it is not checked below 25 m). Negative if it is too low.
 */
export function circuitMargin(airport, points, ground = groundHeight) {
  let worst = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b.cross - a.cross, b.along - a.along) / 60));
    for (let k = 0; k <= n; k++) {
      const f = k / n, y = a.y + (b.y - a.y) * f;
      if (y < 25) continue;
      const [x, z] = fieldToWorld(airport, a.cross + (b.cross - a.cross) * f, a.along + (b.along - a.along) * f);
      const clear = airport.elevation + y - Math.max(ground(x, z), WATER_LEVEL);
      worst = Math.min(worst, clear - Math.min(CIRCUIT.clearance, y * .6));
    }
  }
  return worst;
}

/**
 * The field's circuit route, or null if no candidate clears the terrain:
 * { name, type, stand, dir, side, width, height, offset, gap, points } with
 * points { cross, along, y, v (m/s there), hold (s standing there) } as the hub's
 * traffic (src/hub-airport.js) uses them.
 */
export function circuitRoute(airport, ground = groundHeight) {
  const stand = circuitStand(airport);
  if (!stand || airport.parallel) return null;
  const L = airport.runwayLength, { along: apron } = apronFrame(airport), mid = (apron[0] + apron[1]) / 2;
  // Take off from the end nearer the apron first, so the taxi out is short.
  const dirs = mid > L / 2 ? [-1, 1] : [1, -1];
  for (const height of CIRCUIT.heights) for (const width of CIRCUIT.widths) for (const dir of dirs) for (const side of [-1, 1]) {
    const route = layout(airport, stand, dir, side, width, height);
    if (circuitMargin(airport, route.points, ground) < 0) continue;
    // Each field's aircraft is somewhere else in its loop.
    const offset = [...airport.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7);
    return { name: `${airport.id} circuit`, type: stand.type, stand, ...route, offset, gap: 0 };
  }
  return null;
}

const turnBy = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Where a circuit's aircraft is at `time` (s): { cross, along, y, yaw, pitch,
 * roll }. Yaw (0 toward increasing along, as the hub's traffic) eases round each
 * corner over a couple of seconds either side of it; in the air the aircraft
 * banks into its turns and holds its nose a little up.
 */
export function circuitPose(route, time, timing = routeLegs(route)) {
  const t = ((time + route.offset) % timing.period + timing.period) % timing.period, legs = timing.legs;
  let i = legs.findIndex(l => t < l.start + l.duration);
  if (i === -1) i = legs.length - 1;
  const leg = legs[i], { from: a, to: b } = leg, moving = l => l && l.from !== l.to;
  const heading = l => Math.atan2(l.to.cross - l.from.cross, l.to.along - l.from.along);
  // A stand or a hold: face the way the next leg goes.
  if (!moving(leg)) {
    const next = legs.slice(i + 1).find(moving) ?? legs.find(moving);
    return { cross: a.cross, along: a.along, y: a.y, yaw: heading(next), pitch: 0, roll: 0 };
  }
  const u = (t - leg.start) / leg.duration, f = (a.v * u + (b.v - a.v) * u * u / 2) / ((a.v + b.v) / 2 || 1), k = Math.min(1, Math.max(0, a.v + b.v ? f : u));
  // Corners turn half before and half after; a leg that ends at a hold turns all the way before it, to face the way it goes on.
  const prev = moving(legs[i - 1]) ? legs[i - 1] : null, own = heading(leg), after = [...legs.slice(i + 1), ...legs.slice(0, i)];
  const held = after[0] && !moving(after[0]), next = held ? after.find(moving) : after[0], share = held ? 1 : .5;
  const ease = Math.min(2.5, leg.duration / 2), into = t - leg.start, left = leg.start + leg.duration - t;
  let yaw = own, rate = 0;
  if (prev && into < ease) { const d = turnBy(heading(prev), own); yaw -= d * (1 - into / ease) / 2; rate += d / (2 * ease); }
  if (next && left < ease) { const d = turnBy(own, heading(next)); yaw += d * (1 - left / ease) * share; rate += d * share / ease; }
  const y = a.y + (b.y - a.y) * k, speed = a.v + (b.v - a.v) * u, airborne = y > 1 || b.y > 1;
  const climb = Math.atan2(b.y - a.y, Math.hypot(b.cross - a.cross, b.along - a.along));
  return {
    cross: a.cross + (b.cross - a.cross) * k, along: a.along + (b.along - a.along) * k, y, yaw,
    pitch: airborne ? climb + .06 : 0,
    // Coordinated: tan(bank) = speed × turn rate / g, kept under 35°.
    roll: airborne ? Math.max(-.6, Math.min(.6, Math.atan(speed * rate / 9.81))) : 0,
  };
}

/**
 * The circuit aircraft for a field's group: { meshes } to add to the group (one
 * instance of each part of its model, and with a `glow` material its lights) and
 * update(time) to move it, `half` being half the runway's length (the group's z is
 * half minus along).
 */
export function flyCircuit(route, half, create, glow = null) {
  const timing = routeLegs(route), pose = new THREE.Object3D();
  pose.rotation.order = 'YXZ';
  const parts = bakedAircraft(route.type, create), lights = glow && aircraftLights(parts[0].size, glow, 1);
  const meshes = parts.map(({ material, geometry }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, 1);
    // It moves kilometres from the field: never culled by a stale bounding sphere.
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'circuit traffic';
    return mesh;
  });
  function update(time) {
    const p = circuitPose(route, time, timing);
    // Yaw 0 runs along increasing `along`, which is -z here, as the model's nose; a right turn banks the right wing (+x) down.
    pose.position.set(p.cross, .2 + p.y, half - p.along); pose.rotation.set(p.pitch, -p.yaw, -p.roll); pose.updateMatrix();
    for (const mesh of meshes) { mesh.setMatrixAt(0, pose.matrix); mesh.instanceMatrix.needsUpdate = true; }
    // Its navigation lights, strobes and beacon (nav-lights.js), with it wherever it is.
    if (lights) { lights.place(0, pose.matrix); lights.commit(); }
  }
  update(0);
  // The model's instances, and its lights (a points draw update() moves separately).
  return { meshes: lights ? [...meshes, lights.points] : meshes, update };
}
