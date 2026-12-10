// The airport network: one registry for the visible fields, the terrain they are
// graded into, runway starts, missions, airport selection and the map. Pure data
// and arithmetic (no three.js), like regions.js.
//
// Metres; +x is east, +z is south. A field's `heading` is its primary runway's
// landing direction in radians clockwise from north (Alpine Field's convention),
// and `runwayCoordinates`/`runwayPoint` from airfield.js measure `along` from that
// runway's threshold. `runwayDirection(field, designator)` turns a field round to
// land the other way. Every name and identifier is fictional.
import { AIRFIELD } from './airfield.js';

const degrees = d => d * Math.PI / 180;
const ANY = Object.freeze(['asphalt', 'grass']), PAVED = Object.freeze(['asphalt']);

/** Runway number for a heading: tens of degrees, 36 for north. */
export function designator(heading) {
  const tens = Math.round(((heading * 180 / Math.PI) % 360 + 360) % 360 / 10) % 36;
  return String(tens || 36).padStart(2, '0');
}

// Flat ground kept around every runway and apron beyond its paint, so the
// coarsest terrain mesh near the camera (an 84.6 m grid at step 2, 169 m
// between vertices, up to 240 m on the diagonal of a rotated runway) still lays
// its triangles flat under the pavement. Beyond it the ground eases back to the
// natural surface: gently along the extended centreline, so finals never meet a
// wall, more quickly to the sides.
export const GRADING = Object.freeze({ margin: 250, along: 700, cross: 300 });

function field(spec) {
  const heading = degrees(spec.headingDegrees), runway = designator(heading), reciprocal = designator(heading + Math.PI);
  const s = Math.sin(heading), c = Math.cos(heading), L = spec.runwayLength;
  const threshold = along => ({ x: spec.x + (along - L / 2) * s, z: spec.z - (along - L / 2) * c });
  return Object.freeze({
    ...spec, heading, runway, reciprocal,
    runways: Object.freeze([
      Object.freeze({ designator: runway, heading, threshold: Object.freeze(threshold(0)) }),
      Object.freeze({ designator: reciprocal, heading: (heading + Math.PI) % (2 * Math.PI), threshold: Object.freeze(threshold(L)) }),
    ]),
    apron: Object.freeze({ along: Object.freeze(spec.apron.along), cross: Object.freeze(spec.apron.cross) }),
  });
}

// The original field keeps its own object's numbers and its original elliptical
// apron grading in terrain.js (`grading: 'legacy'`); the new fields grade the
// rectangle `footprint()` describes in runway-local coordinates.
export const ALPINE_FIELD = field({
  ...AIRFIELD, id: 'alpine-field', ident: 'QAAF', kind: 'valley', region: 'central-valley', headingDegrees: 0,
  surface: 'asphalt', grading: 'legacy', lit: true,
  apron: { along: [600, 900], cross: [45, 175] },
  summary: 'The original lakeside valley field beside Lake Azure: long, wide and forgiving.',
  caution: '',
});

