# Calmeterre, a real city

Calmeterre was a village of 70 boxes on the Calme's terrace. It is now a city of some 25,000 buildings that reads as one from the first glance: a cluster of fifty towers (the tallest 126 m) round the railway station, perimeter blocks of flats about them, terraces of houses beyond, and detached houses thinning out into the farmland; an old town of ring lanes round a Gothic cathedral on the lower terrace at the lip of the gorge; a park, tree-lined boulevards, an oval stadium by the river bend and an industrial estate of sheds, chimneys and tanks on the terrace across it.

| Before | After |
| --- | --- |
| ![](calmeterre-city/before-overview.jpg) | ![](calmeterre-city/after-overview.jpg) |
| ![](calmeterre-city/before-downtown.jpg) | ![](calmeterre-city/after-downtown.jpg) |

![The old town and the cathedral](calmeterre-city/after-old-town.jpg)
![The skyline from the south](calmeterre-city/after-skyline.jpg)

## Where it stands

The Calme runs here in a cut about 100 m deep (water at 10 m, the terraces at 110, 135 and 165 m), so the city stands on the terraces and the gorge bounds it to the west and south:

- **Downtown** on the 135 m terrace: a grid of avenues (north–south, 112 m apart, every fourth one a 28 m boulevard with a row of trees down its middle) and streets (east–west, 92 m apart). Blocks are built by district, by their wobbled distance from the centre at (52200, −6300): within 650 m a tower on a podium or four office buildings; to 1,450 m perimeter blocks of flats, five to eight storeys; to 2,150 m terraces of three and four storeys under gable roofs; to 3,300 m detached houses in gardens, at odds that fall off with distance so the suburbs fade into the fields. The lowland road through downtown is kept as a diagonal avenue, and the traffic keeps running on it.
- **The old town** on the 110 m terrace at (50720, −6350): three jittered ring lanes and seven radial lanes round a 120 × 90 m square, lined shoulder to shoulder with narrow three- and four-storey houses under terracotta roofs. The village church gives way to the **Cathédrale de Calmeterre**: nave and aisles, a transept, an apse, two west towers with spires to 72 m and a flèche over the crossing.
- **Gare de Calmeterre** where the Ligne de la Calme starts: a hall along the first 110 m of track under a glazed barrel roof, a clock tower and a square.
- **Parc de la Terrasse**, 260 trees round open lawns; **Stade de la Calme**, an oval bowl of blue seats under a roof ring on columns with four floodlight masts; and the industrial estate across the river bend.

## How it is drawn

`src/city.js` is pure data and arithmetic (no three.js): `CITY`, `district(x, z)`, `urban(x, z)`, `inCity(x, z)` and `cityPlan(blocked)`, which lays out every building, street, tree and square from hashes, the same on every call. `blocked(x, z)` names ground that is taken (the roads, the railway's corridor, the airports), and a building keeps its whole footprint off it; the station, the park, the stadium and the cathedral square are kept open. Every building stands on dry ground no steeper than a few metres corner to corner, its footing 1.5 m under the lowest corner.

`src/city-scenery.js` draws the plan in about twenty draws. Every building is an instanced unit box; a per-instance `facade` attribute (bays along x, floors, bays along z) scales the box's uvs so one 64-pixel window tile repeats once per window on every wall, however the box is scaled. Three tiles: a punched window in a rendered wall (tinted per building), a curtain-wall bay with its spandrel and mullions for half the towers, and corrugated cladding for the sheds. Gable roofs, flat roof slabs, the towers' plant rooms, chimneys and tanks are instanced too; the streets are ribbons over a wider pavement ribbon, the old town's lanes in setts; the cathedral, station and stadium are merged by material. The park's and boulevards' trees are a forest stand, so they thin with the quality preset like the woods.

`world.js` keeps the countryside out with `inCity`: the outer forest, hedgerows, groves, orchards, farmsteads, hamlets and the village's own houses and streets all stop at the city's edge, and `landmarks.js` builds no church for a village the city has grown over. Buildings are scenery, like the villages' houses: not obstacles in the flight model.

`window.aeronaut.place(x, y, z, heading, speed)` puts the aircraft in the air at a point and pauses, for screenshots like these.

## Milestone 2: the bridge, the promenade, the mast and the ground

| Before | After |
| --- | --- |
| ![](calmeterre-city/before-bridge.jpg) | ![](calmeterre-city/after-bridge.jpg) |
| ![](calmeterre-city/before-approach.jpg) | ![](calmeterre-city/after-approach.jpg) |

![The promenade along the gorge rim, the old town behind it](calmeterre-city/after-promenade.jpg)

- **Pont de la Calme**: a cable-stayed bridge over the gorge south of downtown, its 590 m deck 103 m up on two H-shaped pylons standing on the gorge's slopes, 72 m over the deck, with fans of 56 stays; ramps run from each deck end to a grid junction on either bank (`CITY.bridge.approaches`), following the ground where it rises and carried over it where it falls, and on to the nearest built street. Nothing is built within 14 m of a ramp.
- **Promenade de la Falaise**: paving 14 m in from the gorge's rim (the last ground still 104 m up, walking west from the town, smoothed), a stone balustrade on the gorge side, plane trees on the town side, gardens of scattered trees between it and the old town, and three lanes into the old town, which now stands on the 110 m terrace right up to the rim (its centre moved from (50720, −6350) to (50400, −6400)).
- **Émetteur de la Calme**: a 180 m lattice mast on the hill at (56000, −9200), clear of every runway's protected area: three legs leaning in to a platform with dishes, a red-and-white upper mast and a beacon that pulses once a second.
- **The ground**: the terrain shader greys the meadow toward paved plots and yards under the city (`cityShader` in city.js, injected after the fields and the real surfaces), from the same hash and noise as the plan's districts, so the city reads as a city from the air however coarse the far terrain tiles are drawn; only the terraces, not the gorge's walls, and not the park.

## Verification

`npm test` and `npm run test:wasm`: 1,279 passed each. `npm run build` passes. `tests/city.test.js` proves the plan is the same every time; that every building stands on dry, gentle ground with its footing under the lowest corner; the districts (towers in the core, flats about them, houses thinning out, sheds on the estate); that the park, squares, station and stadium stay open; that buildings keep off the railway and named ground and off each other; that streets stay out of the gorge and `inCity` covers every building; and that the scenery is instanced in at most 24 draws.

Reviewed in the browser from four views (above): the city at 5 km, downtown and the old town at 300–400 m, and the 25 km view, where it is a grey patch in the haze; a mast and an urban ground tint for the far view are the next milestone, with a high bridge over the gorge and lit windows at night.
