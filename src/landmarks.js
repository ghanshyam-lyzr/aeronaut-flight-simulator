// Built landmarks: lighthouses on the shores, Aurin's harbour, a castle on Isle
// Brisa, the Vauclair cable car, the Mont Argent gondola, the Ligne de la Calme
// railway and a church in every village. Pure data and arithmetic (no three.js), like regions.js, so
// the scenery (landmark-scenery.js), the map and tests read the same places.
// Kept out of regions.js and airports.js on purpose: the WebAssembly terrain is
// generated from those, and nothing here changes the ground.
//
// Metres; +x is east, +z is south. Structures are scenery, like houses and
// hangars: they stand on the ground and are not obstacles in the flight model,
// so each is kept low (a spire under 48 m, the rest under 45 m) and clear of every runway and its approaches.
import { VORS, NDBS } from './navaids.js';
import { groundHeight, riverCrossing } from './terrain.js';
import { VILLAGES, CORE, WATER_LEVEL, AIRPORT_SITES } from './regions.js';
import { AIRPORTS, inProtectedArea } from './airports.js';
import { inCity } from './city.js';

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
  { name: 'Téléphérique de Vauclair', type: 'cablecar', region: 'northern-glaciers', x: 14100, z: -46250, heading: Math.PI, height: 40, radius: 30,
    to: Object.freeze([14100, -43800]),
    summary: 'An aerial tramway from Vauclair village up the trough wall to a summit station at 2,330 m, its two cabins passing halfway.' },
  { name: 'Télécabine du Mont Argent', type: 'gondola', region: 'central-valley', x: -2100, z: -4300, heading: 0, height: 30, radius: 26,
    to: Object.freeze([-4800, -4000]),
    cable: Object.freeze({ station: 9, sag: .02, clearance: 12, pylon: 20, maxSpan: 320, hang: 3.5, gauge: 3, cabins: 36, speed: 5 }),
    summary: "A gondola lift from the Lake Azure shore up Mont Argent's shoulder to 1,405 m, its cabins circling without a pause." },
  { name: 'Abbaye de Verdance', type: 'abbey', region: 'western-valley', x: -21050, z: 1550, heading: Math.PI / 2, height: 43, radius: 95,
    summary: 'A walled abbey on the floor of Val Verdance: its church with a west tower and an apse to the east, a cloister and its ranges, and orchards inside the precinct wall.' },
  { name: 'Tour de Brume', type: 'tower', region: 'western-valley', x: -13250, z: 3250, heading: 1.2, height: 20, radius: 30,
    summary: 'The broken keep of a watchtower on the ridge above the Col de Brume, 300 m over the saddle it once guarded.' },
  { name: 'Observatoire de Rochenoire', type: 'observatory', region: 'northern-range', x: 1200, z: -15900, heading: Math.PI, height: 26, radius: 40,
    summary: 'A mountain observatory with two silver domes on a shoulder of the Northern Range at 2,114 m, straight ahead off Alpine Field\'s runway 36.' },
  { name: 'Phare des Écueils', type: 'lighthouse', region: 'southern-coast', x: 14500, z: 58480, heading: Math.PI, height: 30, radius: 22,
    summary: "On the southern cliff of Les Écueils, out in the Mer d'Aurin." },
  { name: 'Phare de Lisse', type: 'lighthouse', region: 'southern-coast', x: -19800, z: 48100, heading: 2.4, height: 32, radius: 22,
    summary: 'On the shore below Lisse, at the way into the Fjord de Lisse.' },
  { name: 'Phare de Kervenn', type: 'lighthouse', region: 'western-isles', x: -31750, z: 53100, heading: 3 * Math.PI / 2, height: 34, radius: 22,
    summary: "On the low headland where the Mer d'Aurin opens into the Baie de Kervenn and its islands." },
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
    // A village the city has grown over has its cathedral instead.
    if (inCity(cx, cz)) return;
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


// A cable car's cable hangs CABLE.station metres above the ground at each station
// and sags CABLE.sag of each span's length between supports. Wherever it would come
// within CABLE.clearance of the slope, a pylon CABLE.pylon metres tall carries it.
export const CABLE = Object.freeze({ station: 20, sag: .03, clearance: 25, pylon: 40, period: 300, hang: 7, gauge: 4, maxSpan: Infinity });

