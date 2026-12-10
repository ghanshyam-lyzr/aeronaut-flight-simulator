// Shore hamlets, as pure data: for the lakeside villages whose shore lies too
// far from their centre for a quay (none at present: Port Serein's and Bellarive's gave way to their lakefronts, port-serein.js and bellarive.js), a
// handful of houses on the shore nearest the village, a jetty straight out over
// the water and a couple of boats at its end. world.js builds the houses with
// the kit; village-scenery.js draws the jetty and boats; the planters keep off.
import { groundHeight, hash } from './terrain.js';
import { VILLAGES, WATER_LEVEL } from './regions.js';

export const SHORE = Object.freeze({ villages: Object.freeze([]), houses: 7, spacing: 22, jetty: Object.freeze([30, 90]), reach: 2200 });

/** The nearest shore to (cx, cz) within `reach`, with open water beyond: { x, z, dir: [toward the water] } or null. */
export function nearestShore(cx, cz, reach = SHORE.reach) {
  let best = null;
  for (let a = 0; a < 72; a++) {
    const dx = Math.cos(a / 72 * Math.PI * 2), dz = Math.sin(a / 72 * Math.PI * 2);
    for (let s = 0; s <= reach; s += 5) {
      if (groundHeight(cx + dx * s, cz + dz * s) > WATER_LEVEL + 1.5) continue;
      if (groundHeight(cx + dx * (s + 80), cz + dz * (s + 80)) <= WATER_LEVEL && (!best || s < best.s)) best = { s, x: cx + dx * s, z: cz + dz * s, dir: [dx, dz] };
      break;
    }
  }
  return best;
}

let list = null;
/**
 * The shore hamlets: { village, x, z, dir: [toward the water], along, houses
 * (kit records), jetty: { x, z, dir, length, deck }, boats: [{ x, z, rot, look }] },
 * the same on every call.
 */
export function shoreHamlets() {
  if (list) return list;
  list = [];
  for (const v of SHORE.villages) {
    const [cx, cz] = VILLAGES[v], shore = nearestShore(cx, cz);
    if (!shore) continue;
    const [dx, dz] = shore.dir, lx = -dx, lz = -dz, ax = -lz, az = lx, k = q => hash(v * 71 + q, 557 + q * 3), houses = [];
    // Houses in a loose row along the shore, each a little way inland, on gentle dry ground.
    for (let i = 0; i < SHORE.houses; i++) {
      const t = (i - (SHORE.houses - 1) / 2) * SHORE.spacing + (k(i) - .5) * 6, inland = 30 + k(20 + i) * 30;
      const x = shore.x + ax * t + lx * inland, z = shore.z + az * t + lz * inland, g = groundHeight(x, z), w = 9 + k(40 + i) * 3, d = 10 + k(60 + i) * 3;
      if (g < WATER_LEVEL + 2) continue;
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => groundHeight(x + ax * a * d / 2 + lx * b * w / 2, z + az * a * d / 2 + lz * b * w / 2));
      if (Math.max(...corners) - Math.min(...corners) > 3 || Math.min(...corners) < WATER_LEVEL + 1.5) continue;
      houses.push({ x, z, base: Math.min(...corners) - 1.2, top: g + 6.6, w, d, rot: Math.atan2(ax, az), kind: 'house', look: k(80 + i) });
    }
    // The jetty from the shore straight out to water deep enough to float, two boats moored at its end.
    let length = SHORE.jetty[0];
    while (length < SHORE.jetty[1] && groundHeight(shore.x + dx * (length + 2), shore.z + dz * (length + 2)) > WATER_LEVEL - 1.6) length += 2;
    const jetty = { x: shore.x + lx * 2, z: shore.z + lz * 2, dir: [dx, dz], length: length + 2, deck: WATER_LEVEL + 1.1 };
    const boats = [-1, 1].map((side, n) => ({ x: jetty.x + dx * (length - 4) + ax * side * 4, z: jetty.z + dz * (length - 4) + az * side * 4, rot: Math.atan2(dx, dz) + (k(100 + n) - .5) * .3, look: k(110 + n) }))
      .filter(b => groundHeight(b.x, b.z) < WATER_LEVEL - 1);
    list.push({ village: v, x: shore.x, z: shore.z, dir: [lx, lz], along: [ax, az], houses, jetty, boats });
  }
  return list;
}

/** True within a few metres of a shore hamlet's houses, where no tree stands. */
export function onShoreHamlet(x, z) {
  return shoreHamlets().some(h => h.houses.some(o => Math.hypot(o.x - x, o.z - z) < 14));
}
