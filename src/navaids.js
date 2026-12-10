// Radio navigation: the VOR/DME stations, the NDBs at the small fields, the ILS
// on the long runways and the airways between the VORs. Pure data and arithmetic
// (no three.js), like airports.js: the chart (nav-map.js), the stations on the
// ground (navaid-scenery.js) and the tests read the same numbers.
//
// Metres, +x east, +z south, like the rest of the world. Bearings are radians
// clockwise from north (-z), and are true bearings: the world has no variation.
// Every name, identifier and frequency is fictional.
import { groundHeight } from './terrain.js';
import { airportById, runwayDirection } from './airports.js';

export const NM = 1852;

/** VOR/DMEs: three-letter ident, frequency in MHz, sited on open, dry ground clear of the fields. */
export const VORS = Object.freeze([
  { ident: 'AZR', name: 'Azure', freq: 113.4, x: -1850, z: -6200 },
  { ident: 'BRU', name: 'Brume', freq: 109.6, x: -8300, z: 3850 },
  { ident: 'VDN', name: 'Verdance', freq: 115.3, x: -22800, z: -7750 },
  { ident: 'SER', name: 'Serein', freq: 110.2, x: -3500, z: 17000 },
  { ident: 'ORV', name: 'Orvane', freq: 114.7, x: 24000, z: -6000 },
  { ident: 'CAL', name: 'Calmeterre', freq: 116.2, x: 54000, z: 9000 },
  { ident: 'AUR', name: 'Aurin', freq: 112.8, x: 7250, z: 43300 },
  { ident: 'VCL', name: 'Vauclair', freq: 117.1, x: 6000, z: -47000 },
  { ident: 'CDR', name: 'Cendre', freq: 113.9, x: -50000, z: 8000 },
  { ident: 'KRV', name: 'Kervenn', freq: 112.3, x: -43650, z: 61100 },
  { ident: 'LCS', name: 'Les Lacs', freq: 116.7, x: 50100, z: -50400 },
].map(v => Object.freeze({ ...v, kind: 'vor' })));

/** NDBs: two-letter ident and frequency in kHz, each serving a small field, most on its approach some 2.5 km out. */
export const NDBS = Object.freeze([
  { ident: 'VM', airport: 'verdance-meadow', freq: 335, x: -23490, z: -180 },
  { ident: 'CB', airport: 'brume-col', freq: 402, x: -14070, z: 1570 },
  { ident: 'CV', airport: 'col-de-vauclair', freq: 288, x: 300, z: -31500 },
  { ident: 'PV', airport: 'plan-de-vauclair', freq: 371, x: -7090, z: -50270 },
  { ident: 'SM', airport: 'sorre-meadow', freq: 316, x: -50010, z: 25770 },
  { ident: 'PB', airport: 'pic-blanc', freq: 425, x: -22330, z: -52250 },
  { ident: 'IP', airport: 'ile-aux-phoques', freq: 349, x: -38000, z: 51600 },
  { ident: 'ML', airport: 'mille-lacs', freq: 394, x: 50270, z: -57420 },
  { ident: 'AE', airport: 'aurin-estuary', freq: 362, x: 37650, z: 55750 },
].map(n => Object.freeze({ ...n, kind: 'ndb' })));

/** How an ILS is laid out: the glide path, and where its antennas stand, in metres. */
export const ILS = Object.freeze({ glideslope: 3, localizer: 300, gsAlong: 300, gsCross: 120, feather: 9 * NM });

// The runways with an instrument landing system: [airport, runway, ident, frequency in MHz].
// Only where the straight-in approach is clear: a 3° path from five miles out and a
// gentle intermediate segment before it (approach-plate.js works both out). Not at
// Orvane, Serein Lakeside or Île Haute: the ground rises through or just beyond
// their finals, and they are flown visually.
const ILS_RUNWAYS = [
  ['alpine-field', '36', 'IAZF', 109.1],
  ['calmeterre-international', '01', 'ICAL', 109.9], ['calmeterre-international', '19', 'ICAN', 108.5],
  ['aurin-cote', '10', 'IAUC', 110.9], ['aurin-cote', '28', 'IAUW', 111.7],
  ['aurin-estuary', '09', 'IAUE', 109.5],
];

/**
 * Each ILS: { ident, freq, airport, runway, course (the runway's landing heading),
 * threshold { x, z }, elevation, localizer { x, z } (the array beyond the far end),
 * glideslope { x, z } (the mast beside the touchdown zone) }.
 */