/** A cable line's numbers: CABLE, with any the structure sets for itself (a gondola's lower stations and shorter spans). */
export const cableSpec = s => Object.freeze({ ...CABLE, ...s.cable });

/**
 * The route of a cable car (a STRUCTURES entry with `to`): `supports`, stations
 * and pylons as { x, z, ground, y } with y the cable height there, and `at(u)`,
 * the cable's point at fraction u of the way up in plan.
 */
export function cableRoute(s) {
  const [bx, bz] = s.to, plan = Math.hypot(bx - s.x, bz - s.z);
  const point = u => ({ u, x: s.x + (bx - s.x) * u, z: s.z + (bz - s.z) * u });
  const support = (u, height) => { const p = point(u), ground = groundHeight(p.x, p.z); return { ...p, ground, y: ground + height }; };
  const c = cableSpec(s), supports = [support(0, c.station), support(1, c.station)];
  // Spans no longer than c.maxSpan, evenly spaced; then more pylons wherever the cable comes too near the slope.
  const spans = Math.ceil(plan / c.maxSpan);
  for (let i = 1; i < spans; i++) supports.splice(i, 0, support(i / spans, c.pylon));
  const spanAt = (a, b, u) => { const t = (u - a.u) / (b.u - a.u); return a.y + (b.y - a.y) * t - c.sag * (b.u - a.u) * plan * 4 * t * (1 - t); };
  for (let guard = 0; guard < 12; guard++) {
    let worst = null;
    for (let k = 0; k < supports.length - 1; k++) {
      const a = supports[k], b = supports[k + 1];
      for (let i = 1; i < 60; i++) {
        const u = a.u + (b.u - a.u) * i / 60, p = point(u), clear = spanAt(a, b, u) - groundHeight(p.x, p.z);
        if (clear < c.clearance && (!worst || clear < worst.clear)) worst = { u, clear };
      }
    }
    if (!worst) break;
    supports.push(support(worst.u, c.pylon)); supports.sort((a, b) => a.u - b.u);
  }
  function at(u) {
    const k = Math.max(0, supports.findIndex((p, i) => i > 0 && u <= p.u) - 1), a = supports[k], b = supports[k + 1], p = point(u);
    return { x: p.x, y: spanAt(a, b, Math.min(b.u, Math.max(a.u, u))), z: p.z };
  }
  return Object.freeze({ supports: Object.freeze(supports), plan, at, spec: c });
}

export const CABLEWAYS = Object.freeze(STRUCTURES.filter(s => s.to).map(s => Object.freeze({ structure: s, ...cableRoute(s) })));

/**
 * Where each of a cable car's two cabins is at `time`, as fractions of the way up:
 * they shuttle in opposite directions, CABLE.period seconds for a round trip,
 * easing in and out of the stations and passing halfway.
 */
export function cabinPositions(time) {
  const t = ((time / CABLE.period) % 1 + 1) % 1, leg = t < .5 ? t * 2 : 2 - t * 2, u = leg * leg * (3 - 2 * leg);
  return [u, 1 - u];
}

/**
 * Where a gondola's cabins are at `time`: they circle the loop at spec.speed m/s,
 * evenly spaced, up one cable and down the other. Each is { u, side }: the
 * fraction of the way up and the cable it rides (-1 going up, 1 coming down).
 */
export function gondolaPositions(way, time) {
  const { cabins, speed } = way.spec, lap = (time * speed / (2 * way.plan)) % 1;
  return Array.from({ length: cabins }, (_, i) => {
    const f = ((lap + i / cabins) % 1 + 1) % 1 * 2;
    return f < 1 ? { u: f, side: -1 } : { u: 2 - f, side: 1 };
  });
}

