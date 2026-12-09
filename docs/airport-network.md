# Airport network: nine fields

Adds eight fictional fields to Alpine Field, all landable, graded into the terrain and rendered procedurally: four in the original 70 km world and, since the world grew to 140.8 km (docs/world-scale.md), one in each of four outer regions beyond the Divide. Alpine Field, `AIRFIELD`, `world.airport` and every default (runway start, landing mission, map) are unchanged. Aircraft handling, water styling, the camera near plane and the fleet are untouched; no dependencies or external data were added.

| id | Ident | Name | Region | Kind | Centre (x, z) | Elevation | Runways (heading) | Length × width | Surface |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `alpine-field` | QAAF | Alpine Field | central-valley | valley | 900, −1800 | 78 m | 36 / 18 (000° / 180°) | 1,100 × 53 m | asphalt, lit |
| `orvane-regional` | QAOR | Orvane Regional | eastern-plateau | regional | 21000, −2000 | 1,058 m | 14 / 32 (138° / 318°) | 2,600 × 45 m | asphalt, lit |
| `verdance-meadow` | QAVM | Verdance Meadow | western-valley | grass | −23900, −3100 | 440 m | 35 / 17 (352° / 172°) | 900 × 30 m | grass |
| `serein-lakeside` | QASL | Serein Lakeside | southern-basin | lakeside | 1390, 15540 | 42 m | 16 / 34 (162° / 342°) | 1,400 × 30 m | asphalt, lit |
| `brume-col` | QACB | Col de Brume | western-valley (on the col) | mountain | −11350, 2350 | 1,142 m | 11 / 29 (106° / 286°) | 650 × 18 m | asphalt |
| `calmeterre-international` | QACI | Calmeterre International | eastern-lowlands | international | 58000, 4500 | 110 m | 01 / 19 (005° / 185°) | 3,200 × 45 m | asphalt, lit |
| `aurin-estuary` | QAAE | Aurin Estuary | southern-coast | coastal | 34000, 55750 | 38 m | 09 / 27 (090° / 270°) | 1,800 × 30 m | asphalt, lit |
| `aurin-cote` | QAAC | Aurin Côte | southern-coast | commercial | 11000, 44000 | 53 m | 10 / 28 (100° / 280°) | 3,000 × 45 m | asphalt, lit |
| `col-de-vauclair` | QACV | Col de Vauclair | northern-range | pass | 100, -34700 | 1,785 m | 36 / 18 (000° / 180°) | 900 × 20 m | asphalt |
| `plan-de-vauclair` | QAPV | Plan de Vauclair | northern-glaciers | alpage | -4000, -50000 | 1,483 m | 10 / 28 (095° / 275°) | 1,200 × 30 m | grass |
| `sorre-meadow` | QASM | Sorre Meadow | western-highlands | farm | −49000, 23000 | 703 m | 02 / 20 (020° / 200°) | 900 × 30 m | grass |
| `pic-blanc` | QAPB | Altiport du Pic Blanc | northern-glaciers | altiport | −19500, −51750 | 1,718 m | 10 / 28 (100° / 280°) | 750 × 20 m | asphalt |

Runway numbers are the true headings in tens of degrees (the world has no magnetic variation). Orvane's 14/32 and the col's 11/29 run well off north/south; Serein's 16/34 sits 18° off it.

