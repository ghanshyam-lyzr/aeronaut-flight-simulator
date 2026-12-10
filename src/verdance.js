// Verdance as a valley town, as pure data (no three.js): a station square east
// of the Ligne de Verdance's upper terminus with the Hôtel de la Gare, the
// Avenue de la Gare from the square over the railway and the Verdance (on a
// bridge) to the old village square, the Boulevard du Val along the valley
// floor across it, both lined with chalet blocks of the alpine timber kit with
// shopfronts, cross lanes of chalets, spruces, lamps, benches and parked cars.
// world.js builds the blocks, chalets and hotels with the kit; verdance-scenery.js
// draws the rest. The old village (VILLAGES[4]) keeps its square and church.
import { groundHeight, hash } from './terrain.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

const flats = (floors, shops, grand = 0) => Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors, grand, shops });
export const VERDANCE = Object.freeze({
  name: 'Verdance', x: -22400, z: 2600,
  // The square east of the terminus (landmarks.js: the track at x -21967 heading south, its platform on the river side), tilted to the ground's fall.
  station: Object.freeze({ x: -21900, z: 3410, w: 56, d: 44, hotel: Object.freeze({ w: 14, d: 30, floors: 5 }) }),
  // The Avenue de la Gare, from the square west over the railway and the river to the village square; two hotels each side at its head, shops on the village half.
  gare: Object.freeze({ from: Object.freeze([-21930, 3400]), to: Object.freeze([-22350, 2562]), width: 12, pavement: 3, block: 96, gap: 8, cross: 50, lamp: 30, trees: 16, tree: 0, car: 7.5, flats: flats(3, (x, z) => z < 2950, 2) }),
  // The Boulevard du Val, along the valley floor west of the river across the avenue; shops about the crossing.
  val: Object.freeze({ from: Object.freeze([-22250, 1900]), to: Object.freeze([-22250, 4600]), width: 12, pavement: 3, block: 96, gap: 8, cross: 50, lamp: 30, trees: 16, tree: 0, car: 7.5, flats: flats(3, (x, z) => Math.abs(z - 3040) < 350) }),
  bridge: Object.freeze({ clearance: 1.6, parapet: 1.1 }),
});

export const onStationSquare = (x, z, margin = 0) => Math.abs(x - VERDANCE.station.x) < VERDANCE.station.w / 2 + margin && Math.abs(z - VERDANCE.station.z) < VERDANCE.station.d / 2 + margin;
export const offGare = (x, z) => segmentDistance(x, z, VERDANCE.gare.from, VERDANCE.gare.to);
export const offVal = (x, z) => segmentDistance(x, z, VERDANCE.val.from, VERDANCE.val.to);

/** True on the town's avenues and station square: no wood, hedge, farm, hamlet or village house stands here. */
export function inVerdance(x, z) {
  const s = VERDANCE.station;
  return (Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40) || offGare(x, z) < 90 || offVal(x, z) < 90;
}

/**
 * The town's plan: `houses` (kit records), `streets` (two avenues, their points over the river carrying their own
 * height, and the lanes), `bridges` (each a deck { from, to, y, width } over the river), `lamps`, `benches`,
 * `trees` (spruces, as the forest plants them), `cars` and `station`. `blocked(x, z)` names ground that is taken
 * (the roads, the railway, the church, the village square); `river(x, z)` the river's water.
 */
export function verdancePlan(blocked = () => false, river = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const taken = (x, z) => blocked(x, z) || river(x, z);
  const clear = b => !taken(b.x, b.z) && !onStationSquare(b.x, b.z, 2) && cornersOf(b).every(([x, z]) => !taken(x, z) && !onStationSquare(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  let cars = [
    ...avenuePlan(VERDANCE.gare, (b, limit) => offVal(b.x, b.z) > 30 && place(b, limit), streets, trees, lamps, benches, taken),
    ...avenuePlan(VERDANCE.val, (b, limit) => offGare(b.x, b.z) > 30 && place(b, limit), streets, trees, lamps, benches, taken),
  ];
  // Where an avenue crosses the river it goes over on a bridge: its points there carry the deck's height, and
  // nothing of the kerb stands on the water.
  const bridges = [];
  for (const street of streets.filter(s => s.kind === 'avenue')) {
    const pts = street.points;
    let i = 0;
    while (i < pts.length) {
      if (!river(pts[i][0], pts[i][1])) { i++; continue; }
      let j = i; while (j < pts.length && river(pts[j][0], pts[j][1])) j++;
      const a = Math.max(0, i - 1), b = Math.min(pts.length - 1, j), y = Math.max(groundHeight(...pts[a]), groundHeight(...pts[b])) + VERDANCE.bridge.clearance;
      for (let k = a; k <= b; k++) pts[k] = [pts[k][0], pts[k][1], y];
      bridges.push({ from: [pts[a][0], pts[a][1]], to: [pts[b][0], pts[b][1]], y, width: street.width + 2 });
      i = j;
    }
  }
  const onBridge = (x, z) => bridges.some(br => segmentDistance(x, z, br.from, br.to) < br.width / 2 + 4 && Math.hypot(x - (br.from[0] + br.to[0]) / 2, z - (br.from[1] + br.to[1]) / 2) < Math.hypot(br.to[0] - br.from[0], br.to[1] - br.from[1]) / 2 + 6);
  cars = cars.filter(c => !onBridge(c.x, c.z) && !river(c.x, c.z));
  const keep = list => list.filter(p => !onBridge(p.x, p.z) && !river(p.x, p.z));
  const lampsKept = keep(lamps), benchesKept = keep(benches), treesKept = trees.filter(t => !onBridge(t[0], t[2]) && !river(t[0], t[2]));
  const station = stationPlan(place, lampsKept, benchesKept, treesKept, cars);
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, bridges, trees: treesKept, station, cars,
    lamps: lampsKept.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benchesKept.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/** The station square: its slab (tilted to the ground's fall both ways), the Hôtel de la Gare on its north side, a kiosk, lamps, benches, spruces and a taxi rank. */
function stationPlan(place, lamps, benches, trees, cars) {
  const s = VERDANCE.station, y = groundHeight(s.x, s.z), h = s.hotel;
  place({ x: s.x, z: s.z - s.d / 2 - 3 - h.w / 2, w: h.w, d: h.d, angle: Math.PI / 2, h: h.floors * 3.2 + 1, kind: 'hotel', look: .4 }, 4);
  for (const [dx, dz] of [[-24, -18], [24, -18], [-24, 18], [24, 18]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: dz > 0 ? Math.PI : 0 });
  for (const dz of [-15, 0, 15]) { const x = s.x + s.w / 2 - 4, z = s.z + dz, t = hash(Math.round(z), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, 0, .85]); }
  for (let i = 0; i < 4; i++) cars.push({ x: s.x - 12 + i * 5, z: s.z + 14, rot: Math.PI / 2, look: .3 + i * .13 });
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d), roll = Math.atan2(groundHeight(s.x + s.w / 2, s.z) - groundHeight(s.x - s.w / 2, s.z), s.w);
  return { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, roll, kiosk: { x: s.x + 14, z: s.z + 4, y: y + .5 } };
}
