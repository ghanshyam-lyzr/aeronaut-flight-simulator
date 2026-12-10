// The towns of the kit (town-kit.js), a spec each: Sorre-Bas at the Ligne de la
// Côte's western end with a seafront on the Baie de Kervenn, Beaurive in the
// Lower Verdance with its halt across the river, Saules on Lac Serein's south
// shore, Cendre-Haut with a lakefront on the Cendre shore, Sorre as a market
// town on its plateau, Lisse-Haut on the plain above the Lisse, Col-Vert
// under its pass, and the plateau towns of Val-Blanc, Orvane, Saint-Loup,
// Cendre and Calme-Amont. Each keeps its old village's square and church.
import { townPlan, inTown } from './town-kit.js';

const flats = (floors, shops, grand = 0) => Object.freeze({ depth: 14, front: Object.freeze([16, 26]), floors, grand, shops });
const avenue = (from, end, extra = {}) => Object.freeze({ from: Object.freeze(from), ...(end.to ? { to: Object.freeze(end.to) } : { towards: Object.freeze(end.towards) }), width: 14, pavement: 4, block: 128, gap: 10, cross: 60, lamp: 30, trees: 18, tree: 1, car: 7.5, ...extra });
const hotels = Object.freeze({ every: 44, w: 14, d: 30, floors: 4, back: 6 });

