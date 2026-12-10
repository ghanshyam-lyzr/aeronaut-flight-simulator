// The mission catalog: every scored mission in the world, as pure data. Cargo runs between airfields, sightseeing
// tours past landmarks, races through gates, landing challenges on the hardest strips, helicopter rescues and
// aerobatic routines. Metres; +x east, +z south; headings in radians clockwise from north, as for runways.
// Heights are computed from the terrain function at build time, so a waypoint or gate always sits a known
// height above the ground beneath it. No DOM, clock, rendering or persistence (src/mission.js runs them).
import { surfaceHeight, riverX } from './terrain.js';
import { airportById } from './airports.js';
import { aircraftType } from './fleet.js';
import { runwayPoint } from './airfield.js';
import { airwayLegs, vorByIdent } from './navaids.js';

const bearing = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const degrees = d => d * Math.PI / 180;

/** Mission kinds, in the order the Missions screen lists them. */
export const MISSION_KINDS = Object.freeze({
  cargo: Object.freeze({ label: 'Cargo run', icon: 'package', summary: 'Fly freight between airfields and land it safely.' }),
  tour: Object.freeze({ label: 'Sightseeing tour', icon: 'mountain', summary: 'Fly past the landmarks, low and unhurried.' }),
  race: Object.freeze({ label: 'Race', icon: 'flag', summary: 'Through the gates in order, against the clock.' }),
  landing: Object.freeze({ label: 'Landing challenge', icon: 'plane-landing', summary: 'A short final onto the hardest strips.' }),
  rescue: Object.freeze({ label: 'Helicopter rescue', icon: 'life-buoy', summary: 'Hover over the casualty, then bring them home.' }),
  aerobatic: Object.freeze({ label: 'Aerobatic routine', icon: 'rotate-cw', summary: 'Figures flown and judged in the air.' }),
  ifr: Object.freeze({ label: 'Instrument flight', icon: 'radio-tower', summary: 'Airways between the VORs, flown on the needles and scored on the centreline.' }),
  lesson: Object.freeze({ label: 'Flight school lesson', icon: 'graduation-cap', summary: 'Graded lessons, one unlocking the next.' }),
  emergency: Object.freeze({ label: 'Emergency', icon: 'siren', summary: 'Something fails in flight: declare Mayday, take the vector, and land it.' }),
  charter: Object.freeze({ label: 'Charter', icon: 'briefcase', summary: "Today's jobs between any two fields: a load or passengers, paid by the distance." }),
});

export const DIFFICULTY = Object.freeze(['', 'Easy', 'Moderate', 'Demanding']);

/** A waypoint to fly through: a vertical pillar of `radius` metres around (x, z), its ring `agl` metres above the ground. */
const waypoint = (name, x, z, { agl = 250, radius = 450 } = {}) =>
  ({ kind: 'waypoint', name, x, z, y: Math.round(surfaceHeight(x, z) + agl), radius });
/** A waypoint over a field, from the field's own position. */
const overhead = (airportId, opts) => { const a = airportById(airportId); return waypoint(`${a.name} overhead`, a.x, a.z, { agl: 300, radius: 600, ...opts }); };
/** Gates from a list of [x, z] points: each faces the bisector of the legs into and out of it, `agl` above the ground. */
function gates(points, { agl = 110, width = 140, height = 80, from = null } = {}) {
  const pts = points.map(([x, z]) => ({ x, z, y: Math.round(surfaceHeight(x, z) + agl) }));
  return pts.map((p, i) => {
    const prev = i ? pts[i - 1] : from ?? pts[0], into = i || from ? bearing(prev, p) : bearing(p, pts[1]);
    const out = i < pts.length - 1 ? bearing(p, pts[i + 1]) : into;
    return { kind: 'gate', name: `Gate ${i + 1}`, x: p.x, y: p.y, z: p.z, heading: into + angle(out - into) / 2, width, height };
  });
}
const takeoff = (name = 'Take off') => ({ kind: 'takeoff', name });
const land = (airportId, runway = null) => { const a = airportById(airportId); return { kind: 'land', name: `Land at ${a.name}`, airport: airportId, runway: runway ?? a.runway }; };
const hover = (name, x, z, { radius = 40, maxAgl = 20, seconds = 8 } = {}) => ({ kind: 'hover', name, x, z, y: Math.round(surfaceHeight(x, z)), radius, maxAgl, seconds });
const setdown = (name, x, z, { radius = 45 } = {}) => ({ kind: 'setdown', name, x, z, y: Math.round(surfaceHeight(x, z)), radius });
const apron = (airportId, name) => { const a = airportById(airportId); const s = Math.sin(a.heading), c = Math.cos(a.heading);
  const along = (a.apron.along[0] + a.apron.along[1]) / 2 - a.runwayLength / 2, cross = (a.apron.cross[0] + a.apron.cross[1]) / 2;
  return setdown(name ?? `Set down on the ${a.name} apron`, Math.round(a.x + along * s + cross * c), Math.round(a.z - along * c + cross * s), { radius: 60 }); };
const altitude = (name, above, tip = null) => ({ kind: 'altitude', name, above, tip });
const descend = (name, below, tip = null) => ({ kind: 'descend', name, below, tip });
/** Hold altitude within `altitude` metres and heading within `heading` degrees of where they are when it begins, for `seconds`. */
const steady = (name, { seconds = 30, altitude = 30, heading = 10, tip = null } = {}) => ({ kind: 'steady', name, seconds, altitude, heading, tip });
/** Turn through `degrees` to the `direction` with the bank kept between `bankMin` and `bankMax` degrees. */
const turn = (name, direction, { degrees: deg = 360, bankMin = 15, bankMax = 45, tip = null } = {}) => ({ kind: 'turn', name, direction, degrees: deg, bankMin, bankMax, tip });
/** Fly slower than `below` m/s for `seconds` without stalling. */
const slow = (name, below, seconds, tip = null) => ({ kind: 'slow', name, below, seconds, tip });
/** Something the tower must have given: the radio's `flag` (taxiCleared, atHold, clearedTakeoff, calledInbound, clearedLand). */
const clearance = (name, flag, tip = null) => ({ kind: 'clearance', name, flag, tip });
/** A circuit waypoint in a field's runway frame: `along` from the primary threshold, `cross` to its right. */
const circuitPoint = (name, airportId, along, cross, agl = 300, radius = 400) => { const a = airportById(airportId), p = runwayPoint(along, cross, a); return waypoint(name, Math.round(p.x), Math.round(p.z), { agl, radius }); };
const standStart = airport => ({ kind: 'stand', airport });
/**
 * An airway leg between two VORs, flown on the centreline: complete within `radius` of the `to` VOR; the time within
 * `corridor` metres of the centreline at or above the leg's minimum en-route altitude is the precision score.
 */
const airway = (fromIdent, toIdent, { corridor = 1500, radius = 2500 } = {}) => {
  const leg = airwayLegs().find(l => (l.from.ident === fromIdent && l.to.ident === toIdent) || (l.from.ident === toIdent && l.to.ident === fromIdent));
  if (!leg) throw new Error(`No airway between ${fromIdent} and ${toIdent}`);
  const from = vorByIdent(fromIdent), to = vorByIdent(toIdent), reverse = leg.from.ident !== fromIdent;
  return { kind: 'airway', name: `${leg.airway} to ${to.ident}`, airway: leg.airway, from: from.ident, to: to.ident, fx: from.x, fz: from.z, x: to.x, z: to.z,
    y: Math.round(surfaceHeight(to.x, to.z) + 400), radius, corridor, course: Math.round((reverse ? leg.reverse : leg.course) * 180 / Math.PI) % 360 || 360, mea: leg.mea, distance: Math.round(leg.distance * 10) / 10 };
};
/** An air start over a VOR, at `altitude` metres above sea level. */
const vorStart = (ident, headingDegrees, altitude) => { const v = vorByIdent(ident); return { kind: 'air', x: v.x, z: v.z, y: altitude, heading: degrees(headingDegrees) }; };
const imcStart = airport => ({ kind: 'imc', airport });
/** A hover objective over a field's apron. */
/** A hover objective over a point of a field's runway frame. */
const runwayHover = (airportId, name, along, cross = 0, opts = {}) => { const a = airportById(airportId), p = runwayPoint(along, cross, a); return hover(name, Math.round(p.x), Math.round(p.z), { radius: 40, maxAgl: 15, seconds: 3, ...opts }); };
const apronHover = (airportId, name, opts = {}) => { const a = airportById(airportId), s = Math.sin(a.heading), c = Math.cos(a.heading);
  const along = (a.apron.along[0] + a.apron.along[1]) / 2 - a.runwayLength / 2, cross = (a.apron.cross[0] + a.apron.cross[1]) / 2;
  return hover(name, Math.round(a.x + along * s + cross * c), Math.round(a.z - along * c + cross * s), { radius: 30, maxAgl: 12, seconds: 10, ...opts }); };
const figure = (name, figureId) => ({ kind: 'figure', name, figure: figureId });

const runwayStart = (airport, runway = null) => ({ kind: 'runway', airport, runway });
/** Declare Mayday on the radio: judged by the radio's flag once the call is transmitted. */
const mayday = (tip = 'Press X when the Mayday call is offered') => ({ kind: 'mayday', name: 'Declare Mayday', tip });
/** Land at whichever of these fields is nearest when the emergency begins (ATC names it); judged as a landing there. */
const divert = (airportIds, name = 'Land at the nearest field') => ({ kind: 'divert', name, airports: Object.freeze([...airportIds]) });
/** What fails and when: `after` seconds into the run, or `atObjective` once that objective is the next; `failure` is a systems id. */
const emergency = (failure, { after = null, atObjective = null, cause = 'failure', label, warning } = {}) => Object.freeze({ failure, after, atObjective, cause, label, warning });
const approachStart = (airport, runway = null) => ({ kind: 'approach', airport, runway });
const airStart = (x, z, headingDegrees, agl = 400) => ({ kind: 'air', x, z, y: Math.round(surfaceHeight(x, z) + agl), heading: degrees(headingDegrees) });
const hoverStart = airport => ({ kind: 'hover', airport });