export const AIRPORTS = Object.freeze([
  ALPINE_FIELD,
  field({
    id: 'orvane-regional', ident: 'QAOR', name: 'Orvane Regional', kind: 'regional', region: 'eastern-plateau',
    x: 21000, z: -2000, elevation: 1058, headingDegrees: 138, runwayLength: 2600, runwayWidth: 45, surface: 'asphalt', lit: true,
    apron: { along: [980, 1620], cross: [70, 250] },
    summary: 'The long paved runway on the open Orvane tableland, built for the large jets.',
    caution: 'Field elevation 1,058 m: allow a longer roll and a wider pattern.',
  }),
  field({
    id: 'verdance-meadow', ident: 'QAVM', name: 'Verdance Meadow', kind: 'grass', region: 'western-valley',
    x: -23900, z: -3100, elevation: 440, headingDegrees: 352, runwayLength: 900, runwayWidth: 30, surface: 'grass', lit: false,
    apron: { along: [370, 520], cross: [-105, -40] },
    summary: 'A mown grass strip on the Val Verdance floor, between steep ranges.',
    caution: 'Grass: light aircraft and turboprops only. Approaches follow the valley floor.',
  }),
  field({
    id: 'serein-lakeside', ident: 'QASL', name: 'Serein Lakeside', kind: 'lakeside', region: 'southern-basin',
    x: 1390, z: 15540, elevation: 42, headingDegrees: 162, runwayLength: 1400, runwayWidth: 30, surface: 'asphalt', lit: true,
    apron: { along: [520, 860], cross: [-190, -45] },
    summary: 'A shore runway where the Narrows open into Lac Serein; both finals come in over open water, then a short stretch of shore.',
    caution: '',
  }),
  field({
    id: 'brume-col', ident: 'QACB', name: 'Col de Brume', kind: 'mountain', region: 'western-valley',
    x: -11350, z: 2350, elevation: 1142, headingDegrees: 106, runwayLength: 650, runwayWidth: 18, surface: 'asphalt', lit: false,
    apron: { along: [190, 360], cross: [30, 105] },
    summary: 'A short altiport on the 1,140 m saddle of the Col de Brume, approached up either valley.',
    caution: 'Short and narrow at 1,142 m, with high ground beside the strip: light and short-field aircraft only.',
  }),
  // The outer regions, beyond the Divide.
  field({
    id: 'calmeterre-international', ident: 'QACI', name: 'Calmeterre International', kind: 'international', region: 'eastern-lowlands',
    x: 58000, z: 4500, elevation: 110, headingDegrees: 5, runwayLength: 3200, runwayWidth: 45, surface: 'asphalt', lit: true,
    // The hub (src/hub-airport.js): terminal, piers, cargo and hangars east of the main
    // runway, and a parallel runway 1 km to the west, all graded flat.
    apron: { along: [300, 2900], cross: [90, 700] }, parallel: { cross: -1000, along: [200, 3000], width: 45 },
    summary: 'The long international runway on the Calmeterre floodplain, with a terminal and cargo sheds for the widebodies.',
    caution: '',
  }),
  field({
    id: 'aurin-estuary', ident: 'QAAE', name: 'Aurin Estuary', kind: 'coastal', region: 'southern-coast',
    x: 34000, z: 55750, elevation: 38, headingDegrees: 90, runwayLength: 1800, runwayWidth: 30, surface: 'asphalt', lit: true,
    apron: { along: [600, 1150], cross: [-260, -60] },
    summary: "A raised runway on the Calme delta at the east end of the Mer d'Aurin: runway 09's final crosses 3 km of open sea.",
    caution: 'Runway 09 has no visual references over the water until the shore.',
  }),
  field({
    id: 'aurin-cote', ident: 'QAAC', name: 'Aurin Côte', kind: 'commercial', region: 'southern-coast',
    x: 11000, z: 44000, elevation: 53, headingDegrees: 100, runwayLength: 3000, runwayWidth: 45, surface: 'asphalt', lit: true,
    apron: { along: [800, 2200], cross: [-480, -90] },
    summary: "The coast's jet airport on the plain east of Aurin, its terminal on the landward side; the Mer d'Aurin lies a few kilometres south.",
    caution: 'The Divide rises 6–8 km north: circle over the sea to the south.',
  }),
  field({
    id: 'col-de-vauclair', ident: 'QACV', name: 'Col de Vauclair', kind: 'pass', region: 'northern-range',
    x: 100, z: -34700, elevation: 1785, headingDegrees: 0, runwayLength: 900, runwayWidth: 20, surface: 'asphalt', lit: false,
    apron: { along: [300, 480], cross: [30, 110] },
    summary: 'A strip on the floor of the Col de Vauclair, the pass through the Divide between the Alpine Valley and the glaciers, beside a mountain refuge.',
    caution: 'At 1,785 m between ridges: approaches along the pass only, light and short-field aircraft.',
  }),
  field({
    id: 'plan-de-vauclair', ident: 'QAPV', name: 'Plan de Vauclair', kind: 'alpage', region: 'northern-glaciers',
    x: -4000, z: -50000, elevation: 1483, headingDegrees: 95, runwayLength: 1200, runwayWidth: 30, surface: 'grass', lit: false,
    apron: { along: [380, 650], cross: [-140, -35] },
    summary: 'A mown strip on the summer pastures of the Val Vauclair floor at 1,483 m, beside a herders\' chalet, with the glaciers above.',
    caution: 'Grass at 1,483 m with the trough walls 2 km either side: approaches along the valley only.',
  }),
  field({
    id: 'sorre-meadow', ident: 'QASM', name: 'Sorre Meadow', kind: 'farm', region: 'western-highlands',
    x: -49000, z: 23000, elevation: 703, headingDegrees: 20, runwayLength: 900, runwayWidth: 30, surface: 'grass', lit: false,
    apron: { along: [320, 520], cross: [40, 110] },
    summary: 'A farm strip in the fields of the Plaine de Sorre, on the Cendre lava tableland.',
    caution: 'Grass at 703 m: light aircraft and turboprops only.',
  }),
  field({
    id: 'pic-blanc', ident: 'QAPB', name: 'Altiport du Pic Blanc', kind: 'altiport', region: 'northern-glaciers',
    x: -19500, z: -51750, elevation: 1718, headingDegrees: 100, runwayLength: 750, runwayWidth: 20, surface: 'asphalt', lit: false,
    apron: { along: [250, 420], cross: [30, 100] },
    summary: 'A short strip on the Vauclair trough floor below the glacier, walled in on both sides.',
    caution: 'Short and narrow at 1,718 m in a glacial trough: approaches along the valley only, light and short-field aircraft.',
  }),
  // On the summit of La Calotte's dome: a ski-plane strip groomed in the snow, its edges flagged.
  field({
    id: 'calotte', ident: 'QACA', name: 'Altiport de la Calotte', kind: 'glacier', region: 'ice-cap',
    x: -55000, z: -56500, elevation: 3035, headingDegrees: 100, runwayLength: 1500, runwayWidth: 40, surface: 'grass', lit: false,
    apron: { along: [560, 820], cross: [45, 150] },
    summary: 'The highest field: a strip groomed in the snow on the summit of La Calotte at 3,035 m, its edges flagged, with a refuge beside it and nunataks all round.',
    caution: 'Snow at 3,035 m: thin air, long take-off rolls and no visual horizon in cloud. Light aircraft and helicopters only.',
  }),
  // The Îles de Kervenn: terrain.js raises each of these on an island of its own, cliffs all round.
  field({
    id: 'ile-haute', ident: 'QAIH', name: 'Île Haute', kind: 'island', region: 'western-isles',
    x: -56500, z: 56500, elevation: 48, headingDegrees: 110, runwayLength: 1400, runwayWidth: 30, surface: 'asphalt', lit: true,
    apron: { along: [480, 820], cross: [60, 190] },
    summary: 'The island airport of the Îles de Kervenn: a paved strip along the top of Île Haute, 48 m above the sea on its cliffs.',
    caution: 'Cliffs at both ends of a 1,400 m runway: the ground drops away 40 m beyond each overrun. Finals over open water.',
  }),
  field({
    id: 'ile-aux-phoques', ident: 'QAIP', name: 'Île aux Phoques', kind: 'islet', region: 'western-isles',
    x: -38000, z: 52000, elevation: 38, headingDegrees: 100, runwayLength: 800, runwayWidth: 23, surface: 'grass', lit: false,
    apron: { along: [260, 440], cross: [35, 100] },
    summary: 'A grass strip on a cliff-girt island at the mouth of the bay, where the Mer d\'Aurin opens into the Îles de Kervenn.',
    caution: 'Short grass 38 m above the sea, unlit, with cliffs beyond both ends: light aircraft only, in daylight.',
  }),
  field({
    id: 'mille-lacs', ident: 'QAML', name: 'Aérodrome des Mille Lacs', kind: 'lakeland', region: 'lake-district',
    x: 53000, z: -56000, elevation: 94, headingDegrees: 110, runwayLength: 1100, runwayWidth: 23, surface: 'asphalt', lit: false,
    apron: { along: [380, 640], cross: [40, 140] },
    summary: 'A bush strip paved along a ridge of ice-smoothed rock in the heart of the lake district, lakes off both ends.',
    caution: 'Short and narrow, unlit, with walls of 3,000 m and more 8–12 km away on three sides: approaches over the lakes, east or west.',
  }),
]);