export const TOWNS = Object.freeze([
  Object.freeze({
    key: 'sorre-bas', name: 'Sorre-Bas', x: -12500, z: 45600, village: 19,
    // The square south of the terminus's platform (the track ends at (-11600, 44700) heading west, its platform on the north side).
    station: Object.freeze({ x: -11540, z: 44748, w: 64, d: 44, side: 1, hotel: Object.freeze({ w: 14, d: 28, floors: 5 }), coaches: 2 }),
    avenues: Object.freeze([
      // The Avenue de la Gare, south-west to the village square; shops on the village half.
      avenue([-11572, 44770], { to: [-12438, 45548] }, { flats: flats(3, (x, z) => z > 45150) }),
      // The Avenue de la Mer, from the village square south to the seafront; shops all along.
      avenue([-12461, 45596], { towards: [-12461, 46900] }, { flats: flats(4, () => true, 2) }),
    ]),
    // The seafront along the bay: for every 12 m of a baseline inland, the shore is found southward.
    front: Object.freeze({ baseline: Object.freeze({ from: Object.freeze([-13700, 46000]), to: Object.freeze([-11300, 46000]) }), scan: Object.freeze([0, 1]), reach: 1500, step: 12, setback: 12, width: 8, lamp: 30, bench: 40, tree: 24, hotels }),
  }),
  Object.freeze({
    key: 'beaurive', name: 'Beaurive', x: -19400, z: 13800, village: 6, tree: 0, footing: 'any',
    // The square east of the Basse-Verdance halt (the track at x -20640 heading north-west, its platform on the west side), the village side of the river.
    station: Object.freeze({ x: -20590, z: 14290, w: 56, d: 44, side: -1, hotel: Object.freeze({ w: 14, d: 28, floors: 5 }) }),
    avenues: Object.freeze([
      // The Avenue de la Gare, east over the Verdance (on a bridge) to the village square; chalet blocks, shops on the village half.
      avenue([-20562, 14290], { to: [-19462, 13836] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 2, shops: (x, z) => x > -19900 }) }),
      // The Boulevard de la Verdance, down the valley past the village; shops about the crossing.
      avenue([-19620, 13000], { to: [-19620, 14800] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 0, shops: (x, z) => Math.abs(z - 13900) < 350 }) }),
    ]),
  }),
  Object.freeze({
    key: 'saules', name: 'Saules', x: -3600, z: 30800, village: 9,
    avenues: Object.freeze([
      // The Avenue du Lac, from the village square north to the lakefront; shops on the lake half.
      avenue([-3580, 30818], { towards: [-3580, 29600] }, { flats: flats(4, (x, z) => z < 30500, 2) }),
      // The Boulevard des Saules, along the lake behind the lakefront across it; shops about the crossing.
      avenue([-4700, 30560], { to: [-2400, 30560] }, { flats: flats(3, (x, z) => Math.abs(x + 3580) < 300) }),
    ]),
    // The lakefront: for every 12 m of a baseline inland, the shore is found northward.
    front: Object.freeze({ baseline: Object.freeze({ from: Object.freeze([-4900, 30700]), to: Object.freeze([-2200, 30700]) }), scan: Object.freeze([0, -1]), reach: 1500, step: 12, setback: 12, width: 8, lamp: 30, bench: 40, tree: 24, hotels }),
  }),
  Object.freeze({
    key: 'cendre-haut', name: 'Cendre-Haut', x: 23500, z: 45500, village: 21,
    avenues: Object.freeze([
      // The Avenue du Lac, from the village square south across the plain to the lakefront; shops on the lake half.
      avenue([23455, 45547], { towards: [23455, 47400] }, { flats: flats(4, (x, z) => z > 46000, 2) }),
      // The Boulevard de la Plaine, east to west across it; shops about the crossing.
      avenue([22300, 46150], { to: [23600, 46150] }, { flats: flats(3, (x, z) => Math.abs(x - 23455) < 300) }),
    ]),
    // The lakefront: for every 12 m of a baseline on the plain, the shore is found southward.
    front: Object.freeze({ baseline: Object.freeze({ from: Object.freeze([22100, 46300]), to: Object.freeze([23700, 46300]) }), scan: Object.freeze([0, 1]), reach: 1500, step: 12, setback: 12, width: 8, lamp: 30, bench: 40, tree: 24, hotels }),
  }),
  Object.freeze({
    key: 'sorre', name: 'Sorre', x: -51500, z: 21000, village: 24,
    avenues: Object.freeze([
      // The Grande Rue, from the west into the village square and on from its east side; shops near the square.
      avenue([-52500, 21050], { to: [-51526, 21050] }, { flats: flats(3, (x, z) => x > -51900) }),
      avenue([-51470, 21050], { to: [-50500, 21050] }, { flats: flats(3, (x, z) => x < -51100) }),
      // The Boulevard du Plateau, north to south across the Grande Rue; shops about the crossing.
      avenue([-51200, 20200], { to: [-51200, 21900] }, { flats: flats(4, (x, z) => Math.abs(z - 21050) < 300) }),
    ]),
  }),
  Object.freeze({
    key: 'lisse-haut', name: 'Lisse-Haut', x: 44000, z: -30500, village: 17,
    avenues: Object.freeze([
      // The Avenue de la Plaine, from the west into the village square, and the Avenue de la Lisse from its east side down towards the river.
      avenue([43000, -30470], { to: [43945, -30459] }, { flats: flats(3, (x, z) => x > 43500) }),
      avenue([43997, -30459], { to: [44600, -30459] }, { flats: flats(4, () => true, 2) }),
      // The Boulevard des Champs, north to south across the Avenue de la Plaine.
      avenue([43600, -31500], { to: [43600, -29500] }, { flats: flats(3, (x, z) => Math.abs(z + 30470) < 300) }),
    ]),
  }),
  Object.freeze({
    key: 'col-vert', name: 'Col-Vert', x: -24600, z: -11000, village: 5, tree: 0, footing: 'any',
    avenues: Object.freeze([
      // The Rue du Col, from the west up to the village square; chalet blocks, shops near the square.
      avenue([-25500, -10970], { to: [-24586, -10970] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 2, shops: (x, z) => x > -24950 }) }),
      // The Boulevard des Alpages, down the slope across it.
      avenue([-25000, -11800], { to: [-25000, -10100] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 0, shops: (x, z) => Math.abs(z + 10970) < 300 }) }),
    ]),
  }),
  Object.freeze({
    key: 'val-blanc', name: 'Val-Blanc', x: 27800, z: -9000, village: 11,
    avenues: Object.freeze([
      // The Grande Rue, from the west into the village square and on from its east side down the plateau; shops near the square.
      avenue([26800, -9049], { to: [27767, -9049] }, { flats: flats(3, (x, z) => x > 27300) }),
      avenue([27819, -9049], { to: [28800, -9049] }, { flats: flats(3, (x, z) => x < 28300, 2) }),
      // The Boulevard du Plateau, north to south across the Grande Rue.
      avenue([28200, -10000], { to: [28200, -8200] }, { flats: flats(4, (x, z) => Math.abs(z + 9049) < 300) }),
    ]),
  }),
  Object.freeze({
    key: 'orvane', name: 'Orvane', x: 23800, z: 3800, village: 10,
    avenues: Object.freeze([
      // The Avenue du Plateau, from the west down into the village square; shops near the square.
      avenue([22900, 3779], { to: [23846, 3779] }, { flats: flats(3, (x, z) => x > 23400, 2) }),
      // The Boulevard d'Orvane, north to south east of the square.
      avenue([24300, 2800], { to: [24300, 4800] }, { flats: flats(3, (x, z) => Math.abs(z - 3779) < 350) }),
    ]),
  }),
  Object.freeze({
    key: 'saint-loup', name: 'Saint-Loup', x: -60000, z: -20000, village: 25,
    avenues: Object.freeze([
      // The Grande Rue, from the west into the village square; shops near the square.
      avenue([-61000, -20004], { to: [-60076, -20004] }, { flats: flats(3, (x, z) => x > -60500, 2) }),
      // The Boulevard de Saint-Loup, north to south east of the square.
      avenue([-59700, -21000], { to: [-59700, -19000] }, { flats: flats(3, (x, z) => Math.abs(z + 20004) < 350) }),
    ]),
  }),
  Object.freeze({
    key: 'cendre', name: 'Cendre', x: -47000, z: -15500, village: 23,
    avenues: Object.freeze([
      // The Grande Rue, from the west into the village square; shops near the square.
      avenue([-47700, -15451], { to: [-47018, -15451] }, { flats: flats(3, (x, z) => x > -47450, 2) }),
      // The Boulevard de Cendre, north to south east of the square, down the slope.
      avenue([-46600, -16300], { to: [-46600, -14700] }, { flats: flats(3, (x, z) => Math.abs(z + 15451) < 350) }),
    ]),
  }),
  Object.freeze({
    key: 'calme-amont', name: 'Calme-Amont', x: 4500, z: -48300, village: 13, tree: 0, footing: 'any',
    avenues: Object.freeze([
      // The Rue de la Calme, from the west down into the village square; chalet blocks, shops near the square.
      avenue([3500, -48250], { to: [4469, -48250] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 2, shops: (x, z) => x > 4150 }) }),
      // The Boulevard des Sources, north to south east of the square.
      avenue([4800, -49300], { to: [4800, -47300] }, { width: 12, pavement: 3, cross: 50, tree: 0, flats: Object.freeze({ depth: 13, front: Object.freeze([14, 22]), floors: 3, grand: 0, shops: (x, z) => Math.abs(z + 48250) < 350 }) }),
    ]),
  }),
]);

/** Every town's plan, each with the ground it may not take and the rivers. */
export const townPlans = (blocked, river) => TOWNS.map(spec => ({ spec, plan: townPlan(spec, blocked, river) }));
/** True on any kit town's ground. */
export const inTowns = (x, z) => TOWNS.some(spec => inTown(spec, x, z));