// The forest asks onLandmark for every tree it plants (some 80,000 at startup,
// more as outer cells are planted in flight), so each church and structure is
// listed under every 512 m cell its square of ground touches, and a tree checks
// only those in its own cell.
const LANDMARK_CELL = 512, landmarkCells = new Map();
const landmarkKey = (i, j) => (i + 1000) * 4096 + j + 1000;
// Railways: a line of [x, z] points from its first station to its last. The track
// is laid every RAIL.step metres at the ground plus RAIL.bed, never below
// RAIL.flood above the water, and raised wherever the land falls away faster than
// RAIL.grade, so dips become embankments; the terrain can't be cut, so the track
// climbs with the land. Where the bed stands RAIL.bridge or more above the ground
// (over the Calme's gorge), or where it crosses the Vérane, a viaduct carries it.
export const RAIL = Object.freeze({ step: 10, bed: .8, flood: 5, grade: .03, bridge: 15, gauge: 1.435, speed: 32, dwell: 40, halt: 25, ease: 12, train: 110, clear: 11 });
export const RAILWAYS = Object.freeze([
  Object.freeze({ name: 'Ligne de la Calme', region: 'eastern-lowlands', stations: Object.freeze(['Calmeterre', 'Saint-Aubry']), livery: Object.freeze([0xc23e2f, 0x4a9a72]),
    halts: Object.freeze([Object.freeze({ name: 'Calmeterre-Aéroport', at: Object.freeze([56400, 4500]) })]),
    points: Object.freeze([[52300, -5500], [54200, -2500], [56300, 1500], [56400, 4500], [56300, 8000], [53000, 12500], [52300, 15000], [49500, 19500], [48300, 20500]]) }),
  // From Aurin Côte's terminal, north of its approach, along the coastal plain behind
  // Aurin and over the mouth of the Gorges d'Aurin to the west coast.
  Object.freeze({ name: 'Ligne de la Côte', region: 'southern-coast', stations: Object.freeze(['Aurin Côte', 'Aurin-Ouest']), livery: Object.freeze([0x2a5d9c, 0xe8e2d0]),
    halts: Object.freeze([Object.freeze({ name: 'Aurin', at: Object.freeze([4900, 43500]) })]),
    points: Object.freeze([[10800, 42950], [8000, 43100], [5600, 43450], [4900, 43500], [3200, 43100], [2000, 42200], [-800, 42000], [-2500, 42900], [-5000, 43700], [-8500, 44200], [-11600, 44700]]) }),
  // A mountain line down Val Verdance and the Lower Verdance to Lac Serein: the
  // valley falls over 5% for kilometres, so it climbs at up to 6%, as the steepest
  // Alpine adhesion railways do.
  Object.freeze({ name: 'Ligne de Verdance', region: Object.freeze(['western-valley', 'southern-basin']), stations: Object.freeze(['Verdance', 'Port Serein']),
    livery: Object.freeze([0xd9a32b, 0x9c2b2b]), grade: .06,
    halts: Object.freeze([Object.freeze({ name: 'Basse-Verdance', at: Object.freeze([-20655, 14300]) })]),
    points: Object.freeze([[-21959, 3300], [-22031, 4300], [-22247, 5300], [-22534, 6300], [-22811, 7300], [-23008, 8300], [-22955, 9300], [-22648, 10300], [-22169, 11300],
      [-21620, 12300], [-21095, 13300], [-20655, 14300], [-20320, 15300], [-20067, 16300], [-19845, 17300], [-19596, 18300], [-19284, 19300], [-18913, 20300],
      [-17000, 22500], [-13500, 24200], [-10600, 21300]]) }),
]);

/**
 * A railway's track: `samples` every RAIL.step metres ({ x, z, d, ground, y }, y
 * the rail level), its `length`, and `at(d)`, the point and heading d metres
 * from the first station.
 */