/** A field by id, or undefined. */
export const airportById = id => AIRPORTS.find(a => a.id === id);

/**
 * The same field landing the other way: `runwayDirection(field, '32')` keeps the
 * field's centre and length and swaps its heading and designators, so
 * runwayCoordinates/runwayPoint and LandingMission work from that threshold.
 */
export function runwayDirection(airport, runway = airport.runway) {
  if (runway === airport.runway) return airport;
  if (runway !== airport.reciprocal) throw new RangeError(`${airport.name} has no runway ${runway}`);
  const flip = d => ({ along: [airport.runwayLength - d.along[1], airport.runwayLength - d.along[0]], cross: [-d.cross[1], -d.cross[0]] });
  const parallel = airport.parallel && Object.freeze({ ...airport.parallel, cross: -airport.parallel.cross,
    along: [airport.runwayLength - airport.parallel.along[1], airport.runwayLength - airport.parallel.along[0]] });
  return Object.freeze({ ...airport, heading: (airport.heading + Math.PI) % (2 * Math.PI), runway: airport.reciprocal, reciprocal: airport.runway,
    runways: Object.freeze([airport.runways[1], airport.runways[0]]), apron: Object.freeze(flip(airport.apron)), ...(parallel ? { parallel } : {}) });
}

/**
 * The paved (or mown) area in runway-local coordinates: `along` from the primary
 * threshold, `cross` right of the centreline. Runway with 60 m of overrun at each
 * end, its shoulders, and the apron with its buildings.
 */
