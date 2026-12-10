// Calmeterre-Aéroport, the airport town on the floodplain between the Calme
// and Calmeterre International, as pure data (no three.js): a station
// square at the Calmeterre-Aéroport halt with the Hôtel de l'Aéroport, airport
// coaches and a taxi rank; the Avenue de l'Aéroport west from the square to the
// Calme's bank, hotels at its head and blocks of flats with shopfronts along it;
// the Boulevard de la Calme across it, north to south along the plain; and cross
// lanes of houses off both. world.js builds the flats, houses and hotels with
// the kit; airport-town-scenery.js draws the rest.
import { groundHeight, hash } from './terrain.js';
import { cornersOf, segmentDistance } from './city.js';
import { avenuePlan } from './aurin.js';

export const AIRPORT_TOWN = Object.freeze({
  name: 'Calmeterre-Aéroport', x: 55900, z: 4500,
  // The square west of the halt's platform (landmarks.js: the track at x 56398, the platform's west side), tilted to the ground's fall.
  station: Object.freeze({ x: 56250, z: 4500, w: 44, d: 90, hotel: Object.freeze({ w: 16, d: 40, floors: 7 }), coaches: 4 }),
  // The Avenue de l'Aéroport, from the square west to the Calme's bank; two hotels each side at its head, shopfronts all along.
  aeroport: Object.freeze({ from: Object.freeze([56228, 4500]), to: Object.freeze([55300, 4500]), width: 16, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5,
    flats: Object.freeze({ depth: 15, front: Object.freeze([18, 28]), floors: 5, grand: 2, shops: () => true }) }),
  // The Boulevard de la Calme, north to south along the plain across the avenue; shopfronts about the crossing.
  calme: Object.freeze({ from: Object.freeze([55750, 2900]), to: Object.freeze([55750, 5500]), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5,
    flats: Object.freeze({ depth: 14, front: Object.freeze([16, 26]), floors: 4, shops: (x, z) => Math.abs(z - 4500) < 500 }) }),
});

export const onStationSquare = (x, z, margin = 0) => Math.abs(x - AIRPORT_TOWN.station.x) < AIRPORT_TOWN.station.w / 2 + margin && Math.abs(z - AIRPORT_TOWN.station.z) < AIRPORT_TOWN.station.d / 2 + margin;
export const offAeroport = (x, z) => segmentDistance(x, z, AIRPORT_TOWN.aeroport.from, AIRPORT_TOWN.aeroport.to);
export const offCalme = (x, z) => segmentDistance(x, z, AIRPORT_TOWN.calme.from, AIRPORT_TOWN.calme.to);

/** True on the town's avenues and station square: no wood, hedge, orchard, farm or hamlet stands here. */
export function inAirportTown(x, z) {
  const s = AIRPORT_TOWN.station;
  return (Math.abs(x - s.x) < s.w / 2 + 60 && Math.abs(z - s.z) < s.d / 2 + 40) || offAeroport(x, z) < 100 || offCalme(x, z) < 100;
}

/**
 * The town's plan: `houses` (kit records: the avenues' blocks and the cross lanes' houses, the station hotel),
 * `streets` (the two avenues and the lanes), `lamps`, `benches`, `trees` (as the forest plants them), `cars`,
 * `coaches` and `station`. `blocked(x, z)` names ground that is taken (the roads, the airport, the railway).
 */
export function airportTownPlan(blocked = () => false) {
  const built = [], streets = [], trees = [], lamps = [], benches = [];
  const footing = (b, limit) => {
    const g = groundHeight(b.x, b.z);
    let lo = g, hi = g;
    for (const [x, z] of cornersOf(b)) { const h = groundHeight(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo > limit ? null : { base: lo - 1.5, g };
  };
  const clear = b => !blocked(b.x, b.z) && !onStationSquare(b.x, b.z, 2) && cornersOf(b).every(([x, z]) => !blocked(x, z) && !onStationSquare(x, z));
  const place = (b, limit) => { const f = footing(b, limit); if (!f || !clear(b)) return false; built.push({ ...b, base: f.base, top: f.g + b.h }); return true; };
  // Each avenue's blocks keep off the other's corridor at the crossing.
  const cars = [
    ...avenuePlan(AIRPORT_TOWN.aeroport, (b, limit) => offCalme(b.x, b.z) > 32 && place(b, limit), streets, trees, lamps, benches, blocked),
    ...avenuePlan(AIRPORT_TOWN.calme, (b, limit) => offAeroport(b.x, b.z) > 32 && place(b, limit), streets, trees, lamps, benches, blocked),
  ];
  const { station, coaches } = stationPlan(place, lamps, benches, trees, cars);
  const houses = built.map(b => ({ x: b.x, z: b.z, base: b.base, top: b.top, w: b.w, d: b.d, rot: b.angle, kind: b.kind, look: b.look }));
  return { houses, streets, trees, station, cars, coaches,
    lamps: lamps.map(l => ({ ...l, y: groundHeight(l.x, l.z) + .9 })), benches: benches.map(b => ({ ...b, y: groundHeight(b.x, b.z) + .9 })) };
}

/** The station square: its slab (tilted to the ground's fall both ways), the Hôtel de l'Aéroport on its north side, a kiosk, lamps, benches, trees, the airport coaches and a taxi rank. */
function stationPlan(place, lamps, benches, trees, cars) {
  const s = AIRPORT_TOWN.station, y = groundHeight(s.x, s.z), h = s.hotel;
  place({ x: s.x, z: s.z - s.d / 2 - 3 - h.w / 2, w: h.w, d: h.d, angle: Math.PI / 2, h: h.floors * 3.2 + 1, kind: 'hotel', look: .5 }, 4);
  for (const [dx, dz] of [[-18, -40], [18, -40], [-18, 0], [18, 0], [-18, 40], [18, 40]]) lamps.push({ x: s.x + dx, z: s.z + dz });
  for (const [dx, dz] of [[-8, -22], [8, -22], [-8, -10], [8, -10]]) benches.push({ x: s.x + dx, z: s.z + dz, rot: Math.PI / 2 });
  for (const dz of [-30, -15, 0, 15, 30]) { const x = s.x + s.w / 2 - 4, z = s.z + dz, t = hash(Math.round(z), 909); trees.push([x, groundHeight(x, z) - 2, z, .7 + t * .2, t, 1, .85]); }
  for (let i = 0; i < 5; i++) cars.push({ x: s.x - 14 + i * 5, z: s.z - 2, rot: Math.PI / 2, look: .3 + i * .13 });
  const coaches = []; for (let i = 0; i < s.coaches; i++) coaches.push({ x: s.x - 12 + i * 6, z: s.z + 26, rot: 0, look: .15 + i * .25 });
  const tilt = Math.atan2(groundHeight(s.x, s.z + s.d / 2) - groundHeight(s.x, s.z - s.d / 2), s.d), roll = Math.atan2(groundHeight(s.x + s.w / 2, s.z) - groundHeight(s.x - s.w / 2, s.z), s.w);
  return { station: { x: s.x, z: s.z, y, w: s.w, d: s.d, tilt, roll, kiosk: { x: s.x + 10, z: s.z + 10, y: y + .5 } }, coaches };
}
