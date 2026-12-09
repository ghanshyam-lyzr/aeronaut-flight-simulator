# Built landmarks

Lighthouses, a harbour, a cable car, a gondola, a castle, an abbey and village churches give pilots things to find and fly to by sight.
They are defined in `src/landmarks.js` (pure data, no three.js) and built by `src/landmark-scenery.js`.

| Name | Kind | Where |
| --- | --- | --- |
| Château de Brisa | castle | Summit of Isle Brisa, 200 m above Lac Serein |
| Phare de Brisa | lighthouse | Isle Brisa's north point, facing the Narrows and Serein Lakeside |
| Phare d'Aurin | lighthouse | The shore below Aurin, near the mouth of the Gorges d'Aurin |
| Vieux-Port d'Aurin | harbour | The shore below Aurin, 800 m east of its lighthouse |
| Téléphérique de Vauclair | cable car | Vauclair village, up the trough's south wall to a summit station at 2,330 m |
| Télécabine du Mont Argent | gondola | From the Lake Azure shore near Alpine Field up Mont Argent's shoulder to 1,405 m |
| Abbaye de Verdance | abbey | The floor of Val Verdance, between the valley road and Verdance village |
| Tour de Brume | tower | The ridge above the Col de Brume, 300 m over the saddle |
| Observatoire de Rochenoire | observatory | A Northern Range shoulder at 2,114 m, straight ahead off Alpine Field's runway 36 |
| Phare des Écueils | lighthouse | The southern cliff of Les Écueils, in the Mer d'Aurin |
| Phare de Lisse | lighthouse | The shore below Lisse, where the way into the Fjord de Lisse starts |

- **Lighthouses** have red and white bands, a gallery, a see-through lantern and a keeper's cottage on the landward side.
  Each lamp flashes twice every 6 s (`LIGHT`, `lampLevel`). Neighbouring lighthouses flash out of step with each other.
- **Vieux-Port d'Aurin**: Aurin's harbour (`harbour` and `HARBOUR` in `landmark-scenery.js`).
  - **Breakwaters**: two of them, armoured with tumbled concrete blocks, turning in to leave a staggered mouth. Their heads are lit green (west) and red (east).
  - **The basin**: five timber pontoons with about a hundred moored sailing yachts and motor launches.
  - **The quay**: three warehouses, a harbour master's office under a clock tower, and a yellow gantry crane with its jib out over the water.
  - **Where it stands**: the beach here shelves gently, so the moorings start 140 m out, where the seabed lies at least half a metre under every hull. The tests check every boat.
  - **Cost**: its many colours ride on one vertex-coloured material (`PAINT`), so the whole harbour adds a single draw.
- **Téléphérique de Vauclair**: an aerial tramway (`CABLEWAYS`, `cableRoute`, `cabinPositions` in `landmarks.js`; `cablecar` in `landmark-scenery.js`).
  - **The line**: from a valley station by Vauclair village (1,061 m) to a summit station on the trough wall (2,331 m). It is a single 2.45 km span; the U-shaped wall keeps the sagging cable at least 25 m clear of the slope, so the route needs no pylon. `cableRoute` adds lattice pylons wherever a route would come closer.
  - **The cabins**: two red cabins, one on each of the two track cables, shuttle in opposite directions. A round trip takes 5 minutes; they ease in and out of the stations and pass halfway.
  - **Cost**: the cables are one line draw, and each cabin is one mesh that only moves each frame.
  - Trees keep off both stations.