export function footprint(airport) {
  const half = airport.runwayWidth / 2 + 15, p = airport.parallel;
  // A parallel runway (a hub's second) widens the footprint to take it and its overruns in.
  const side = p ? [p.cross - p.width / 2 - 15, p.cross + p.width / 2 + 15] : [Infinity, -Infinity];
  return { along: [Math.min(-60, airport.apron.along[0], p ? p.along[0] - 60 : Infinity), Math.max(airport.runwayLength + 60, airport.apron.along[1], p ? p.along[1] + 60 : -Infinity)],
    cross: [Math.min(-half, airport.apron.cross[0], side[0]), Math.max(half, airport.apron.cross[1], side[1])] };
}

/** Runway-local coordinates of a world point (see airfield.js runwayCoordinates). */
export function localCoordinates(airport, x, z) {
  const dx = x - airport.x, dz = z - airport.z, s = Math.sin(airport.heading), c = Math.cos(airport.heading);
  return { along: dx * s - dz * c + airport.runwayLength / 2, cross: dx * c + dz * s };
}

/**
 * How the terrain is graded for a field: a rectangle centred `along`/`cross` from
 * the field centre, `halfAlong`/`halfCross` flat (footprint plus GRADING.margin),
 * then a smoothstep back to the natural ground over `blendAlong`/`blendCross`.
 */
export function gradingBox(airport) {
  const f = footprint(airport), m = GRADING.margin;
  const along = (f.along[0] + f.along[1]) / 2 - airport.runwayLength / 2, cross = (f.cross[0] + f.cross[1]) / 2;
  const halfAlong = (f.along[1] - f.along[0]) / 2 + m, halfCross = (f.cross[1] - f.cross[0]) / 2 + m;
  return { along, cross, halfAlong, halfCross, blendAlong: GRADING.along, blendCross: GRADING.cross,
    reach: Math.hypot(Math.abs(along) + halfAlong + GRADING.along, Math.abs(cross) + halfCross + GRADING.cross),
    sin: Math.sin(airport.heading), cos: Math.cos(airport.heading) };
}