- **Orvane Regional**: open tableland, both finals over flat plateau; terminal with glazed front, control tower, two arched hangars, a large apron with two taxiways; threshold bars, numbers, centreline, edge lines, aiming points and touchdown-zone pairs; edge lights.
- **Verdance Meadow**: mown olive strip with two lighter mown lanes, white edge and threshold boards, gravel apron, timber clubhouse and hangar under slate gables. Finals follow the valley floor; the valley road passes ~600 m east and is not cut.
- **Serein Lakeside**: the shore where the Narrows open into Lac Serein, ~600 m from the water. Both finals cross open water (runway 16 from ~1.2 km out, runway 34 from ~2 km), then a short stretch of shore. Pale terminal and small tower, arched hangar, concrete apron, full paint, lights.
- **Col de Brume**: a short altiport on the 1,140 m saddle of the Col de Brume route, approached up either valley (the ground falls away beyond both ends). Stone hut and hangar under steep roofs, gravel apron, numbers, threshold bars, edge lines. High ground rises ~500 m north of the strip.
- **Calmeterre International**: the longest runway in the network, on the Calmeterre floodplain east of the Calme (the surveyed site, docs/world-scale.md). Both finals cross open farmland; a 40 m terrace rises ~1 km east. A 300 m glazed terminal with two piers, a 50 m control tower, two cargo sheds and three arched hangars on a concrete apron with three taxiways; full paint with touchdown-zone pairs; edge lights. Takes every aircraft in the fleet with margin.
- **Aurin Estuary**: a raised runway on the Calme delta at the east end of the Mer d'Aurin, filled up to 38 m. Runway 09's final is open sea from 1 km out to beyond 6 km; runway 27's crosses the Calme's mouth ~1.6 km out, then the delta terraces. Whitewashed terminal and tower, an arched hangar, a red-and-white beacon mast by the shore threshold, concrete apron, full paint, lights.
- **Sorre Meadow**: a grass farm strip among the fields of the Plaine de Sorre on the Cendre tableland (the surveyed site). Mown lanes and white boards as at Verdance, a gravel apron, a red barn, a stone silo and an open timber hangar. Open tableland both ways; Puy de Sorre stands 10 km north-north-east.
- **Altiport du Pic Blanc**: the highest field, 1,718 m on the floor of the Vauclair trough below the Glacier de Vauclair and Pic Blanc. The walls rise ~1,400 m within 2–3 km either side, so both approaches run along the trough: runway 10 down from the glacier, runway 28 up the valley from Vauclair. Timber chalet on a stone base and a small hangar under snow-covered roofs, gravel apron, numbers, threshold bars and edge lines.

Every field has a windsock opposite its apron by the primary threshold; all socks show the same wind as Alpine Field's.

The outer fields are far apart: Calmeterre is 37 km from Orvane, the nearest other field. Calmeterre and Sorre use the numbers surveyed for them in `AIRPORT_SITES`; the estuary and the altiport are new sites, chosen because the surveyed Aurin sites sit beside the coast rather than facing the sea and Plan de Vauclair is 1,200 m long and lower.

## Aircraft suitability

`RUNWAY_NEEDS[aircraftId]` gives each fleet aircraft's minimum runway `length`, `width` and allowed `surfaces`. Lengths are at least 1.5× the takeoff roll the flight model produces (tested). `suitability(airport, id)` returns `{ rating, reason }`: `recommended` (length ≥ 1.5 × need), `suitable` (fits with little margin) or `unsuitable` (too short, too narrow or a paved-only aircraft on grass). Helicopters are recommended everywhere.

| Field | Recommended | Suitable (little margin) | Unsuitable |
| --- | --- | --- | --- |
| Alpine Field | rotorcraft, bush, biplane, motorglider, trainer, utility, canard, aerobatic, commuter, cityliner, jet | regional, fighter, cargo, airliner (737), widebody | — |
| Orvane Regional | all 17 aircraft | — | — |
| Verdance Meadow | rotorcraft, bush, biplane, motorglider, trainer, utility, aerobatic | commuter | canard, cityliner, jet, regional, fighter, cargo, airliner, widebody |
| Serein Lakeside | rotorcraft, bush, biplane, motorglider, trainer, utility, canard, aerobatic, commuter, cityliner, jet, regional, fighter | cargo, airliner | widebody (needs 45 m width) |
| Col de Brume | rotorcraft, bush, biplane, motorglider, trainer, utility, canard, aerobatic | — | commuter, cityliner, jet, regional, fighter, cargo, airliner, widebody |
| Calmeterre International | all aircraft | — | — |
| Aurin Estuary | every aircraft except the widebody, airliner (737) included | — | widebody (needs 45 m width) |
| Sorre Meadow | rotorcraft, ultralight, bush, biplane, motorglider, trainer, utility, push-pull, aerobatic | commuter | canard, racer, cityliner, jet, regional, fighter, interceptor, cargo, airliner, widebody |
| Altiport du Pic Blanc | rotorcraft, ultralight, bush, biplane, motorglider, trainer, utility, push-pull, canard, aerobatic, racer | commuter | cityliner, jet, regional, fighter, interceptor, cargo, airliner, widebody |

