// Boats under way: sailing yachts and motor launches cruising the lakes and the
// Mer d'Aurin. Each follows its own closed loop (an ellipse) at its own speed,
// so where every boat is follows from the time alone and the same at every
// visit. Pure data: world.js draws them.
import { groundHeight, hash } from './terrain.js';
import { WORLD, WATER_LEVEL, regionAt } from './regions.js';

export const FLEET = Object.freeze({
  boats: 360,
  attempts: 30000,
  sea: .4,              // the share of loops found on the open sea that are kept: the lakes get the most
  sail: .62,             // the share that are yachts
  speed: { sail: [2.4, 2], motor: [6, 5] },   // m/s: least, plus up to
  radius: [140, 520],    // a loop's half-length: least, plus up to
  depth: 3,              // metres of water under the whole loop, at the least
  shore: 45,             // metres kept from the shore all round
});

// The ring's points in the order they are tried, in 24ths of a turn.
const RING = [0, 12, 6, 18, 2, 4, 8, 10, 14, 16, 20, 22, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];

/** Water at least `depth` metres deep at (x, z). */
const deep = (x, z, depth) => groundHeight(x, z) < WATER_LEVEL - depth;

/**
 * Finds the boats' loops: { x, z, rx, rz, turn, phase, speed, sail, size, look }
 * each, yielding every few dozen tries (each costs a ground height or more) so
 * a frame can stop part way, and adding each to `routes` as it is found.
 * `clear(x, z)` may veto a point (bridges, say). The same loops on every run.
 */
export function* planBoats(routes = [], clear = () => true) {
  for (let n = 0; n < FLEET.attempts && routes.length < FLEET.boats; n++) {
    if (n % 40 === 39) yield routes;
    const r = k => hash(n * 13 + k, 7919 + k * 31);
    const x = WORLD.minX + r(1) * WORLD.size, z = WORLD.minZ + r(2) * WORLD.size;
    if (!deep(x, z, FLEET.depth + 4) || (r(12) > FLEET.sea && regionAt(x, z)?.id === 'southern-coast')) continue;
    const rx = FLEET.radius[0] + r(3) * FLEET.radius[1], rz = rx * (.35 + r(4) * .5), turn = r(5) * Math.PI;
    const route = { x, z, rx, rz, turn, phase: r(6) * Math.PI * 2, sail: r(7) < FLEET.sail, size: 1 + r(8) * .55, look: r(9) };
    const [base, extra] = FLEET.speed[route.sail ? 'sail' : 'motor'];
    route.speed = (base + r(10) * extra) * (r(11) < .5 ? 1 : -1);
    // A ring FLEET.shore outside the loop must be water all round, so the loop
    // inside it is open water. The loop's ends first: most misses fail there;
    // then between those twelve, where a small island could slip through.
    let open = true;
    for (const k of RING) {
      const [px, pz] = loopPoint(route, k / 24 * Math.PI * 2, FLEET.shore);
      if (!deep(px, pz, FLEET.depth) || !clear(px, pz)) { open = false; break; }
    }
    // And the loop itself every 30 m, for a rock standing within the ring (the archipelagos have them).
    for (let k = 0, n = Math.ceil(Math.PI * (route.rx + route.rz) / 30); open && k < n; k++) {
      const [px, pz] = loopPoint(route, k / n * Math.PI * 2);
      if (!deep(px, pz, FLEET.depth)) open = false;
    }
    if (open) routes.push(route);
  }
  return routes;
}
/** All the boats' loops at once. */
export function boatRoutes(clear) {
  const planning = planBoats([], clear);
  let step;
  while (!(step = planning.next()).done);
  return step.value;
}

function loopPoint({ x, z, rx, rz, turn }, a, grow = 0) {
  const ex = Math.cos(a) * (rx + grow), ez = Math.sin(a) * (rz + grow), c = Math.cos(turn), s = Math.sin(turn);
  return [x + ex * c - ez * s, z + ex * s + ez * c];
}

/** A loop's length in metres (Ramanujan's ellipse perimeter), so a boat keeps its speed on average. */
export function loopLength({ rx, rz }) {
  const h = ((rx - rz) / (rx + rz)) ** 2;
  return Math.PI * (rx + rz) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)));
}

/** Where a boat is at `time` seconds: { x, z, heading } (heading: radians, its bow's direction from +x towards +z). */
export function boatPose(route, time) {
  const a = route.phase + route.speed * time / loopLength(route) * Math.PI * 2;
  const [x, z] = loopPoint(route, a), [ax, az] = loopPoint(route, a + Math.sign(route.speed) * .01);
  return { x, z, heading: Math.atan2(az - z, ax - x) };
}