- **Télécabine du Mont Argent**: a circulating gondola beside Alpine Field (`cable` numbers on its `STRUCTURES` entry, `gondolaPositions`).
  - **The line**: from the Lake Azure shore (47 m) to a shoulder of Mont Argent (1,405 m), 2.7 km long.
  - **Pylons**: steel masts at most 320 m apart (`maxSpan`), with more where the slope bulges. There are 20 in all, and the cable keeps 12 m clear of the ground.
  - **Cabins**: 36 yellow cabins circle continuously at 5 m/s, up one cable and down the other, as one instanced draw.
  - **Trees** keep off a 14 m corridor under every cable line (the cable car's too), as a lift line is cleared.
  - **Shared numbers**: `cableSpec` merges a line's own numbers (station height, sag, clearance, pylon height, gauge) over `CABLE`.
- **Ligne de la Calme**: a 29.6 km railway across the Calmeterre plain (`RAILWAYS`, `railRoute`, `trainDistance` in `landmarks.js`; `railway` in `landmark-scenery.js`).
  - **The route**: from Calmeterre town south past Calmeterre International, west of its approaches, to Saint-Aubry. It crosses the Calme on a 499 m viaduct 74 m above the river, which has cut a gorge into the terraces.
  - **Track**: ballast and two rails. It is laid on the ground and raised where the land falls away faster than 3%, so dips become earth embankments (under 15 m) and the gorge a viaduct of stone piers. The terrain can't be cut, so the track climbs with the land.
  - **Stations**: one at each end, a platform and a station house.
  - **The train**: a red power car and four green coaches, one instanced draw. It shuttles between the stations at 32 m/s, easing in and out and waiting 40 s at each.
  - **Keeping clear**: farmsteads, hedgerows and groves treat the track as a road (`nearRoad`), and forest trees keep off it (`LANDMARK_DISCS`).
  - **The map**: the chart draws it as a dark line broken by pale dashes, from 80 km.
- **Ligne de la Côte**: the second railway, 23.2 km along the Aurin coast. It reuses `railRoute`, the stations and the train.
  - **The route**: from Aurin Côte airport, routed north of runway 28's approach funnel, along the coastal plain behind Aurin, and over the mouth of the Gorges d'Aurin to the west coast (Aurin-Ouest).
  - **The viaduct**: 2.06 km over the gorge mouth, up to 69 m high, descending at 3% from each bank toward the middle.
  - **The train**: a blue power car and cream coaches. Every line's train shares one instanced draw, each in its line's `livery`.
- **Ligne de Verdance**: a 28.8 km mountain railway in the core world.
  - **The route**: from Verdance village down Val Verdance and the Lower Verdance, through the Serein Gap to Port Serein on Lac Serein, with a halt at Basse-Verdance.
  - **The grade**: the valley falls over 5% for kilometres, so the line takes its own steeper grade (`grade: .06`), as the steepest Alpine adhesion railways do. Every line must stay at 7% or less. That leaves one short viaduct (438 m, 17 m high).
  - **The train**: yellow and dark red.
  - **Clearances**: it stays west of Verdance Meadow's funnels and clear of every village. It crosses no road.
- **Halts and timetables**: each line now has intermediate halts. The Calme line has Calmeterre-Aéroport, 1.6 km west of the airport's runway; the Côte line has Aurin.
  - **The timetable** (`timetable` in `landmarks.js`): the train waits 40 s at each terminus and 25 s at each halt, easing out of and into every stop, on the way out and on the way back.
  - **Stops**: each stop is where the front of the train stands. That is a train's length (`RAIL.train`, 110 m) out from the first station and half a train past each halt, so the whole train stands beside its platform. Before this, the cars bunched up at the start of the line while the train waited there.
  - **Stations**: every stop gets a platform and a station house beside where the train stands. The chart marks every station with a small pale square on the line.
- **Abbaye de Verdance** (`abbey` in `landmark-scenery.js`): a walled abbey on the valley floor.
  - **The church**: it faces east, with a west tower under a slate spire, transepts and a rounded apse.
  - **The cloister**: a lawned garth south of the nave, closed by three tiled ranges and a lean-to walk along the nave.
  - **The precinct**: a 150 × 120 m wall with a gate on the west.
  - **Clearances**: trees, hamlets, farms and orchards keep off its grounds (`radius` 95).
  - **The chart** marks it with a cross.
- **Tour de Brume** (`tower`): the broken keep of a watchtower, its four walls snapped off at different heights, with a stub of curtain wall and tumbled blocks. It stands on the ridge 2 km south-west of the Col de Brume field and 1.4 km off its approach line.
- **Observatoire de Rochenoire** (`observatory`): a white building on a stone plinth with two silver domes (their own metallic material) and a mast. It stands on a flat shoulder of the Northern Range 14 km north of Alpine Field, the first landmark ahead when you depart runway 36.
- **Siting**: both were found by probing for flat ground (under 7 m of relief within 20 m) that the land falls away from, clear of roads, landmarks, villages and airport protected areas.
- **The chart** marks them with a broken keep and a dome.
- **Churches**: each village gets a nave and a tower with a slate spire, up to 48 m high. The site is the flat, dry ground nearest the village centre (`churchSites`).
  - 24 of the 26 villages have one. The village beside Alpine Field and the one on the steep slope above Lake Azure have no ground that qualifies.
  - Villages beyond the Divide use grey stone; the valleys use limewash.
  - No house is built within 40 m of a church.
- **Clearances**: every landmark stays out of each airport's and surveyed site's protected area (`inProtectedArea`). Trees and houses are kept off the landmarks. Trees and houses that are left out still draw from the random sequence, so all other scenery stays exactly where it was.
- **Collisions**: like houses and hangars, landmarks are scenery and not obstacles in the flight model. That is why they stay low.
- **Map**: the navigation map names the lighthouses and the castle at spans of 20 km and under.
- **WebAssembly**: nothing here changes the ground, and these files are not among the engine's inputs. No rebuild is needed.
- **Cost**: static parts are merged by material and churches are instanced, so the whole set is about a dozen draws.

## Bridges

Where a road meets water, a bridge carries it from bank to bank (`roadBridges` and `buildBridges` in `src/world.js`).

- **Where a bridge goes**: wherever a road runs over ground at or below 14 m, dips into water somewhere along the way, and reaches dry ground again on the far side.
- **Deck**: 10 m wide with parapets and a road surface. It starts at the road's height on each bank and arches gently. Its middle clears the water by 6 m, rising to 24 m on the longest span.
- **Piers**: concrete, every 45 m, or every 70 m on spans over 1 km. They stand only where the ground is well below the deck.
- **Bridges today**:
  - the west road along Lake Azure, 0.8 km
  - the Serein south shore across the Gorges d'Aurin entrance, 1.9 km
  - the Aurin coast road across the gorge mouth, 3.6 km
- **Road ribbons**: they stop at each bank, so no road lies flat on the water any more. The road vertices are unchanged; only the segments a bridge replaces are no longer drawn. `scripts/audit-road-terrain.js` reads the mesh named `roads`.
- **Cost**: the decks are two merged draws and the piers one instanced draw.

![Viaduct across the Gorges d'Aurin mouth](landmarks/gorges-d-aurin-viaduct.png)
![The viaduct up close](landmarks/viaduc-d-aurin.png)

## Pictures

![Tour de Brume](landmarks/tour-de-brume.png)
![Observatoire de Rochenoire](landmarks/observatoire-de-rochenoire.png)

![The Abbaye de Verdance](landmarks/abbaye-de-verdance.png)

![The Ligne de Verdance's train in the Lower Verdance](landmarks/ligne-de-verdance.png)

![The coast train standing at Aurin](landmarks/aurin-halt.png)

![The Ligne de la Côte's viaduct over the mouth of the Gorges d'Aurin](landmarks/ligne-de-la-cote-viaduct.png)

![The Ligne de la Calme's viaduct over the Calme](landmarks/ligne-de-la-calme-viaduct.png)
![The train on the plain](landmarks/ligne-de-la-calme-train.png)

![The Mont Argent gondola from the valley](landmarks/telecabine-mont-argent.png)
![A pylon and cabins](landmarks/telecabine-pylon.png)

![The cable car's cabins passing halfway](landmarks/telepherique-passing.png)
![A cabin over Val Vauclair](landmarks/telepherique-cabin.png)

![Vieux-Port d'Aurin](landmarks/vieux-port-d-aurin.png)
![Moorings in the Vieux-Port](landmarks/vieux-port-moorings.png)

![Château de Brisa](landmarks/chateau-de-brisa.png)
![Phare d'Aurin](landmarks/phare-d-aurin.png)
![A village church above Lake Azure](landmarks/village-church.png)

Tests: `tests/landmarks.test.js`, `tests/bridges.test.js`.
