// Traffic: cars and lorries driving the roads. Each vehicle runs up and down
// one unbroken stretch of road (a run) at its own speed, keeping to the right,
// so where every vehicle is follows from the time alone. Pure data: world.js
// builds the runs from its roads and draws the vehicles.
import { hash } from './terrain.js';

export const TRAFFIC = Object.freeze({
  spacing: 120,           // metres of road per vehicle, on average: busy alpine roads
  lorries: .13,           // the share that are lorries
  buses: .04,             // postbuses
  vans: .14,              // delivery vans
  speed: { car: [16, 9], van: [14, 7], bus: [11, 5], lorry: [12, 5] },   // m/s: least, plus up to
  keepRight: 1.9,         // metres from the centreline
  min: 600,               // runs shorter than this carry no traffic
});

/**
 * A run of road from its centreline points ([x, z, y] each, y the road surface):
 * the points and the distance along the run to each.
 */
export function makeRun(points) {
  const along = [0];
  for (let k = 1; k < points.length; k++) along.push(along[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]));
  return { points, along, length: along.at(-1) };
}

/** The vehicles on run number r: { run, start, speed, kind, lorry, look } each, the same every time (kind: car, van, bus or lorry). */
export function runVehicles(run, r) {
  const list = [];
  if (run.length < TRAFFIC.min) return list;
  const count = Math.max(1, Math.round(run.length / TRAFFIC.spacing));
  for (let k = 0; k < count; k++) {
    const v = n => hash(r * 977 + k * 31 + n, k * 13 + n * 7 + 5), pick = v(1), T = TRAFFIC;
    const kind = pick < T.lorries ? 'lorry' : pick < T.lorries + T.buses ? 'bus' : pick < T.lorries + T.buses + T.vans ? 'van' : 'car', [base, extra] = T.speed[kind];
    list.push({ run, start: v(2) * run.length * 2, speed: base + v(3) * extra, kind, lorry: kind === 'lorry', look: v(4) });
  }
  return list;
}
/** The vehicles for all these runs. */
export const vehicles = runs => runs.flatMap(runVehicles);

/**
 * Where a vehicle is at `time` seconds: { x, y, z, heading } (heading: radians,
 * its nose's direction from +x towards +z). It drives to the end of its run,
 * turns and drives back, on the right-hand side each way.
 */
export function vehiclePose({ run, start, speed }, time) {
  const lap = run.length * 2, d = ((start + speed * time) % lap + lap) % lap, back = d > run.length, s = back ? lap - d : d;
  // The segment holding s, by binary search over the distances along the run.
  const { along, points } = run;
  let lo = 0, hi = along.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (along[mid] <= s) lo = mid; else hi = mid; }
  const a = points[lo], b = points[hi], t = (s - along[lo]) / Math.max(along[hi] - along[lo], 1e-6);
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1, sign = back ? -1 : 1;
  // Right of the direction of travel: (dx, dz) turned a quarter clockwise seen from above is (-dz, dx).
  const rx = -dz / length * sign * TRAFFIC.keepRight, rz = dx / length * sign * TRAFFIC.keepRight;
  return { x: a[0] + dx * t + rx, y: a[2] + (b[2] - a[2]) * t, z: a[1] + dz * t + rz, heading: Math.atan2(dz * sign, dx * sign) };
}