Each field also carries a one-line `caution` (elevation, grass, short and narrow) for selection and mission UI. Density altitude is not modelled by the flight model, so Orvane and the col fly like sea level; the caution text says what a pilot should expect, not what the model enforces.

## Registry API: `src/airports.js` (pure data, no three.js)

- `AIRPORTS[]`: frozen, in the order above. Each field: `{ id, ident, name, kind, region, x, z, elevation, heading, runway, reciprocal, runways, runwayLength, runwayWidth, surface, lit, apron, summary, caution }`. `heading` is radians clockwise from north for the primary runway (`runway`), exactly `AIRFIELD`'s convention, so `runwayCoordinates(position, field)` / `runwayPoint(along, cross, field)` from `airfield.js` and `new LandingMission(field)` work on any field. `runways` is `[{ designator, heading, threshold: { x, z } }]` for both ends. `apron` is `{ along: [a0, a1], cross: [c0, c1] }` in runway-local metres (along from the primary threshold, cross right of the centreline).
- `ALPINE_FIELD`: the registry entry for Alpine Field; it has every `AIRFIELD` value (`AIRFIELD` itself is unchanged and still the default everywhere) plus the metadata above and `grading: 'legacy'`.
- `airportById(id)`, `designator(heading)`.
- `runwayDirection(field, designator)`: the same field landing the other way (heading, `runway`/`reciprocal`, `runways` and `apron` flipped), e.g. `new LandingMission(runwayDirection(airportById('orvane-regional'), '32'))`. Throws for a runway the field does not have.
- `footprint(field)`, `localCoordinates(field, x, z)`, `inProtectedArea(field, x, z)` (footprint + 120 m, plus a 1.5 km approach funnel at each end, kept free of trees and houses).
- `GRADING`, `gradingBox(field)`, `GRADED_AIRPORTS`: how terrain.js grades every field but Alpine Field.
- `RUNWAY_NEEDS`, `suitability(field, aircraftId)`, `aircraftFor(field, ids?)` → `{ recommended, suitable, unsuitable }` id lists.

## Runtime API

- `createWorld()` still returns `airport` (Alpine Field, now `{ ...ALPINE_FIELD, position, windsock }`) and adds `airports`: every field in registry order as `{ ...field, position: Vector3(x, elevation, z), windsock }`.
- (Superseded by docs/airport-selection.md: the Explore picker now owns the selection.) Before airport selection, `main.js` read `?airport=<id>&runway=<nn>` for the field the Runway start uses (default: Alpine Field 36, unchanged), and `&start=runway` or `&start=approach` begins there. The approach start places the aircraft as the landing mission does (1.1 km final, 3° path, landing configuration) but runs no mission. `window.aeronaut` gains `airports()`, `runwayStart(id?, runway?)` and `approachStart(id?, runway?)`. The selection thread can replace the query handling; `runwayStart(field)` and `approachStart(field)` take any registry field or `runwayDirection` result.

## Terrain

The eight new fields are graded in runway-local coordinates at the end of `groundHeight` and of its GLSL twin (generated from the same `GRADED_AIRPORTS` numbers): flat over the footprint plus a 250 m margin, then a smoothstep back to natural ground over 700 m along the centreline and 300 m to the sides. The margin covers the terrain mesh: at index steps 1 and 2 (84.6 m and 169 m between vertices, the near detail on every quality) the rendered triangles lie exactly flat under each runway and apron; at step 4 (beyond 7.5–22 km) they stay within 1.3 m. Paved and grass surfaces sit 0.48–0.93 m above the graded ground, exactly as Alpine Field's runway does, so gear clearances are the same on every field. Alpine Field's original ellipse is untouched.