// Aircraft a mission is built for: `allowed` is 'fixed-wing', 'rotorcraft', 'aerobatic' or 'any'; `recommended` is a fleet id.
const fixedWing = recommended => ({ recommended, allowed: 'fixed-wing' });
const rotorcraft = recommended => ({ recommended, allowed: 'rotorcraft' });
const aerobatic = recommended => ({ recommended, allowed: 'aerobatic' });

function mission(spec) {
  const objectives = spec.objectives.map((o, i) => Object.freeze({ ...o, index: i }));
  return Object.freeze({ limits: {}, ...spec, objectives: Object.freeze(objectives), aircraft: Object.freeze(spec.aircraft), start: Object.freeze(spec.start) });
}

export const MISSIONS = Object.freeze([
  // ---- Cargo runs -------------------------------------------------------------------------------------------------
  mission({ id: 'cargo-plateau-freight', kind: 'cargo', name: 'Plateau freight', region: 'eastern-plateau', difficulty: 2,
    tagline: 'Alpine Field to Orvane Regional by way of the Lanz Gorge, with 9 t of machine parts.',
    briefing: ['Depart Alpine Field on runway 36, climb out over the lake and turn east for the Lanz Gorge: the pass through to the Orvane Plateau. Follow the gorge up onto the tableland, then line up for the long paved runway at Orvane Regional.',
      'Orvane sits at 1,058 m. Allow a longer roll and a wider pattern than at the valley field.'],
    aircraft: fixedWing('cargo'), start: runwayStart('alpine-field'), par: 540,
    objectives: [takeoff(), waypoint('Lanz Gorge', 9400, 7700, { agl: 350, radius: 600 }), overhead('orvane-regional'), land('orvane-regional')] }),
  mission({ id: 'cargo-down-the-rampe', kind: 'cargo', name: 'Down the Rampe', region: 'eastern-lowlands', difficulty: 2,
    tagline: 'Orvane Regional to Calmeterre International, down the escarpment to the river plain.',
    briefing: ['Take off from the plateau and fly east over the Orvane Escarpment, where the tableland falls 900 m to the Calme floodplain. Descend early: Calmeterre International is at 110 m, and its 3.2 km runway is the longest in the world.',
      'The Ligne de la Calme railway runs past the airport; the terminal and cargo sheds are on the east side.'],
    aircraft: fixedWing('cargo'), start: runwayStart('orvane-regional'), par: 720,
    objectives: [takeoff(), waypoint('Orvane Escarpment', 39000, 8000, { agl: 400, radius: 700 }), overhead('calmeterre-international'), land('calmeterre-international')] }),
  mission({ id: 'cargo-grass-strip-supplies', kind: 'cargo', name: 'Grass strip supplies', region: 'western-valley', difficulty: 2,
    tagline: 'Over the Col de Brume to the mown strip at Verdance Meadow, in a bush plane.',
    briefing: ['Depart Alpine Field and climb west to cross the Col de Brume at 1,450 m, the saddle between the Alpine Valley and the Val Verdance. Descend the far side and land on the 900 m grass at Verdance Meadow.',
      'The strip is between steep ranges: approaches follow the valley floor.'],
    aircraft: fixedWing('bush'), start: runwayStart('alpine-field'), par: 660,
    objectives: [takeoff(), waypoint('Col de Brume', -11500, 2600, { agl: 300, radius: 500 }), overhead('verdance-meadow'), land('verdance-meadow')] }),
  mission({ id: 'cargo-coast-express', kind: 'cargo', name: 'Coast express', region: 'southern-coast', difficulty: 2,
    tagline: "Serein Lakeside to Aurin Côte through the Gorges d'Aurin: medical supplies for the coast.",
    briefing: ["Lift off from the shore runway at Serein Lakeside and fly south over Lac Serein to the Gorges d'Aurin, the cleft that drains the basin to the sea. Follow it down to the coast and land at Aurin Côte, the coast's jet airport.",
      'The Divide rises steeply north of Aurin Côte: join the pattern from the sea side.'],
    aircraft: fixedWing('commuter'), start: runwayStart('serein-lakeside'), par: 600,
    objectives: [takeoff(), waypoint("Gorges d'Aurin", 600, 37500, { agl: 400, radius: 600 }), overhead('aurin-cote'), land('aurin-cote')] }),
  mission({ id: 'cargo-glacier-mail', kind: 'cargo', name: 'Glacier mail', region: 'northern-glaciers', difficulty: 3,
    tagline: 'The mail run from the Col de Vauclair strip to the summer pastures at Plan de Vauclair.',
    briefing: ['Depart the pass strip at 1,785 m and fly north through the Col de Vauclair into the glacial valley. Plan de Vauclair is a mown strip at 1,483 m on the valley floor, with the trough walls two kilometres either side.',
      'Both fields are high, short and walled in: approaches along the valley only.'],
    aircraft: fixedWing('utility'), start: runwayStart('col-de-vauclair'), par: 540,
    objectives: [takeoff(), waypoint('Col de Vauclair', 200, -40500, { agl: 300, radius: 500 }), overhead('plan-de-vauclair'), land('plan-de-vauclair')] }),
  mission({ id: 'cargo-express-serein', kind: 'cargo', name: 'Express to the lake', region: 'southern-basin', difficulty: 2,
    tagline: 'A deadline run in the Vela J8: Alpine Field to Serein Lakeside through the Narrows in five minutes.',
    briefing: ['Transplant organs for the clinic at Port Serein: depart Alpine Field, fly south down the lake and through the Narrows into the Serein Basin, and land at the shore runway. The clock is the mission: five minutes from brake release to a full stop.',
      'The jet is fast and the runway short: slow down early over the water, gear and full flaps before the shore.'],
    aircraft: fixedWing('jet'), start: runwayStart('alpine-field', '18'), par: 240, limits: { time: 300 },
    objectives: [takeoff(), waypoint('The Narrows', 100, 11500, { agl: 350, radius: 600 }), land('serein-lakeside')] }),
  mission({ id: 'cargo-highland-run', kind: 'cargo', name: 'Highland run', region: 'western-highlands', difficulty: 2,
    tagline: 'Verdance Meadow to the farm strip at Sorre Meadow across the Pas de Cendre.',
    briefing: ['Take off from the Val Verdance and climb north-west for the Pas de Cendre, the pass onto the Cendre lava tableland. Turn south across the highlands, past the cones of the Puy de Sorre, to the farm strip in the Plaine de Sorre.',
      'A long leg over high ground: hold a steady cruise and plan the descent.'],
    aircraft: fixedWing('pushpull'), start: runwayStart('verdance-meadow'), par: 960,
    objectives: [takeoff(), waypoint('Pas de Cendre', -38500, -14200, { agl: 300, radius: 600 }), waypoint('Puy de Sorre', -46500, 13500, { agl: 500, radius: 800 }), land('sorre-meadow')] }),

  // ---- Sightseeing tours --------------------------------------------------------------------------------------------
  mission({ id: 'tour-lake-azure-loop', kind: 'tour', name: 'Lake Azure loop', region: 'central-valley', difficulty: 1,
    tagline: 'A gentle circuit of the valley: the gondola station, the north shore and home past Alpine Field.',
    briefing: ['Start in the air over the south end of Lake Azure with flight assist holding you level. Fly north up the lake to the Télécabine du Mont Argent station on the west shore, on to the north shore, then back down the east side past the Three Sisters to land at Alpine Field.',
      'Stay below 1,200 m so the valley stays close; the tour is about the view, not the speed.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 6500, 0, 350), par: 600, limits: { ceiling: 1200 },
    objectives: [waypoint('Télécabine du Mont Argent', -2100, -4300, { agl: 250, radius: 500 }), waypoint('North shore', -200, -7200, { agl: 250, radius: 500 }), waypoint('The Three Sisters', 4200, -3000, { agl: 350, radius: 600 }), land('alpine-field')] }),
  mission({ id: 'tour-serein-lighthouses', kind: 'tour', name: 'Serein lighthouse tour', region: 'southern-basin', difficulty: 1,
    tagline: 'Round Lac Serein in an open-cockpit biplane: Isle Brisa, Port Serein and Bellarive.',
    briefing: ['Depart Serein Lakeside and fly south over the water to Isle Brisa, with its lighthouse and castle. Turn west along the shore to Port Serein, cross the basin to Bellarive on the east shore, and return to the shore runway.',
      'The biplane is slow and steady: hold 300 m over the lake and enjoy the view.'],
    aircraft: fixedWing('biplane'), start: runwayStart('serein-lakeside'), par: 900, limits: { ceiling: 900 },
    objectives: [takeoff(), waypoint('Phare de Brisa', -2600, 25300, { agl: 200, radius: 500 }), waypoint('Port Serein', -9200, 19800, { agl: 250, radius: 600 }), waypoint('Bellarive', 11900, 22300, { agl: 250, radius: 600 }), land('serein-lakeside')] }),
  mission({ id: 'tour-aurin-coast', kind: 'tour', name: 'Aurin coast', region: 'southern-coast', difficulty: 2,
    tagline: "The old port, the harbour lighthouse and Les Écueils, then the delta runway at Aurin Estuary.",
    briefing: ["Take off from Aurin Côte and turn for the sea. Fly over the Vieux-Port d'Aurin and the Phare d'Aurin at the harbour mouth, out to the Phare des Écueils on its reef, and east along the coast to land at Aurin Estuary.",
      'Runway 09 at Aurin Estuary has no visual references over the water until the shore: fly the height, not the view.'],
    aircraft: fixedWing('canard'), start: runwayStart('aurin-cote'), par: 840, limits: { ceiling: 1000 },
    objectives: [takeoff(), waypoint("Vieux-Port d'Aurin", 4800, 46220, { agl: 250, radius: 500 }), waypoint('Phare des Écueils', 14500, 58480, { agl: 200, radius: 500 }), land('aurin-estuary')] }),
  mission({ id: 'tour-verdance-heritage', kind: 'tour', name: 'Val Verdance heritage', region: 'western-valley', difficulty: 2,
    tagline: 'The abbey, the Tour de Brume and the altiport on the col, from the grass at Verdance Meadow.',
    briefing: ['Depart Verdance Meadow and fly east down the valley to the Abbaye de Verdance on the valley floor, then climb to the Tour de Brume and the altiport on the saddle of the Col de Brume. Turn back down the valley to land on the grass.',
      'Verdance Meadow lies between steep ranges: join the approach along the valley floor.'],
    aircraft: fixedWing('utility'), start: runwayStart('verdance-meadow'), par: 780,
    objectives: [takeoff(), waypoint('Abbaye de Verdance', -21050, 1550, { agl: 250, radius: 500 }), waypoint('Tour de Brume', -13250, 3250, { agl: 300, radius: 500 }), overhead('brume-col', { agl: 250, radius: 500 }), land('verdance-meadow')] }),
  mission({ id: 'tour-glacier-flight', kind: 'tour', name: 'Glacier flight', region: 'northern-glaciers', difficulty: 3,
    tagline: 'From the summer pastures to the Glacier de Vauclair and the altiport under the Pic Blanc.',
    briefing: ['Take off from Plan de Vauclair at 1,483 m and fly west up the trough to the Glacier de Vauclair, then back along the valley wall over the Altiport du Pic Blanc at 1,718 m, and home to the grass.',
      'Thin air and high walls: keep speed in hand and turn over the valley floor, never toward the slopes.'],
    aircraft: fixedWing('commuter'), start: runwayStart('plan-de-vauclair'), par: 780,
    objectives: [takeoff(), waypoint('Glacier de Vauclair', -30000, -55000, { agl: 500, radius: 900 }), overhead('pic-blanc', { agl: 350, radius: 600 }), land('plan-de-vauclair')] }),
  mission({ id: 'tour-observatory', kind: 'tour', name: 'Observatory flight', region: 'northern-range', difficulty: 2,
    tagline: 'North from the valley to the Observatoire de Rochenoire and the Northern Pass, in the Vela J8.',
    briefing: ['Start in the air over Lake Azure heading north. Climb into the Northern Range to the Observatoire de Rochenoire on its ridge, cross the Northern Pass at 2,200 m, then descend back down the valley to land at Alpine Field.',
      'The jet climbs fast: ease power back on the descent, and lower the gear and flaps early for runway 36.'],
    aircraft: fixedWing('jet'), start: airStart(0, 3000, 0, 500), par: 600,
    objectives: [waypoint('Observatoire de Rochenoire', 1200, -15900, { agl: 400, radius: 600 }), waypoint('Northern Pass', -300, -12600, { agl: 450, radius: 700 }), land('alpine-field')] }),

  mission({ id: 'tour-calmeterre-by-air', kind: 'tour', name: 'Calmeterre by air', region: 'eastern-lowlands', difficulty: 1,
    tagline: 'The city on the Calme, the oxbow lake and the villages of the plain, from the international airport.',
    briefing: ['Depart Calmeterre International and turn north over the city of Calmeterre on the river. Follow the Calme up to the oxbow of the Lac des Saules, cross the plain east to Les Prés, and return to land on the long runway.',
      'Stay below 1,000 m: the plain is flat and the city is the view.'],
    aircraft: fixedWing('commuter'), start: runwayStart('calmeterre-international'), par: 780, limits: { ceiling: 1000 },
    objectives: [takeoff(), waypoint('Calmeterre', 51200, -6000, { agl: 300, radius: 600 }), waypoint('Lac des Saules', 45200, -20200, { agl: 250, radius: 600 }), waypoint('Les Prés', 60500, -14000, { agl: 250, radius: 600 }), land('calmeterre-international')] }),

  // ---- Races ----------------------------------------------------------------------------------------------------
  mission({ id: 'race-azure-sprint', kind: 'race', name: 'Azure sprint', region: 'central-valley', difficulty: 2,
    tagline: 'Eight low gates down Lake Azure in the Rava R6 racer.',
    briefing: ['Start in the air at the south end of the lake, lined up with gate 1. Eight gates run north up the water, lower and tighter than the training course. Fly each opening front to back, in order; the clock runs on flight time.',
      'The Rava R6 cruises near 230 kt: ease power to make the turns, and never trade height for speed over the water.'],
    aircraft: fixedWing('racer'), start: airStart(-120, 6400, 0, 110), par: 150,
    objectives: gates([[-120, 4800], [160, 3400], [-180, 2000], [140, 600], [-160, -800], [120, -2200], [-120, -3600], [60, -5000]], { agl: 90, width: 120, height: 70, from: { x: -120, z: 6400 } }) }),
  mission({ id: 'race-serein-circuit', kind: 'race', name: 'Serein circuit', region: 'southern-basin', difficulty: 2,
    tagline: 'A ring of eight gates around Lac Serein, flown clockwise over open water.',
    briefing: ['Start in the air west of the lake, lined up with gate 1 on the north shore. The gates ring the lake 3 km from its centre; fly them clockwise, each from the front, and the run ends through gate 8.',
      'Bank early: every leg turns 45° toward the next gate.'],
    aircraft: fixedWing('aerobatic'), start: airStart(-1700, 21400, 30, 130),
    par: 300,
    objectives: gates(Array.from({ length: 8 }, (_, i) => { const a = -Math.PI * 3 / 4 + i * Math.PI / 4; return [Math.round(2400 + Math.cos(a) * 3200), Math.round(25000 + Math.sin(a) * 3200)]; }), { agl: 110, from: { x: -1700, z: 21400 } }) }),
  mission({ id: 'race-calme-river-run', kind: 'race', name: 'Calme river run', region: 'eastern-lowlands', difficulty: 3,
    tagline: 'Seven gates down the Calme floodplain in the Arolla F7, fast and low.',
    briefing: ['Start in the air at the north end of the Calme plain, lined up with gate 1. Seven gates follow the river south across the floodplain toward Calmeterre; the fighter will cover the 36 km in a few minutes.',
      'At 300 kt the gates arrive quickly: set the turn before each one, and do not dive for the opening.'],
    aircraft: aerobatic('fighter'), start: airStart(49500, -22000, 180, 200),
    par: 240,
    objectives: gates([[49500, -18000], [50500, -12000], [49000, -6000], [50500, 0], [49000, 6000], [50500, 12000], [49500, 18000]], { agl: 140, width: 180, height: 100, from: { x: 49500, z: -22000 } }) }),
  mission({ id: 'race-tableland-slalom', kind: 'race', name: 'Tableland slalom', region: 'eastern-plateau', difficulty: 2,
    tagline: 'A slalom across the Orvane Plateau past the buttes of Les Tables.',
    briefing: ['Start in the air over the tableland, lined up with gate 1. Six gates zigzag north past Les Tables; each leg turns about 40°, so roll in as soon as the previous gate is behind you.',
      'The plateau is at 1,000 m: the gates are 170 m above it. Keep the wings level through each opening.'],
    aircraft: fixedWing('warbird'), start: airStart(23500, -2000, 345, 160),
    par: 180,
    objectives: gates([[22500, -4500], [24500, -6500], [22000, -8500], [24500, -10500], [22000, -12500], [23500, -14500]], { agl: 170, from: { x: 23500, z: -2000 } }) }),

  mission({ id: 'race-vauclair-trough', kind: 'race', name: 'Vauclair trough dash', region: 'northern-glaciers', difficulty: 3,
    tagline: 'Seven gates down the glacial trough from below the Pic Blanc to Vauclair, between the valley walls.',
    briefing: ['Start in the air at the head of the Val Vauclair, lined up with gate 1. The gates run east down the trough floor past Plan de Vauclair, descending 400 m to the village; the walls are two kilometres apart and the air is thin.',
      'Hold the valley centreline and let the descent give you speed; never turn toward the walls.'],
    aircraft: fixedWing('racer'), start: airStart(-16500, -50800, 85, 180), par: 200,
    objectives: gates([[-14000, -50600], [-10000, -50200], [-6000, -50600], [-2000, -49800], [2000, -49200], [6000, -48400], [10000, -47600]], { agl: 130, width: 150, height: 85, from: { x: -16500, z: -50800 } }) }),

  // ---- Landing challenges ----------------------------------------------------------------------------------------------
  mission({ id: 'landing-pic-blanc', kind: 'landing', name: 'Altiport du Pic Blanc', region: 'northern-glaciers', difficulty: 3,
    tagline: 'The highest strip in the world: 750 m of asphalt at 1,718 m, walled in on both sides.',
    briefing: ['Begin on a short final for runway 10 in the Brenta B6, gear fixed and full flaps. The strip is short, narrow and high: hold the approach speed exactly, touch down in the first zone and brake hard.',
      'There is no go-around in the glacial trough: commit to the landing.'],
    aircraft: fixedWing('bush'), start: approachStart('pic-blanc'), par: 90,
    objectives: [land('pic-blanc')] }),
  mission({ id: 'landing-col-de-brume', kind: 'landing', name: 'Col de Brume altiport', region: 'western-valley', difficulty: 3,
    tagline: '650 m on a mountain saddle at 1,142 m, with high ground beside the strip.',
    briefing: ['Begin on a short final for runway 11 in the Mira T2. The altiport sits on the saddle of the Col de Brume: the final climbs the valley to a strip only 18 m wide, with the ridges close on either side.',
      'Aim for the first zone and keep straight on the rollout; there is no room to drift.'],
    aircraft: fixedWing('trainer'), start: approachStart('brume-col'), par: 90,
    objectives: [land('brume-col')] }),
  mission({ id: 'landing-col-de-vauclair', kind: 'landing', name: 'Col de Vauclair strip', region: 'northern-range', difficulty: 2,
    tagline: 'A 900 m strip on the floor of the pass through the Divide, at 1,785 m.',
    briefing: ['Begin on a short final for runway 36 in the Veyra U9. The strip lies on the floor of the Col de Vauclair beside the mountain refuge, with the ridges rising both sides of the pass.',
      'Thin air: the ground comes up faster than it looks. Flare early and hold it.'],
    aircraft: fixedWing('utility'), start: approachStart('col-de-vauclair'), par: 90,
    objectives: [land('col-de-vauclair')] }),
  mission({ id: 'landing-over-the-water', kind: 'landing', name: 'Over the water', region: 'southern-coast', difficulty: 2,
    tagline: 'Runway 09 at Aurin Estuary: a regional jet final across 3 km of open sea to a raised delta runway.',
    briefing: ['Begin on a short final for runway 09 in the Orsino R70, gear down and full flaps. The final crosses open water with no visual references until the shore: fly the glide path and the speed.',
      'The runway is raised above the delta; the threshold arrives suddenly after the water.'],
    aircraft: fixedWing('regional'), start: approachStart('aurin-estuary'), par: 90,
    objectives: [land('aurin-estuary')] }),
  mission({ id: 'landing-big-jet-short-shore', kind: 'landing', name: 'Big jet, short shore', region: 'southern-basin', difficulty: 3,
    tagline: 'The Boeing 737-800 onto 1,400 m at Serein Lakeside, with little to spare.',
    briefing: ['Begin on a short final for runway 16 at Serein Lakeside in the 737. The runway is long enough for the airliner, but only just: touch down in the first zone, idle the engines at once and brake all the way.',
      'Both finals come in over open water, then a short stretch of shore.'],
    aircraft: fixedWing('airliner'), start: approachStart('serein-lakeside'), par: 100,
    objectives: [land('serein-lakeside')] }),

  mission({ id: 'landing-farm-strip-ultralight', kind: 'landing', name: 'Farm strip in an ultralight', region: 'western-highlands', difficulty: 1,
    tagline: 'The Sova U1 onto the grass at Sorre Meadow: slow, light and easy to float past the zone.',
    briefing: ['Begin on a short final for runway 02 at Sorre Meadow in the open-frame ultralight. It lands at 50 kt and stops in a few lengths; the trick is not to float: hold the speed, flare low and let it settle.',
      'A gentle first landing challenge on a wide grass strip at 703 m.'],
    aircraft: fixedWing('ultralight'), start: approachStart('sorre-meadow'), par: 90,
    objectives: [land('sorre-meadow')] }),

  // ---- Helicopter rescues --------------------------------------------------------------------------------------------------
  mission({ id: 'rescue-mont-argent', kind: 'rescue', name: 'Mont Argent rescue', region: 'central-valley', difficulty: 2,
    tagline: 'A climber is down on the east face of Mont Argent at 1,780 m. Hover over them, then bring them to Alpine Field.',
    briefing: ['Lift off from Alpine Field and climb west over the lake toward Mont Argent. The casualty is on the mountainside below the summit: hold a steady hover within 40 m of the marker and under 20 m above the slope for 8 seconds to winch them aboard.',
      'Then fly back down to the valley and set down on the Alpine Field apron.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('alpine-field'), par: 540,
    objectives: [waypoint('Mont Argent east face', -4400, -5200, { agl: 150, radius: 500 }), hover('Winch the climber aboard', -5100, -4900, { radius: 40, maxAgl: 20, seconds: 8 }), apron('alpine-field')] }),
  mission({ id: 'rescue-northern-pass', kind: 'rescue', name: 'Refuge at the Northern Pass', region: 'northern-range', difficulty: 2,
    tagline: 'Supplies for the refuge below the Northern Pass: set the helicopter down on the ledge beside it.',
    briefing: ['Lift off from Alpine Field and fly north up the valley into the Northern Range. The refuge ledge lies at 1,700 m below the pass: set down inside the marked circle, stop, then lift off and return to the Alpine Field apron.',
      'A high landing: the helicopter is heavier in thin air, so ease the collective down slowly.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('alpine-field'), par: 660,
    objectives: [waypoint('Valley head', 300, -9500, { agl: 300, radius: 600 }), setdown('Set down at the refuge', -1000, -13000, { radius: 45 }), takeoff('Lift off again'), apron('alpine-field')] }),
  mission({ id: 'rescue-lighthouse-supply', kind: 'rescue', name: 'Lighthouse supply', region: 'southern-basin', difficulty: 2,
    tagline: 'The Sorna H8 flies a month of supplies out to the Phare de Brisa on its island.',
    briefing: ['Lift off from Serein Lakeside and fly south over Lac Serein to Isle Brisa. Set down beside the lighthouse on the north point of the island, then return to the apron at Serein Lakeside.',
      'The island rises steeply behind the lighthouse: approach from over the water.'],
    aircraft: rotorcraft('transport'), start: hoverStart('serein-lakeside'), par: 600,
    objectives: [waypoint('Isle Brisa', -2600, 24500, { agl: 150, radius: 500 }), setdown('Set down at the Phare de Brisa', -2600, 25300, { radius: 50 }), takeoff('Lift off again'), apron('serein-lakeside')] }),
  mission({ id: 'rescue-gorge-extraction', kind: 'rescue', name: 'Gorge extraction', region: 'southern-coast', difficulty: 3,
    tagline: "A kayaker is stranded on the rim of the Gorges d'Aurin. Hover, winch, and return to Aurin Côte.",
    briefing: ["Lift off from Aurin Côte and fly north toward the Divide. The Gorges d'Aurin cut through to the Serein Basin; the casualty is on the western rim at 300 m. Hold a hover within 40 m and under 20 m for 8 seconds.",
      'The Divide rises close behind the rim: watch the terrain warning, and hover facing the sea.'],
    aircraft: rotorcraft('tandem'), start: hoverStart('aurin-cote'), par: 600,
    objectives: [waypoint('Gorge mouth', 300, 40500, { agl: 250, radius: 600 }), hover('Winch the kayaker aboard', -400, 39000, { radius: 40, maxAgl: 20, seconds: 8 }), apron('aurin-cote')] }),
  mission({ id: 'rescue-three-sisters', kind: 'rescue', name: 'Three Sisters tiltrotor', region: 'central-valley', difficulty: 3,
    tagline: 'The Corvara V2 lifts an injured hiker off the Three Sisters and returns to the field.',
    briefing: ['Lift off from Alpine Field and cross the valley east to the Three Sisters. The hiker is on the lower slopes at 1,450 m: hover within 40 m and under 20 m above the ground for 8 seconds, then set down on the Alpine Field apron.',
      'The tiltrotor is fast between the points and delicate in the hover: slow down early.'],
    aircraft: rotorcraft('tiltrotor'), start: hoverStart('alpine-field'), par: 420,
    objectives: [waypoint('Three Sisters foothills', 4800, -2600, { agl: 200, radius: 500 }), hover('Winch the hiker aboard', 5800, -3500, { radius: 40, maxAgl: 20, seconds: 8 }), apron('alpine-field')] }),

  mission({ id: 'rescue-pic-ferrand', kind: 'rescue', name: 'Pic Ferrand airlift', region: 'western-valley', difficulty: 3,
    tagline: 'A shepherd is hurt on the shoulder of the Pic Ferrand at 1,770 m. Hover, winch, and fly them down to Verdance Meadow.',
    briefing: ['Lift off from Verdance Meadow and climb north-west up the Val Verdance toward the Pic Ferrand. The casualty is on the mountain shoulder at 1,770 m: hold a hover within 40 m and under 20 m above the slope for 8 seconds.',
      'High and steep: approach along the slope, not into it, and keep the rotor clear of the hillside.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('verdance-meadow'), par: 600,
    objectives: [waypoint('Upper Val Verdance', -26500, -6500, { agl: 250, radius: 600 }), hover('Winch the shepherd aboard', -28000, -8700, { radius: 40, maxAgl: 20, seconds: 8 }), apron('verdance-meadow')] }),

  // ---- Aerobatic routines -----------------------------------------------------------------------------------------------
  mission({ id: 'aerobatic-silex-routine', kind: 'aerobatic', name: 'Silex routine', region: 'central-valley', difficulty: 3,
    tagline: 'A roll, a loop and a second roll over Lake Azure in the Silex A3, then a landing at Alpine Field.',
    briefing: ['Start in the air at 1,200 m over the lake in manual flight. Fly an aileron roll, a full loop and a second roll, each judged as it happens: a roll passes through inverted and back to level; a loop goes nose up through the vertical, over the top and back to level flight.',
      'Stay above 300 m over the ground throughout, then land at Alpine Field to finish.'],
    aircraft: aerobatic('aerobatic'), start: airStart(0, 4000, 0, 1150), par: 300, limits: { floor: 300 },
    objectives: [figure('Aileron roll', 'roll'), figure('Loop', 'loop'), figure('Second roll', 'roll'), land('alpine-field')] }),
  mission({ id: 'aerobatic-victory-roll', kind: 'aerobatic', name: 'Victory roll', region: 'central-valley', difficulty: 2,
    tagline: 'Take off in the Strale W4, climb to 1,000 m, roll twice over the field and land.',
    briefing: ['Depart Alpine Field on runway 36, climb to 1,000 m over the valley, and fly two aileron rolls: full bank through inverted and back to level each time. Then return and land on runway 36.',
      'The warbird rolls fast: centre the stick as the wings come level, and stay above 300 m over the ground.'],
    aircraft: aerobatic('warbird'), start: runwayStart('alpine-field'), par: 420, limits: { floor: 300 },
    objectives: [takeoff(), altitude('Climb to 1,000 m', 1000), figure('First roll', 'roll'), figure('Second roll', 'roll'), land('alpine-field')] }),
  // ---- The new world: the Western Isles, Les Mille Lacs, La Calotte and the Vérane ---------------------------------------------
  mission({ id: 'cargo-island-hop', kind: 'cargo', name: 'Island hop', region: 'western-isles', difficulty: 2,
    tagline: "Aurin Côte to Île Haute across the Baie de Kervenn: the islands' weekly freight.",
    briefing: ['Depart Aurin Côte and fly west along the coast, then out over the Baie de Kervenn to the Îles de Kervenn. Île Haute is the big island with the paved runway on its plateau; join from over the water and land on runway 11.',
      'The islands stand out of a drowned coast on cliffs: give the shores room on final.'],
    aircraft: fixedWing('commuter'), start: runwayStart('aurin-cote'), par: 780,
    objectives: [takeoff(), waypoint('Baie de Kervenn', -48000, 56000, { agl: 350, radius: 700 }), overhead('ile-haute'), land('ile-haute')] }),
  mission({ id: 'cargo-islet-supplies', kind: 'cargo', name: 'Islet supplies', region: 'western-isles', difficulty: 2,
    tagline: 'Île Haute to the grass strip on the Île aux Phoques, by way of Port-Kervenn on the mainland.',
    briefing: ['Take off from Île Haute and cross the bay east to Port-Kervenn, the harbour village on the mainland shore, then back out to the Île aux Phoques: an islet with 800 m of grass and seals on the rocks below.',
      'The strip is short and the islet small: fly the speed and land in the first third.'],
    aircraft: fixedWing('bush'), start: runwayStart('ile-haute'), par: 720,
    objectives: [takeoff(), waypoint('Port-Kervenn', -29250, 51600, { agl: 300, radius: 600 }), overhead('ile-aux-phoques', { agl: 250, radius: 500 }), land('ile-aux-phoques')] }),
  mission({ id: 'tour-western-isles', kind: 'tour', name: 'The Western Isles', region: 'western-isles', difficulty: 2,
    tagline: 'Round the Îles de Kervenn: the Grande Île, Port-Kervenn and the bay, low over the water.',
    briefing: ['Depart Île Haute and turn west for the Grande Île, the largest of the isles, then east across the bay to Port-Kervenn and back out over the Baie de Kervenn to land at Île Haute.',
      'Stay below 1,000 m: the cliffs, coves and the harbour are the view.'],
    aircraft: fixedWing('utility'), start: runwayStart('ile-haute'), par: 780, limits: { ceiling: 1000 },
    objectives: [takeoff(), waypoint('Grande Île', -59800, 58800, { agl: 350, radius: 600 }), waypoint('Port-Kervenn', -29250, 51600, { agl: 300, radius: 600 }), waypoint('Baie de Kervenn', -48000, 56000, { agl: 250, radius: 600 }), land('ile-haute')] }),
  mission({ id: 'rescue-grande-ile', kind: 'rescue', name: 'Grande Île cliff rescue', region: 'western-isles', difficulty: 2,
    tagline: 'A walker has fallen on the Grande Île cliffs. Hover over the ledge, then bring them to Île Haute.',
    briefing: ['Lift off from Île Haute and cross the sound west to the Grande Île. The casualty is on a ledge above the cliffs: hold a hover within 40 m and under 20 m above it for 8 seconds, with the sea wind off the cliff edge.',
      'Then fly back across the sound and set down on the Île Haute apron.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('ile-haute'), par: 480,
    objectives: [waypoint('Grande Île', -59400, 58600, { agl: 200, radius: 500 }), hover('Winch the walker aboard', -58800, 58900, { radius: 40, maxAgl: 20, seconds: 8 }), apron('ile-haute')] }),
  mission({ id: 'landing-islet-strip', kind: 'landing', name: 'Islet strip', region: 'western-isles', difficulty: 2,
    tagline: '800 m of grass on the Île aux Phoques, sea at both ends.',
    briefing: ['Begin on a short final for runway 10 at the Île aux Phoques in the Brenta B6. The strip runs the length of the islet with water at both ends: there is no undershoot and no overrun.',
      'Hold the speed exactly, touch down in the first zone and brake.'],
    aircraft: fixedWing('bush'), start: approachStart('ile-aux-phoques'), par: 90,
    objectives: [land('ile-aux-phoques')] }),
  mission({ id: 'landing-sea-cliffs', kind: 'landing', name: 'Sea cliffs final', region: 'western-isles', difficulty: 3,
    tagline: 'The 737 onto Île Haute: a final over the cliffs onto 1,400 m on the plateau.',
    briefing: ['Begin on a short final for runway 11 at Île Haute in the Boeing 737-800. The runway sits on the plateau above sea cliffs: the ground rises suddenly under the threshold, and there is little to spare beyond it.',
      'Gear down, full flaps, touch down in the first zone, idle and brake all the way.'],
    aircraft: fixedWing('airliner'), start: approachStart('ile-haute'), par: 100,
    objectives: [land('ile-haute')] }),
  mission({ id: 'tour-mille-lacs', kind: 'tour', name: 'Les Mille Lacs', region: 'lake-district', difficulty: 1,
    tagline: 'The lake district: Lac Profond, the Lac des Pins and Saint-Ours-des-Lacs, from the lakeland field.',
    briefing: ['Depart Mille Lacs and fly west over Lac Profond, the deepest of the lakes, south to the Lac des Pins among the pines, then north to the village of Saint-Ours-des-Lacs and back to land.',
      'Stay below 800 m: the lakes are the view, dozens of them between the hills.'],
    aircraft: fixedWing('canard'), start: runwayStart('mille-lacs'), par: 660, limits: { ceiling: 800 },
    objectives: [takeoff(), waypoint('Lac Profond', 42500, -58500, { agl: 250, radius: 600 }), waypoint('Lac des Pins', 51000, -61500, { agl: 250, radius: 600 }), waypoint('Saint-Ours-des-Lacs', 52500, -48500, { agl: 250, radius: 600 }), land('mille-lacs')] }),
  mission({ id: 'race-lake-district', kind: 'race', name: 'Lake district circuit', region: 'lake-district', difficulty: 2,
    tagline: 'Eight gates in a ring over the lakes of Les Mille Lacs, in the Silex A3.',
    briefing: ['Start in the air north-west of the ring, lined up with gate 1. The gates ring the lakes 3 km from their centre; fly them clockwise, each from the front, and the run ends through gate 8.',
      'Low over water, then over the wooded hills between the lakes: hold your height through the gates.'],
    aircraft: fixedWing('aerobatic'), start: airStart(43000, -60500, 30, 200), par: 300,
    objectives: gates(Array.from({ length: 8 }, (_, i) => { const a = -Math.PI * 3 / 4 + i * Math.PI / 4; return [Math.round(47000 + Math.cos(a) * 3000), Math.round(-57000 + Math.sin(a) * 3000)]; }), { agl: 170, from: { x: 43000, z: -60500 } }) }),
  mission({ id: 'cargo-lakeland-mail', kind: 'cargo', name: 'Lakeland mail', region: 'lake-district', difficulty: 2,
    tagline: 'Calmeterre International north through the Pas des Lacs to the lakeland field.',
    briefing: ['Depart Calmeterre and fly north up the plain to the Pas des Lacs, the gorge that opens into the lake district, then on to Mille Lacs, the paved field among the lakes.',
      'The gorge is narrow: cross it high and descend over the lakes.'],
    aircraft: fixedWing('cityliner'), start: runwayStart('calmeterre-international'), par: 600,
    objectives: [takeoff(), waypoint('Pas des Lacs', 47500, -42800, { agl: 450, radius: 700 }), overhead('mille-lacs'), land('mille-lacs')] }),
  mission({ id: 'tour-ice-cap', kind: 'tour', name: 'Over the ice cap', region: 'ice-cap', difficulty: 3,
    tagline: 'The Strale W4 from the Pic Blanc altiport over the Dôme de la Calotte, the Pointe Noire and the Nunatak de la Vigie.',
    briefing: ['Depart the Altiport du Pic Blanc and climb west onto La Calotte, the ice cap over the north-west corner of the world. Cross the Dôme at 3,500 m, round the Pointe Noire and the Nunatak de la Vigie standing out of the ice, and return to land at Pic Blanc.',
      'Thin air and a short strip at 1,718 m: the warbird has the power for the climb; keep its speed in hand on final.'],
    aircraft: fixedWing('warbird'), start: runwayStart('pic-blanc'), par: 720,
    objectives: [takeoff(), waypoint('Dôme de la Calotte', -55000, -56500, { agl: 500, radius: 800 }), waypoint('Pointe Noire', -60600, -53000, { agl: 400, radius: 700 }), waypoint('Nunatak de la Vigie', -54800, -50800, { agl: 400, radius: 700 }), land('pic-blanc')] }),
  mission({ id: 'rescue-calotte', kind: 'rescue', name: 'Ice cap rescue', region: 'ice-cap', difficulty: 3,
    tagline: 'A ski party is stranded on the ice below the Nunatak de la Vigie. Hover, winch, and fly them to Pic Blanc.',
    briefing: ['Lift off from the Altiport du Pic Blanc and climb west onto the ice cap. The party is on the ice at 2,900 m below the nunatak: hold a hover within 40 m and under 20 m above the ice for 8 seconds.',
      'The highest hover in the world: the helicopter has little power to spare up here, so settle slowly.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('pic-blanc'), par: 660,
    objectives: [waypoint('Onto the ice cap', -45000, -52500, { agl: 300, radius: 700 }), hover('Winch the ski party aboard', -53800, -52100, { radius: 40, maxAgl: 20, seconds: 8 }), apron('pic-blanc')] }),
  mission({ id: 'race-verane-river', kind: 'race', name: 'Vérane river run', region: 'western-valley', difficulty: 2,
    tagline: 'Eight gates down the Vérane from its spring to the Val Verdance floor, in the Rava R6.',
    briefing: ['Start in the air above the spring of the Vérane at the head of the Val Verdance, lined up with gate 1. The gates follow the river down the valley past Verdance Meadow; the water bends and the gates bend with it.',
      'Follow the river, not the valley: each gate sits over the water.'],
    aircraft: fixedWing('racer'), start: airStart(Math.round(riverX(-17000)), -17000, 180, 180),
    par: 170,
    objectives: gates([-15000, -12000, -9000, -6000, -3000, 0, 3000, 6000].map(z => [Math.round(riverX(z)), z]), { agl: 130, width: 130, height: 75, from: { x: Math.round(riverX(-17000)), z: -17000 } }) }),

  // ---- Instrument flights: the airways between the VORs --------------------------------------------------------------------------
  mission({ id: 'ifr-b6-les-lacs', kind: 'ifr', name: 'B6 to Les Lacs', region: 'lake-district', difficulty: 2,
    tagline: 'Calmeterre VOR north on airway B6 to the Les Lacs VOR, then down through cloud to Mille Lacs.',
    briefing: ['You start over the Calmeterre VOR at 1,600 m on course 356. Hold the B6 centreline to the Les Lacs VOR: the chart draws the airway and your cross-track error is on the card; stay at or above the minimum en-route altitude of 5,100 ft.',
      'Mille Lacs lies under an overcast: descend into the cloud at the VOR and break out for the field.'],
    aircraft: fixedWing('commuter'), start: vorStart('CAL', 356, 1600), par: 900, imc: true,
    objectives: [airway('CAL', 'LCS'), overhead('mille-lacs', { agl: 350, radius: 700 }), land('mille-lacs')] }),
  mission({ id: 'ifr-a2-serein', kind: 'ifr', name: 'A2 down to Serein', region: 'southern-basin', difficulty: 2,
    tagline: 'Azure VOR south on A2 to the Serein VOR, and the ILS into Serein Lakeside under a low deck.',
    briefing: ['You start over the Azure VOR at 3,200 m on course 184. Hold the A2 centreline over the Narrows to the Serein VOR at or above 10,300 ft, then turn for the shore runway.',
      'Serein Lakeside is under a 400 ft overcast: fly the ILS for runway 16 and land when you break out.'],
    aircraft: fixedWing('regional'), start: vorStart('AZR', 184, 3200), par: 720, imc: true,
    objectives: [airway('AZR', 'SER'), land('serein-lakeside')] }),
  mission({ id: 'ifr-a1-orvane', kind: 'ifr', name: 'A1 to Orvane', region: 'eastern-plateau', difficulty: 2,
    tagline: 'Azure VOR east on A1 over the Three Sisters to the Orvane VOR, and down to Orvane Regional.',
    briefing: ['You start over the Azure VOR at 4,300 m on course 090 in the 737. The Three Sisters stand under the airway, sharp now: the minimum en-route altitude is 14,000 ft, and the card says when you are below it.',
      'Past the Orvane VOR, descend onto the plateau and land on runway 14.'],
    aircraft: fixedWing('airliner'), start: vorStart('AZR', 90, 4300), par: 720,
    objectives: [airway('AZR', 'ORV'), overhead('orvane-regional', { agl: 400, radius: 800 }), land('orvane-regional')] }),
  mission({ id: 'ifr-b4-kervenn', kind: 'ifr', name: 'B4 over the bay', region: 'western-isles', difficulty: 3,
    tagline: 'Aurin VOR west on B4, 29 miles over the sea to the Kervenn VOR, and an approach into Île Haute in cloud.',
    briefing: ['You start over the Aurin VOR at 4,150 m on course 251. The long leg crosses the Mer d\'Aurin to the Kervenn VOR on the Grande Île shore, the bay\'s sharp walls close either side: hold the centreline at or above 13,400 ft.',
      'Île Haute is under an overcast: descend at the VOR and find the plateau runway on the ILS.'],
    aircraft: fixedWing('regional'), start: vorStart('AUR', 251, 4150), par: 1080, imc: true,
    objectives: [airway('AUR', 'KRV'), overhead('ile-haute', { agl: 350, radius: 700 }), land('ile-haute')] }),
  mission({ id: 'ifr-a2-aurin', kind: 'ifr', name: 'A2 to the coast', region: 'southern-coast', difficulty: 2,
    tagline: 'Serein VOR south on A2 to the Aurin VOR, then the long runway at Aurin Côte.',
    briefing: ['You start over the Serein VOR at 3,700 m on course 158. Hold the A2 centreline over the Gorges d\'Aurin to the Aurin VOR at or above 12,000 ft, then join for runway 10 at Aurin Côte.',
      'The Divide rises close north of the field: descend over the sea.'],
    aircraft: fixedWing('airliner'), start: vorStart('SER', 158, 3700), par: 840,
    objectives: [airway('SER', 'AUR'), land('aurin-cote')] }),
  mission({ id: 'ifr-a2-divide', kind: 'ifr', name: 'A2 over the Divide', region: 'northern-range', difficulty: 3,
    tagline: 'Vauclair VOR south on A2 across the Northern Range to the Azure VOR, at 16,400 ft in the Arolla F7.',
    briefing: ['You start over the Vauclair VOR at 5,000 m on course 191. The airway crosses the Divide, the highest ground in the world: the minimum en-route altitude is 16,400 ft, and the fighter is the aircraft for it.',
      'At the Azure VOR, descend into the valley and land on runway 36 at Alpine Field.'],
    aircraft: fixedWing('fighter'), start: vorStart('VCL', 191, 5000), par: 600,
    objectives: [airway('VCL', 'AZR'), land('alpine-field')] }),
  mission({ id: 'ifr-a1-end-to-end', kind: 'ifr', name: 'A1 end to end', region: 'eastern-lowlands', difficulty: 3,
    tagline: 'The whole of airway A1: Verdance, Brume, Azure and Orvane VORs to Calmeterre, four legs in the 737.',
    briefing: ['You start over the Verdance VOR at 4,100 m on course 129. Four legs: to Brume, to Azure, to Orvane and down the Rampe to the Calmeterre VOR, each with its own course and minimum altitude; the card turns you onto each as the VOR passes.',
      'Then the long runway at Calmeterre International. Forty-eight miles on the needles.'],
    aircraft: fixedWing('airliner'), start: vorStart('VDN', 129, 4100), par: 2400,
    objectives: [airway('VDN', 'BRU'), airway('BRU', 'AZR'), airway('AZR', 'ORV'), airway('ORV', 'CAL'), land('calmeterre-international')] }),

  // ---- Flight school -----------------------------------------------------------------------------------------------------
  mission({ id: 'lesson-1-taxi-and-take-off', kind: 'lesson', lesson: 1, name: 'Taxi and take-off', region: 'central-valley', difficulty: 1,
    tagline: 'Call Ground, taxi to the holding point, call Tower, and climb away from runway 18.',
    briefing: ['You start parked on the Alpine Field apron. Press X to transmit each radio call when the panel offers it: Ground clears you to taxi, and the route is drawn on the ground. Follow it to the holding point and stop short of the runway.',
      'Call Tower when the panel offers the ready call. With the clearance, line up, full power, rotate at 60 kt and climb straight ahead to 600 m.'],
    aircraft: fixedWing('trainer'), start: standStart('alpine-field'), par: 300,
    objectives: [clearance('Call Ground for taxi', 'taxiCleared', 'Press X when the Transmit row appears'), clearance('Taxi to the holding point', 'atHold', 'Follow the chartreuse studs; stop at the yellow bar'), clearance('Get take-off clearance from Tower', 'clearedTakeoff', 'Transmit the ready call; wait if told to hold'), takeoff('Take off'), altitude('Climb to 600 m', 600, 'Full power, 70 kt in the climb')] }),
  mission({ id: 'lesson-2-straight-and-level', kind: 'lesson', lesson: 2, name: 'Straight and level', region: 'central-valley', difficulty: 1,
    tagline: 'Hold your height within 30 m and your heading within 10° for 40 seconds, twice.',
    briefing: ['You start in the air over Lake Azure with flight assist off. Trim for level flight: small corrections with W and S, wings level with A and D. The card shows how far you are from the height and heading you must hold.',
      'The clock restarts whenever you drift out of the band; two steady spells of 40 seconds finish the lesson.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 5000, 0, 500), par: 150,
    objectives: [steady('Hold height and heading, 40 s', { seconds: 40, tip: 'Trim, then tiny corrections' }), steady('Hold again, 40 s', { seconds: 40, tip: 'Look at the horizon, not the gauges' })] }),
  mission({ id: 'lesson-3-turns', kind: 'lesson', lesson: 3, name: 'Turns', region: 'central-valley', difficulty: 1,
    tagline: 'A full turn to the left and one to the right, banked between 15° and 45°, then straight and level.',
    briefing: ['Roll into the turn with A or D and hold the bank with the bank scale between 15° and 45°; a little back pressure keeps the nose up. The turn counts the degrees you go round; two seconds outside the bank band starts it again.',
      'Roll out, then hold straight and level for 20 seconds to finish.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 4000, 0, 500), par: 180,
    objectives: [turn('Turn 360° to the left', 'left', { tip: 'Bank 15–45°, a touch of back pressure' }), turn('Turn 360° to the right', 'right', { tip: 'Roll smoothly through level' }), steady('Straight and level, 20 s', { seconds: 20 })] }),
  mission({ id: 'lesson-4-climb-and-descend', kind: 'lesson', lesson: 4, name: 'Climb and descend', region: 'central-valley', difficulty: 1,
    tagline: 'Climb to 1,200 m, hold it, descend to 800 m, hold it.',
    briefing: ['Power sets the climb: full power and 70 kt takes you up; ease the power back and the nose down to come down at a steady 500 ft/min. Hold each height steady before the next leg.',
      'Keep the speed in the green on the tape all the way.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 3000, 0, 500), par: 300,
    objectives: [altitude('Climb to 1,200 m', 1200, 'Full power, nose up a little'), steady('Hold 1,200 m, 20 s', { seconds: 20 }), descend('Descend to 800 m', 800, 'Power back, nose down a little'), steady('Hold 800 m, 20 s', { seconds: 20 })] }),
  mission({ id: 'lesson-5-the-circuit', kind: 'lesson', lesson: 5, name: 'The circuit', region: 'central-valley', difficulty: 2,
    tagline: 'Take off from runway 36, fly the left-hand circuit through crosswind, downwind and base, and land.',
    briefing: ['Take off and climb straight ahead to 300 m, turn left crosswind, then left again onto downwind, parallel to the runway a kilometre to its west. Abeam the threshold, power back; turn base, then final, and land on runway 36.',
      'The beacons mark each leg. Gear is fixed and flaps help on final: F for the next setting.'],
    aircraft: fixedWing('trainer'), start: runwayStart('alpine-field'), par: 420,
    objectives: [takeoff('Take off'), circuitPoint('Crosswind', 'alpine-field', 2600, -300, 280, 350), circuitPoint('Downwind', 'alpine-field', 600, -1000, 300, 350), circuitPoint('Base', 'alpine-field', -1600, -700, 220, 350), land('alpine-field')] }),
  mission({ id: 'lesson-6-the-radio-arrival', kind: 'lesson', lesson: 6, name: 'The radio arrival', region: 'central-valley', difficulty: 2,
    tagline: 'Inbound from the south: call the tower, report final, get cleared and land.',
    briefing: ['You start 8 km south of Alpine Field at 600 m. When the panel offers the inbound call, transmit it; the tower gives the wind, the runway and the join. Report final when offered, and land only with the clearance.',
      'Landing without one is noticed by the tower and by your instructor.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 6500, 0, 560), par: 300,
    objectives: [clearance('Call inbound', 'calledInbound', 'Press X when the inbound call appears'), clearance('Report final and get landing clearance', 'clearedLand', 'Line up with runway 36 and transmit'), land('alpine-field')] }),
  mission({ id: 'lesson-7-slow-flight', kind: 'lesson', lesson: 7, name: 'Slow flight', region: 'central-valley', difficulty: 2,
    tagline: 'Fly below 55 kt for 30 seconds without stalling, then recover to cruise.',
    briefing: ['Power back and hold the nose up as the speed bleeds off; add power to stop the descent. Below 55 kt the aircraft is mushy and the stall warning is close: keep the wings level with rudder and small aileron.',
      'Thirty seconds slow, then power up, nose down, and hold straight and level at cruise for 20 seconds.'],
    aircraft: fixedWing('trainer'), start: airStart(0, 2000, 0, 900), par: 240, limits: { floor: 250 },
    objectives: [slow('Hold below 55 kt for 30 s', 28.3, 30, 'Power to hold height, nose up to hold speed'), steady('Recover: straight and level, 20 s', { seconds: 20, heading: 15 })] }),
  mission({ id: 'lesson-8-navigation', kind: 'lesson', lesson: 8, name: 'Navigation flight', region: 'southern-basin', difficulty: 2,
    tagline: 'Alpine Field to Serein Lakeside through the Narrows, and a landing on the shore runway.',
    briefing: ['Depart runway 18 and fly south down Lake Azure. The Narrows lead into the Serein Basin; Serein Lakeside is the shore runway ahead. Use the map and the beacon on the chart; the tower there will talk you down.',
      'Pass this and you graduate: a career rating, and every mission in the catalog is yours.'],
    aircraft: fixedWing('trainer'), start: runwayStart('alpine-field', '18'), par: 720,
    objectives: [takeoff('Take off'), waypoint('The Narrows', 100, 11500, { agl: 350, radius: 600 }), overhead('serein-lakeside'), land('serein-lakeside')] }),

  mission({ id: 'lesson-9-crosswind-landing', kind: 'lesson', lesson: 9, name: 'Crosswind landing', region: 'central-valley', difficulty: 2,
    tagline: 'A gusty crosswind on final for runway 36: crab into it, straighten in the flare, and land with the clearance.',
    briefing: ['The wind is set to gusts from the west for this lesson and your own wind returns afterwards. On final the runway slides sideways: turn the nose into the wind until it stops, hold the glide path, and about ten feet up press the rudder to straighten before the wheels touch.',
      'Report final when the panel offers it and land only with the clearance. The wind instrument shows the crosswind component.'],
    aircraft: fixedWing('trainer'), start: approachStart('alpine-field'), par: 120, wind: 'gusts',
    objectives: [clearance('Report final, get cleared', 'clearedLand', 'Transmit the final call'), land('alpine-field')] }),
  mission({ id: 'lesson-10-engine-failure', kind: 'lesson', lesson: 10, name: 'Engine failure', region: 'central-valley', difficulty: 3,
    tagline: 'The engine stops at 900 m over the lake, two kilometres south of the field. Glide to runway 36 and land.',
    briefing: ['The engine has failed as the lesson begins: the master caution sounds and the glide ring on the map shows how far you can reach. Pitch for best glide, about 65 kt, and point at the field; too fast or too slow wastes height.',
      'Turn final high rather than low, flaps once the runway is made, and land. There is no restart.'],
    aircraft: fixedWing('trainer'), start: airStart(900, 1200, 0, 820), par: 200, failures: Object.freeze(['engine']),
    objectives: [land('alpine-field')] }),
  mission({ id: 'lesson-11-imc-approach', kind: 'lesson', lesson: 11, name: 'Instrument approach', region: 'central-valley', difficulty: 3,
    tagline: 'In cloud on the ILS for runway 36, the autopilot flying: monitor it, call final, and land when you break out.',
    briefing: ['You start 20 km out in an overcast at 400 ft with the autopilot coupled to the ILS: the needles show the localizer and glide slope, the glareshield shows APR. Watch the altitude and the needles; the MINIMUMS callout tells you when to look up.',
      'Transmit the final call when offered. Breaking out of cloud, disconnect the autopilot (Z) or let it fly to the flare, and land. The cloud clears when the lesson ends.'],
    aircraft: fixedWing('trainer'), start: imcStart('alpine-field'), par: 480,
    objectives: [clearance('Call final on the ILS', 'clearedLand', 'Transmit when the panel offers it'), land('alpine-field')] }),
  mission({ id: 'lesson-12-hover-school', kind: 'lesson', lesson: 12, name: 'Hover school', region: 'central-valley', difficulty: 2,
    tagline: 'The Laret H4: hold a hover over the apron, hover-taxi to the runway threshold, and set down again.',
    briefing: ['You start in a hover over the Alpine Field apron in the helicopter. Hold it within 30 m and under 12 m for ten seconds: small cyclic inputs, collective for height, pedals (Q and E) to point where you look.',
      'Then hover-taxi to the beacon at the runway threshold, come back, and set down inside the circle on the apron with a slow, steady collective.'],
    aircraft: rotorcraft('helicopter'), start: hoverStart('alpine-field'), par: 300,
    objectives: [apronHover('alpine-field', 'Hold a hover for 10 s'), runwayHover('alpine-field', 'Hover-taxi to the threshold', 60), apronHover('alpine-field', 'Hover over the apron again', { seconds: 6 }), apron('alpine-field', 'Set down on the apron')] }),

  mission({ id: 'aerobatic-interceptor-climb', kind: 'aerobatic', name: 'Interceptor climb', region: 'central-valley', difficulty: 3,
    tagline: 'The Taris F12: a zoom climb to 4,000 m, a loop over the Divide and a return to Alpine Field.',
    briefing: ['Start in the air over the valley at 1,000 m in the interceptor. Light the afterburner and climb to 4,000 m above the peaks, fly a loop in the thin air, then descend and land on runway 36 at Alpine Field.',
      'The F12 lands fast: gear and flaps early, and a long straight final.'],
    aircraft: aerobatic('interceptor'), start: airStart(0, 5000, 0, 950), par: 420, limits: { floor: 300 },
    objectives: [altitude('Climb to 4,000 m', 4000), figure('Loop', 'loop'), land('alpine-field')] }),
  // ---- Emergencies ------------------------------------------------------------------------------------------------
  mission({ id: 'emergency-narrows-engine', kind: 'emergency', name: 'Engine failure over the Narrows', region: 'the-narrows', difficulty: 2,
    tagline: 'The engine quits between two fields: declare, pick the one you can reach, and glide it in.',
    briefing: ['You are at 600 m over the Narrows, southbound for Serein Lakeside with a passenger. Twenty seconds in, the engine stops. Pitch for best glide, declare Mayday on the radio (press X when the call is offered) and ATC will name the nearest field and clear you to land on any runway.',
      'There is no restart. Serein Lakeside lies ahead, Alpine Field behind: a glide ratio decides which, and the radio tells you. Land on the runway, not the lake.'],
    aircraft: fixedWing('trainer'), start: airStart(1200, 7000, 170, 600), par: 240, limits: { time: 600 },
    emergency: emergency('engine', { after: 20, label: 'engine failure', warning: 'The engine has stopped. Pitch for best glide.' }),
    objectives: [mayday(), divert(['serein-lakeside', 'alpine-field'])] }),
  mission({ id: 'emergency-impossible-turn', kind: 'emergency', name: 'The impossible turn', region: 'central-valley', difficulty: 3,
    tagline: 'Engine failure right after take-off from Alpine Field: land ahead or turn back, with the runway behind you.',
    briefing: ['Take off from runway 36 and climb. At 250 m above the field the engine fails. Lower the nose at once, declare Mayday, and decide: the valley ahead, or a tight turn back to the runway you just left. Tower clears you to land on any runway.',
      'Turning back costs height you may not have. Keep the speed up through the turn, and never stretch the glide.'],
    aircraft: fixedWing('trainer'), start: runwayStart('alpine-field', '36'), par: 200, limits: { time: 600 },
    emergency: emergency('engine', { atObjective: 2, label: 'engine failure', warning: 'The engine has failed. Nose down, best glide, and decide.' }),
    objectives: [takeoff(), altitude('Climb to 250 m above the field', 78 + 250, 'Climb straight ahead at the best climb speed'), mayday(), divert(['alpine-field'])] }),
  mission({ id: 'emergency-plateau-electrical', kind: 'emergency', name: 'Lights out over the plateau', region: 'eastern-plateau', difficulty: 2,
    tagline: 'A total electrical failure in the twin: two minutes of battery, then the panel goes dark.',
    briefing: ['Cruising the eastern plateau in the Merla D4 with passengers. Half a minute in, the electrical system fails: the battery carries the radio and the panel for two minutes. Declare Mayday while you still can, and take the vector to the nearest field.',
      'Orvane Regional is the big runway; Brume Col is shorter and higher. Fly the aircraft first, then the radio.'],
    aircraft: fixedWing('twin'), start: airStart(14000, -4000, 120, 900), par: 300, limits: { time: 900 },
    emergency: emergency('electrical', { after: 30, label: 'electrical failure', warning: 'Electrical failure: two minutes of battery.' }),
    objectives: [mayday(), divert(['orvane-regional', 'brume-col'])] }),
  mission({ id: 'emergency-lakes-engine', kind: 'emergency', name: 'Dead stick over the lakes', region: 'lake-district', difficulty: 3,
    tagline: 'The bush plane loses its engine over Les Mille Lacs: one strip within gliding range, and water everywhere else.',
    briefing: ['Low over the lake district in the Brenta B6, sightseeing with two passengers, when the engine seizes. Declare Mayday, find the Mille Lacs strip and arrive with height to spare: there is water under every other line.',
      'The strip is short and the approach is over the lake. Carry a little extra speed and do not stretch the glide.'],
    aircraft: fixedWing('bush'), start: airStart(49500, -52000, 100, 700), par: 240, limits: { time: 600 },
    emergency: emergency('engine', { after: 15, label: 'engine failure', warning: 'The engine has seized. Best glide, and find the strip.' }),
    objectives: [mayday(), divert(['mille-lacs'])] }),
  mission({ id: 'emergency-airliner-flaps', kind: 'emergency', name: 'Flaps jammed at Calmeterre', region: 'eastern-lowlands', difficulty: 3,
    tagline: 'The 737 arrives at Calmeterre with the flaps stuck up: a fast, flat approach onto the long runway.',
    briefing: ['Inbound to Calmeterre International in the airliner with a full cabin. On the descent the flaps jam: declare the emergency, take the vector, and fly a flapless approach onto runway 01, fast and flat, with the full length ahead of you.',
      'Approach speed will be high and the flare long. Touch down in the first third and brake firmly.'],
    aircraft: fixedWing('airliner'), start: airStart(56000, 24000, 355, 1500), par: 300, limits: { time: 900 },
    emergency: emergency('flaps', { after: 20, label: 'flaps jammed', warning: 'The flaps are jammed up. Plan a fast, flat approach.' }),
    objectives: [mayday('Press X: declare the emergency and take the vector'), divert(['calmeterre-international'])] }),
  mission({ id: 'emergency-isles-engine', kind: 'emergency', name: 'Engine failure over the isles', region: 'western-isles', difficulty: 3,
    tagline: 'Between the Western Isles the engine quits: two island strips, one within reach.',
    briefing: ['Island-hopping in the Brenta B6 between Île Haute and Île aux Phoques when the engine stops over the water. Declare Mayday; ATC names the nearer strip. Glide to it with the sea under you all the way.',
      'Île aux Phoques is short and narrow; Île Haute is long. Whichever is named, arrive high and bleed it off over the threshold.'],
    aircraft: fixedWing('bush'), start: airStart(-47000, 54000, 250, 800), par: 240, limits: { time: 600 },
    emergency: emergency('engine', { after: 15, label: 'engine failure', warning: 'The engine has stopped over the sea. Best glide.' }),
    objectives: [mayday(), divert(['ile-haute', 'ile-aux-phoques'])] }),
]);

/** Missions built at run time (the charter board, src/charters.js): looked up by id beside the catalog, never in MISSIONS. */
const REGISTERED = new Map();
export function registerMissions(list) { for (const m of list) REGISTERED.set(m.id, m); return REGISTERED.size; }
export const registeredMissions = () => [...REGISTERED.values()];
export const missionById = id => MISSIONS.find(m => m.id === id) ?? REGISTERED.get(id) ?? null;
/**
 * A charter between two fields: take off, fly the waypoints (`via`: [{ name, x, z, agl? }]) and land. `pay` is the job's
 * own base pay (career.payFor uses it instead of the kind's rate); `charter` carries the job ({ from, to, load, distance }).
 */
export function buildCharter({ id, name, tagline, briefing, from, to, via = [], aircraft, difficulty = 2, par, pay, charter, region: regionId = null }) {
  const a = airportById(from), b = airportById(to);
  if (!a || !b) return null;
  const waypoints = via.map(w => waypoint(w.name, w.x, w.z, { agl: w.agl ?? 500, radius: w.radius ?? 600 }));
  const type = aircraftType(aircraft), spec = type?.flight?.rotorcraft ? rotorcraft(aircraft) : fixedWing(aircraft);
  return mission({ id, kind: 'charter', name, region: regionId ?? a.region, difficulty, tagline, briefing, aircraft: spec, start: runwayStart(from), par, pay, charter, limits: { time: par * 3 },
    objectives: [takeoff(), ...waypoints, land(to)] });
}
/** The missions a random pick (the daily challenge) draws from: never a lesson. */
export const MISSION_POOL = Object.freeze(MISSIONS.filter(m => m.kind !== 'lesson'));

/** The mission to offer after `current`: the next of its kind not yet completed, else the next unflown of any kind, else the next in order. */
export function nextMission(current, progress = {}) {
  const i = MISSIONS.indexOf(current), after = [...MISSIONS.slice(i + 1), ...MISSIONS.slice(0, Math.max(0, i))];
  return after.find(m => m.kind === current.kind && !progress[m.id]) ?? after.find(m => !progress[m.id]) ?? after[0] ?? null;
}
export const missionsOfKind = kind => MISSIONS.filter(m => m.kind === kind);

/** Whether an aircraft type may fly a mission, with a reason when it may not. */
export function missionAvailability(mission, type) {
  const rotor = !!type.flight.rotorcraft, { allowed } = mission.aircraft;
  if (allowed === 'rotorcraft' && !rotor) return { available: false, reason: 'This mission is flown in a helicopter' };
  if (allowed === 'fixed-wing' && rotor) return { available: false, reason: 'This mission needs a fixed-wing aircraft' };
  if (allowed === 'aerobatic' && !type.flight.aerobatic) return { available: false, reason: 'This mission needs an aerobatic aircraft' };
  return { available: true, reason: '' };
}

/** The destination field of a mission's last landing objective, or null. */
export function missionDestination(mission) {
  const last = [...mission.objectives].reverse().find(o => o.kind === 'land' || o.kind === 'divert');
  return last ? airportById(last.kind === 'divert' ? last.airports[0] : last.airport) : null;
}
/** The fields a mission may end at: the landing's, or every candidate of a divert. */
export const missionFields = mission => mission.objectives.flatMap(o => o.kind === 'land' ? [airportById(o.airport)] : o.kind === 'divert' ? o.airports.map(airportById) : []);

/** Straight-line route length in metres through the start and every positioned objective. */
export function missionLength(mission) {
  const start = mission.start, from = start.kind === 'air' ? { x: start.x, z: start.z } : airportById(start.airport);
  let sum = 0, at = from;
  for (const o of mission.objectives) {
    const p = o.kind === 'land' ? airportById(o.airport) : (Number.isFinite(o.x) ? o : null);
    if (!p) continue;
    sum += Math.hypot(p.x - at.x, p.z - at.z); at = p;
  }
  return sum;
}