/** Graded fields with their boxes, for terrain.js (Alpine Field keeps its own ellipse). */
export const GRADED_AIRPORTS = Object.freeze(AIRPORTS.filter(a => a.grading !== 'legacy').map(a => Object.freeze({ airport: a, ...gradingBox(a) })));

/**
 * Space trees and houses keep clear of: the footprint plus 120 m, and a funnel
 * 1.5 km beyond each threshold widening from 150 m to 300 m either side of the
 * centreline (true when (x, z) lies in it).
 */
export function inProtectedArea(airport, x, z) {
  const { along, cross } = localCoordinates(airport, x, z), f = footprint(airport);
  if (along > f.along[0] - 120 && along < f.along[1] + 120 && cross > f.cross[0] - 120 && cross < f.cross[1] + 120) return true;
  const beyond = along < 0 ? -along : along - airport.runwayLength;
  return beyond > 0 && beyond < 1500 && Math.abs(cross) < 150 + beyond * .1;
}

// Shortest and narrowest runway, and the surfaces, each aircraft uses with a
// sensible margin. Lengths are at least 1.5x the takeoff and landing rolls the
// flight model produces (tests/airport-network.test.js measures them); a runway
// half as long again as `length` is recommended.
const need = (length, width, surfaces = ANY) => Object.freeze({ length, width, surfaces });
export const RUNWAY_NEEDS = Object.freeze({
  helicopter: need(0, 0), transport: need(0, 0), tandem: need(0, 0), tiltrotor: need(0, 0), airship: need(0, 0),
  gyro: need(200, 10), ultralight: need(250, 10), bush: need(250, 10), biplane: need(250, 10), motorglider: need(300, 12), glider: need(400, 15), amphibian: need(450, 15), trainer: need(350, 10), utility: need(350, 12), pushpull: need(350, 12),
  canard: need(400, 10, PAVED), aerobatic: need(400, 10), warbird: need(400, 12), twin: need(400, 12), jettrainer: need(500, 18, PAVED), racer: need(400, 10, PAVED), commuter: need(700, 18), cityliner: need(700, 23, PAVED),
  jet: need(700, 23, PAVED), regional: need(900, 30, PAVED), fighter: need(900, 23, PAVED), interceptor: need(1000, 23, PAVED), cargo: need(1000, 30),
  airliner: need(1100, 30, PAVED), widebody: need(1100, 45, PAVED),
});

/**
 * Whether an aircraft (a fleet id) suits a field: `rating` is 'recommended',
 * 'suitable' (it fits with little margin) or 'unsuitable', with a short reason.
 */
export function suitability(airport, aircraftId) {
  const n = RUNWAY_NEEDS[aircraftId];
  if (!n) return { rating: 'unsuitable', reason: 'Unknown aircraft' };
  if (!n.length) return { rating: 'recommended', reason: 'Lands vertically' };
  if (!n.surfaces.includes(airport.surface)) return { rating: 'unsuitable', reason: 'Needs a paved runway' };
  if (airport.runwayWidth < n.width) return { rating: 'unsuitable', reason: `Needs a runway ${n.width} m wide` };
  if (airport.runwayLength < n.length) return { rating: 'unsuitable', reason: `Needs ${n.length.toLocaleString('en')} m of runway` };
  if (airport.runwayLength < n.length * 1.5) return { rating: 'suitable', reason: 'Fits with little margin' };
  return { rating: 'recommended', reason: 'Ample runway' };
}

/** Fleet ids grouped by rating for a field. */
export function aircraftFor(airport, ids = Object.keys(RUNWAY_NEEDS)) {
  const groups = { recommended: [], suitable: [], unsuitable: [] };
  for (const id of ids) groups[suitability(airport, id).rating].push(id);
  return groups;
}