Grading changes: Orvane cuts ≤ 21 m and fills ≤ 35 m; Verdance ≤ 5 / 16 m; Serein ≤ 17 / 26 m (filling a little shore beside the runway, which the lake shader follows); the col cuts ≤ 34 m into its north wall, where the steepest graded bank is 0.79 (38°) against a natural 0.48, ~550 m beside the centreline and not under either final. Outer fields: Calmeterre cuts ≤ 4.5 m and fills ≤ 3.5 m; Sorre ≤ 2.3 / 1.8 m; the altiport ≤ 9.9 / 6.8 m; the estuary fills ≤ 23.5 m to raise the delta clear of the sea, easing back to the shore along runway 09's centreline. The steepest graded bank around any outer field is 0.13 (7°).

## Tests: `tests/airport-network.test.js` (in `npm test`)

Registry shape and truthful runway numbers; Alpine Field compatibility (`AIRFIELD` values, defaults, legacy grading); rotated runway coordinates for every field in both directions; flat grading in the collider, the GLSL twin and the simulated terrain mesh at steps 1/2/4, with dry ground; 3° approach clearance (15 m from 300 m out) and no walls on all eighteen finals; graded banks under 40°; protected areas and villages; suitability checked against measured takeoff rolls; and, on every new field in both directions, a full-power runway departure and a full landing-mission landing with the landing tests' feedback pilot, plus the 737 and widebody departing Orvane and Calmeterre in the first half of the runway in both directions. A separate test gives each outer region its own field and kind and checks their character: Calmeterre the longest runway, at least 2.5 km of sea under runway 09's final at the estuary, Sorre on grass, the altiport the highest and shortest. Their suitability lists are pinned in the suitability test.

## Aurin Côte

The coast's jet airport, built on the site surveyed in `AIRPORT_SITES` (docs/world-scale.md).

- **The field**: 3,000 × 45 m, graded at 53 m into the coastal plain east of Aurin. Cut and fill stay under 10 m.
- **Buildings** (kind `commercial`): a white terminal under a glazed clerestory with four gate piers, a slender tower with a round cab, a cargo hall and two hangars. They stand on the landward (north) side.
- **Approaches**: both run over the coastal plain. The Divide rises 6–8 km north, so circle over the sea to the south.
- **Aircraft**: every aircraft suits it, the widebody included.
- **Tests**: `tests/airport-network.test.js` runs its grading, approach clearance and landing missions both ways like every field, plus airliner and widebody departures both ways.

## Col de Vauclair

The Northern Range's first field, and the highest in the network.
- **The strip**: 900 × 20 m at 1,785 m, on the floor of the Col de Vauclair, the pass through the Divide between the Alpine Valley and the Vauclair Glaciers. A mountain refuge with a flag and a small hangar stand under snow-laden roofs (kind `pass`).
- **Approaches**: both are along the pass. To the north the floor runs level toward Val Vauclair. To the south it falls away past eroded hollows to the inner face of the Divide, which sits more than 2 km beyond the threshold so finals have no wall.
- **Aircraft**: at 20 m wide it takes light and short-field aircraft, not the jets.
- **Highest field**: Pic Blanc stays the shortest and narrowest high strip, but the col is now the highest field.

![Col de Vauclair from the south](airfields/col-de-vauclair-approach.png)
![The refuge and hangar](airfields/col-de-vauclair-refuge.png)

## Plan de Vauclair

A grass strip on the summer pastures of the Val Vauclair floor, on the site surveyed for it (`AIRPORT_SITES` id `plan-de-vauclair`, renamed from `vauclair-altiport` so the field shares its site's id).
- **The strip**: 1,200 × 30 m of mown grass at 1,483 m.
- **Buildings** (kind `alpage`): a herders' chalet on a stone ground floor, a long timber barn and hay racks. They stand on the north side, toward the middle of the trough, so the grading keeps clear of the steep south wall.
- **Approaches**: along the valley only.
- **Aircraft**: being grass, it takes the light aircraft, turboprops and transports that fly from grass.

![Plan de Vauclair](airfields/plan-de-vauclair.png)

