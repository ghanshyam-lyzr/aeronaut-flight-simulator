// Built landmarks: lighthouses on the shores, Aurin's harbour, a castle on Isle
// Brisa and a church in every village. Pure data and arithmetic (no three.js), like regions.js, so
// the scenery (landmark-scenery.js), the map and tests read the same places.
// Kept out of regions.js and airports.js on purpose: the WebAssembly terrain is
// generated from those, and nothing here changes the ground.
//
// Metres; +x is east, +z is south. Structures are scenery, like houses and
// hangars: they stand on the ground and are not obstacles in the flight model,
// so each is kept low (a spire under 48 m, the rest under 45 m) and clear of every runway and its approaches.
import { groundHeight } from './terrain.js';
import { VILLAGES, CORE, WATER_LEVEL, AIRPORT_SITES } from './regions.js';
import { AIRPORTS, inProtectedArea } from './airports.js';

// Named structures. `height` is the tallest point above its own ground, `radius`
// the ground it covers (trees keep off it), `heading`
// the way its front faces (radians clockwise from north): a lighthouse's keeper's
// cottage stands behind it, away from the water, and a harbour's breakwaters
// reach out ahead of its quay.
export const STRUCTURES = Object.freeze([
  { name: 'Phare de Brisa', type: 'lighthouse', region: 'southern-basin', x: -2600, z: 25300, heading: 0, height: 30, radius: 22,
    summary: "On Isle Brisa's north point, facing the Narrows and Serein Lakeside." },
  { name: 'Château de Brisa', type: 'castle', region: 'southern-basin', x: -2700, z: 26000, heading: 0, height: 41, radius: 55,
    summary: 'A walled castle on the summit of Isle Brisa, 200 m above Lac Serein.' },
  { name: "Phare d'Aurin", type: 'lighthouse', region: 'southern-coast', x: 4000, z: 46020, heading: Math.PI, height: 36, radius: 22,
    summary: "On the shore below Aurin, marking the mouth of the Gorges d'Aurin." },
  { name: "Vieux-Port d'Aurin", type: 'harbour', region: 'southern-coast', x: 4800, z: 46220, heading: Math.PI, height: 27, radius: 450,
    summary: "Aurin's harbour: two breakwaters round a basin of pontoons and moored boats, a quay with warehouses and a crane." },
  { name: 'Phare des Écueils', type: 'lighthouse', region: 'southern-coast', x: 14500, z: 58480, heading: Math.PI, height: 30, radius: 22,
    summary: "On the southern cliff of Les Écueils, out in the Mer d'Aurin." },
  { name: 'Phare de Lisse', type: 'lighthouse', region: 'southern-coast', x: -19800, z: 48100, heading: 2.4, height: 32, radius: 22,
    summary: 'On the shore below Lisse, at the way into the Fjord de Lisse.' },
].map(s => Object.freeze(s)));

// A lighthouse lamp shows a group of flashes every `period` seconds.
export const LIGHT = Object.freeze({ period: 6, flashes: 2, flash: .35, gap: .45 });

/** Lamp brightness (0 to 1) at `time` seconds, offset by `phase` so neighbours differ. */
export function lampLevel(time, phase = 0) {
  const t = ((time + phase) % LIGHT.period + LIGHT.period) % LIGHT.period, step = LIGHT.flash + LIGHT.gap;
  if (t >= LIGHT.flashes * step) return 0;
  const k = t % step;
  return k < LIGHT.flash ? Math.sin(k / LIGHT.flash * Math.PI) : 0;
}

// Ground a church needs: dry, above the village's lowest houses, and flat within
// CHURCH.flat metres across its footprint. Houses within CHURCH.clear of one are
// left out (world.js), so none stands inside it.
export const CHURCH = Object.freeze({ reach: 20, flat: 7, clear: 40, height: 48 });

const clearOfFields = (x, z) => !AIRPORTS.some(a => inProtectedArea(a, x, z)) && !AIRPORT_SITES.some(a => inProtectedArea(a, x, z));

/** True when a church can stand at (x, z) in a village with houses up to `ceiling` metres. */
export function churchGround(x, z, ceiling = 1400) {
  const y = groundHeight(x, z);
  if (y < 28 || y > ceiling) return false;
  const r = CHURCH.reach;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const h = groundHeight(x + dx, z + dz);
    if (h < WATER_LEVEL + 2 || Math.abs(h - y) > CHURCH.flat) return false;
  }
  return clearOfFields(x, z);
}

/**
 * One church for each village: the spot nearest its centre, on a spiral out to
 * 40% of its spread, where churchGround holds. A village with no such ground
 * has none. Each faces a heading of its own, from its index.
 */
export function churchSites() {
  const sites = [];
  VILLAGES.forEach(([cx, cz, spread], v) => {
    const ceiling = v < 4 ? 700 : 1400, limit = spread * .4;
    for (let r = 0, a = 0; r <= limit; r += 6, a += 2.39996) {
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!churchGround(x, z, ceiling)) continue;
      const outer = Math.max(Math.abs(cx), Math.abs(cz)) > CORE.maxX;
      sites.push(Object.freeze({ village: v, x, z, y: groundHeight(x, z), heading: (v * 1.7) % (2 * Math.PI), outer }));
      break;
    }
  });
  return Object.freeze(sites);
}

export const CHURCHES = churchSites();

/** True when (x, z) lies within CHURCH.clear of a church, where no house is built. */
export const nearChurch = (x, z) => CHURCHES.some(c => Math.hypot(x - c.x, z - c.z) < CHURCH.clear);

// The forest asks onLandmark for every tree it plants (some 80,000 at startup,
// more as outer cells are planted in flight), so each church and structure is
// listed under every 512 m cell its square of ground touches, and a tree checks
// only those in its own cell.
const LANDMARK_CELL = 512, landmarkCells = new Map();
const landmarkKey = (i, j) => (i + 1000) * 4096 + j + 1000;
for (const [lx, lz, r] of [...CHURCHES.map(c => [c.x, c.z, 26]), ...STRUCTURES.map(s => [s.x, s.z, s.radius])]) {
  for (let i = Math.floor((lx - r) / LANDMARK_CELL); i <= Math.floor((lx + r) / LANDMARK_CELL); i++)
    for (let j = Math.floor((lz - r) / LANDMARK_CELL); j <= Math.floor((lz + r) / LANDMARK_CELL); j++) {
      const key = landmarkKey(i, j);
      if (!landmarkCells.has(key)) landmarkCells.set(key, []);
      landmarkCells.get(key).push([lx, lz, r]);
    }
}

/** True when a tree at (x, z) would stand in a church (26 m) or one of STRUCTURES (its radius). */
export function onLandmark(x, z) {
  const near = landmarkCells.get(landmarkKey(Math.floor(x / LANDMARK_CELL), Math.floor(z / LANDMARK_CELL)));
  if (near) for (const [lx, lz, r] of near) if (Math.abs(x - lx) < r && Math.abs(z - lz) < r && Math.hypot(x - lx, z - lz) < r) return true;
  return false;
}