export function railRoute(line) {
  const samples = [];
  let d = 0;
  for (let k = 0; k < line.points.length - 1; k++) {
    const [ax, az] = line.points[k], [bx, bz] = line.points[k + 1], span = Math.hypot(bx - ax, bz - az), n = Math.ceil(span / RAIL.step);
    for (let i = k ? 1 : 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, ground = groundHeight(x, z);
      // Over the Vérane the line keeps clear of the water on a bridge (riverCrossing).
      const river = riverCrossing(x, z);
      samples.push({ x, z, d: d + span * i / n, ground, y: Math.max(ground, WATER_LEVEL + RAIL.flood, river) + RAIL.bed, ...(river > -Infinity ? { river: true } : {}) });
    }
    d += span;
  }
  // A line may set its own steeper grade (a mountain line).
  const grade = line.grade ?? RAIL.grade;
  // Raise each sample so neither neighbour climbs or falls faster than the grade
  // allows: dips become embankments, a gorge a viaduct; the ground is never cut.
  for (let i = 1; i < samples.length; i++) samples[i].y = Math.max(samples[i].y, samples[i - 1].y - grade * (samples[i].d - samples[i - 1].d));
  for (let i = samples.length - 2; i >= 0; i--) samples[i].y = Math.max(samples[i].y, samples[i + 1].y - grade * (samples[i + 1].d - samples[i].d));
  // The first sample at or past t, by halving (the samples run in order of d): the trains ask every frame.
  const firstFrom = t => { let lo = 0, hi = samples.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid].d >= t) hi = mid; else lo = mid + 1; } return lo < samples.length ? lo : -1; };
  function at(distance) {
    const t = Math.min(d, Math.max(0, distance)), i = Math.min(samples.length - 2, Math.max(0, firstFrom(t) - 1)), a = samples[i], b = samples[i + 1];
    const f = (t - a.d) / (b.d - a.d || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) };
  }
  // Stops along the line, in order, as where the front of the train stands: a
  // train's length (RAIL.train) out from the first station, half a train past each
  // halt's point (so the train stands centred on it), and at the last station.
  const nearest = ([x, z]) => samples.reduce((best, p) => Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best).d;
  const stops = Object.freeze([RAIL.train, ...(line.halts ?? []).map(h => nearest(h.at) + RAIL.train / 2).sort((a, b) => a - b), d]);
  return Object.freeze({ samples: Object.freeze(samples), length: d, stops, at });
}

export const RAIL_ROUTES = Object.freeze(RAILWAYS.map(line => { const route = { line, ...railRoute(line) }; return Object.freeze({ ...route, timetable: timetable(route) }); }));

/**
 * A train's timetable: out from the first station to the last and back, waiting
 * RAIL.dwell at each end and RAIL.halt at each halt, easing out of and into every
 * stop; each run takes its length at RAIL.speed plus RAIL.ease seconds. A list of
 * { from, to, start, end } legs (from === to while standing) and the `period`.
 */
export function timetable(route) {
  const legs = [], { stops } = route, order = [...stops, ...stops.slice(0, -1).reverse()];
  let t = 0;
  order.forEach((d, i) => {
    // Home again: the next period opens with the stand at the first station.
    if (i === order.length - 1) return;
    const terminus = i === 0 || i === stops.length - 1, wait = terminus ? RAIL.dwell : RAIL.halt;
    legs.push({ from: d, to: d, start: t, end: t += wait });
    const next = order[i + 1];
    legs.push({ from: d, to: next, start: t, end: t += Math.abs(next - d) / RAIL.speed + RAIL.ease });
  });
  return { legs, period: t };
}

/** Where a train is at `time`: its distance from the first station along the track. */
export function trainDistance(route, time) {
  const { legs, period } = route.timetable ?? timetable(route), t = ((time % period) + period) % period;
  const leg = legs.find(l => t < l.end) ?? legs.at(-1), f = (t - leg.start) / (leg.end - leg.start), eased = f * f * (3 - 2 * f);
  return leg.from + (leg.to - leg.from) * eased;
}