export const ILS_APPROACHES = Object.freeze(ILS_RUNWAYS.map(([id, runway, ident, freq]) => {
  const a = runwayDirection(airportById(id), runway), s = Math.sin(a.heading), c = Math.cos(a.heading), L = a.runwayLength;
  // Runway-local to world: along from this direction's threshold, cross to its right.
  const at = (along, cross) => ({ x: a.x + (along - L / 2) * s + cross * c, z: a.z - (along - L / 2) * c + cross * s });
  return Object.freeze({
    ident, freq, airport: id, runway, kind: 'ils', course: a.heading, elevation: a.elevation, length: L,
    threshold: Object.freeze(at(0, 0)), localizer: Object.freeze(at(L + ILS.localizer, 0)),
    glideslope: Object.freeze(at(ILS.gsAlong, -(a.runwayWidth / 2 + ILS.gsCross))),
  });
}));

/** True bearing (radians, 0 north, clockwise) from (ax, az) to (bx, bz). */
export const bearing = (ax, az, bx, bz) => (Math.atan2(bx - ax, -(bz - az)) + Math.PI * 2) % (Math.PI * 2);
/** A bearing as a chart writes it: three digits, 360 for north. */
export const courseText = b => String(Math.round(b * 180 / Math.PI) % 360 || 360).padStart(3, '0');

// The airways: each named route runs through its VORs in order.
const AIRWAY_ROUTES = [
  ['A1', ['VDN', 'BRU', 'AZR', 'ORV', 'CAL']],
  ['A2', ['VCL', 'AZR', 'SER', 'AUR']],
  ['B3', ['CDR', 'VDN']],
  ['B4', ['AUR', 'KRV']],
  ['B5', ['CDR', 'KRV']],
  ['B6', ['CAL', 'LCS']],
  ['B7', ['VCL', 'LCS']],
  ['B8', ['AUR', 'CAL']],
];
export const vorByIdent = ident => VORS.find(v => v.ident === ident);

/**
 * Minimum en-route altitude (feet) for a leg: 1,000 ft over the highest ground
 * within `corridor` metres either side, rounded up to the next hundred feet.
 */
export function minimumAltitude(a, b, corridor = 4000, ground = groundHeight) {
  const length = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / length, uz = (b.z - a.z) / length, n = Math.ceil(length / 250);
  let high = -Infinity;
  for (let i = 0; i <= n; i++) for (let k = -4; k <= 4; k++) {
    const t = i / n * length, off = k / 4 * corridor;
    high = Math.max(high, ground(a.x + ux * t - uz * off, a.z + uz * t + ux * off));
  }
  return Math.ceil((Math.max(high, 10) / .3048 + 1000) / 100) * 100;
}

let legs = null;
/**
 * The airway legs: { airway, from, to (VORs), course and reverse (true bearings),
 * distance (NM), mea (feet) }, worked out once on first use.
 */
export function airwayLegs() {
  if (legs) return legs;
  legs = [];
  for (const [name, idents] of AIRWAY_ROUTES) for (let i = 0; i < idents.length - 1; i++) {
    const from = vorByIdent(idents[i]), to = vorByIdent(idents[i + 1]);
    legs.push(Object.freeze({ airway: name, from, to, course: bearing(from.x, from.z, to.x, to.z), reverse: bearing(to.x, to.z, from.x, from.z),
      distance: Math.hypot(to.x - from.x, to.z - from.z) / NM, mea: minimumAltitude(from, to) }));
  }
  return legs;
}

/** Every station, for lookups: the VORs, the NDBs and the ILS localizers. */
export const NAVAIDS = Object.freeze([...VORS, ...NDBS, ...ILS_APPROACHES]);

/** The station tuned to a frequency (MHz for VOR and ILS, kHz for NDB), or undefined. */
export const navaidByFrequency = freq => NAVAIDS.find(n => Math.abs(n.freq - freq) < 1e-6);

/**
 * What a receiver tuned to `navaid` shows at (x, z, y): bearing to the station,
 * DME distance (NM, slant), the radial the aircraft is on and, for an ILS, the
 * localizer and glide-slope deviations in degrees (positive: right of / above the path).
 */
export function receive(navaid, x, z, y = 0) {
  const target = navaid.kind === 'ils' ? navaid.threshold : navaid;
  const to = bearing(x, z, target.x, target.z), ground = Math.hypot(target.x - x, target.z - z);
  const out = { bearing: to, radial: (to + Math.PI) % (Math.PI * 2), distance: Math.hypot(ground, y - (navaid.elevation ?? 0)) / NM };
  if (navaid.kind !== 'ils') return out;
  const s = Math.sin(navaid.course), c = Math.cos(navaid.course), dx = x - navaid.threshold.x, dz = z - navaid.threshold.z;
  const along = dx * s - dz * c, cross = dx * c + dz * s, before = Math.max(1, -along);
  out.localizer = Math.atan2(cross, before) * 180 / Math.PI;
  out.glideslope = Math.atan2(y - navaid.elevation, before) * 180 / Math.PI - ILS.glideslope;
  return out;
}
