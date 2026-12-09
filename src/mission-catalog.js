// The mission catalog: every scored mission in the world, as pure data. Cargo runs between airfields, sightseeing
// tours past landmarks, races through gates, landing challenges on the hardest strips, helicopter rescues and
// aerobatic routines. Metres; +x east, +z south; headings in radians clockwise from north, as for runways.
// Heights are computed from the terrain function at build time, so a waypoint or gate always sits a known
// height above the ground beneath it. No DOM, clock, rendering or persistence (src/mission.js runs them).
import { surfaceHeight } from './terrain.js';
import { airportById } from './airports.js';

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
const altitude = (name, above) => ({ kind: 'altitude', name, above });
const figure = (name, figureId) => ({ kind: 'figure', name, figure: figureId });

const runwayStart = (airport, runway = null) => ({ kind: 'runway', airport, runway });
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
  mission({ id: 'aerobatic-interceptor-climb', kind: 'aerobatic', name: 'Interceptor climb', region: 'central-valley', difficulty: 3,
    tagline: 'The Taris F12: a zoom climb to 4,000 m, a loop over the Divide and a return to Alpine Field.',
    briefing: ['Start in the air over the valley at 1,000 m in the interceptor. Light the afterburner and climb to 4,000 m above the peaks, fly a loop in the thin air, then descend and land on runway 36 at Alpine Field.',
      'The F12 lands fast: gear and flaps early, and a long straight final.'],
    aircraft: aerobatic('interceptor'), start: airStart(0, 5000, 0, 950), par: 420, limits: { floor: 300 },
    objectives: [altitude('Climb to 4,000 m', 4000), figure('Loop', 'loop'), land('alpine-field')] }),
]);

export const missionById = id => MISSIONS.find(m => m.id === id);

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
  const last = [...mission.objectives].reverse().find(o => o.kind === 'land');
  return last ? airportById(last.airport) : null;
}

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