// Each line's stations and pylons, and the cleared corridor under its cables (discs every 12 m).
const CORRIDOR = 14;
const cablewayGround = CABLEWAYS.flatMap(c => [
  ...c.supports.slice(1).map((p, i, rest) => [p.x, p.z, i === rest.length - 1 ? 30 : 12]),
  ...Array.from({ length: Math.ceil(c.plan / 12) + 1 }, (_, i) => { const p = c.at(Math.min(1, i * 12 / c.plan)); return [p.x, p.z, CORRIDOR]; }),
]);
/** Every disc of ground trees keep off, as [x, z, radius]: churches, structures, cable stations, pylons and corridors, and the railway's track. */
const railGround = RAIL_ROUTES.flatMap(r => r.samples.map(p => [p.x, p.z, RAIL.clear]));
// The radio stations (src/navaids.js) keep their ground clear too: a VOR's antenna ring and an NDB's masts.
const navaidGround = [...VORS.map(v => [v.x, v.z, 40]), ...NDBS.map(n => [n.x, n.z, 48])];
export const LANDMARK_DISCS = Object.freeze([...CHURCHES.map(c => [c.x, c.z, 26]), ...STRUCTURES.map(s => [s.x, s.z, s.radius]), ...cablewayGround, ...railGround, ...navaidGround]);
for (const [lx, lz, r] of LANDMARK_DISCS) {
  for (let i = Math.floor((lx - r) / LANDMARK_CELL); i <= Math.floor((lx + r) / LANDMARK_CELL); i++)
    for (let j = Math.floor((lz - r) / LANDMARK_CELL); j <= Math.floor((lz + r) / LANDMARK_CELL); j++) {
      const key = landmarkKey(i, j);
      if (!landmarkCells.has(key)) landmarkCells.set(key, []);
      landmarkCells.get(key).push([lx, lz, r]);
    }
}

// nearChurch is asked of every house, farmstead and grove tree, so churches are
// listed by cell too: each under every cell its CHURCH.clear square touches.
const churchCells = new Map();
for (const { x: cx, z: cz } of CHURCHES) {
  const r = CHURCH.clear;
  for (let i = Math.floor((cx - r) / LANDMARK_CELL); i <= Math.floor((cx + r) / LANDMARK_CELL); i++)
    for (let j = Math.floor((cz - r) / LANDMARK_CELL); j <= Math.floor((cz + r) / LANDMARK_CELL); j++) {
      const key = landmarkKey(i, j);
      if (!churchCells.has(key)) churchCells.set(key, []);
      churchCells.get(key).push([cx, cz]);
    }
}
/** True when (x, z) lies within CHURCH.clear of a church, where no house is built. */
export function nearChurch(x, z) {
  const near = churchCells.get(landmarkKey(Math.floor(x / LANDMARK_CELL), Math.floor(z / LANDMARK_CELL)));
  if (near) for (const [cx, cz] of near) if (Math.hypot(x - cx, z - cz) < CHURCH.clear) return true;
  return false;
}

/** True when a tree at (x, z) would stand in a church (26 m) or one of STRUCTURES (its radius). */
export function onLandmark(x, z) {
  const near = landmarkCells.get(landmarkKey(Math.floor(x / LANDMARK_CELL), Math.floor(z / LANDMARK_CELL)));
  if (near) for (const [lx, lz, r] of near) if (Math.abs(x - lx) < r && Math.abs(z - lz) < r && Math.hypot(x - lx, z - lz) < r) return true;
  return false;
}

// Freight: each railway is double track, and on the second track (RAIL.second metres to the
// left of the first, away from the platforms) a freight train runs end to end without
// stopping: a locomotive and its wagons, waiting a while at each end before running back.
export const FREIGHT = Object.freeze({ offset: 4.5, speed: 21, wait: 90, ease: 30, loco: 20, wagon: 16, wagons: 16, phase: [.31, .67, .12] });

/**
 * Where line t's freight train's head is at `time`: { head, sign }, the distance along the
 * route of the locomotive's front and the direction it runs (1 away from the first station).
 */
export function freightPosition(route, t, time) {
  const F = FREIGHT, length = F.loco + F.wagon * F.wagons, run = route.length - length, leg = run / F.speed + F.ease, period = 2 * (leg + F.wait);
  const u = ((time / period + F.phase[t % F.phase.length]) % 1 + 1) % 1 * period;
  const ease = f => f * f * (3 - 2 * f);
  if (u < leg) return { head: length + run * ease(u / leg), sign: 1 };
  if (u < leg + F.wait) return { head: route.length, sign: 1 };
  if (u < 2 * leg + F.wait) return { head: run - run * ease((u - leg - F.wait) / leg), sign: -1 };
  return { head: 0, sign: -1 };
}
