# Bellarive, a lakeside town

Bellarive was a village on the plain 800 m from Lac Serein's north-east shore, with a hamlet of seven houses and a jetty on the water. It is now a lakeside town: the Avenue du Lac from the old village square down to the shore, the Boulevard des Rives along the shore behind the lakefront across it, both lined with blocks of flats with shopfronts and cross lanes of houses, and a lakefront promenade two and a half kilometres long along the shore, with a balustrade, lamps, benches, trees and a row of hotels facing the lake.

| Before | After |
| --- | --- |
| ![](bellarive-town/before-town.jpg) | ![](bellarive-town/after-town.jpg) |
| ![](bellarive-town/before-lakefront.jpg) | ![](bellarive-town/after-lakefront.jpg) |
| ![](bellarive-town/before-village.jpg) | ![](bellarive-town/after-village.jpg) |

- **The Avenue du Lac** (`BELLARIVE.lac` in `src/bellarive.js`): 1.1 km of carriageway with a pavement each side from the village square's south side to the shore, its end found by walking its line to the water, the avenue code Aurin introduced (`avenuePlan` in `src/aurin.js`): four- and five-storey blocks shoulder to shoulder in blocks of 128 m with shopfronts on the lake half, a cross lane of houses between the blocks, lamps, plane trees, benches and parked cars.
- **The Boulevard des Rives** (`BELLARIVE.rives`): 2 km along the shore some 200 m behind the lakefront, across the avenue, three- and four-storey blocks with shopfronts about the crossing, the same cross lanes and furniture; each avenue's blocks keep off the other's corridor at the crossing.
- **The lakefront** (`BELLARIVE.lakefront`): for every 12 m of a baseline inland the shore is found towards the lake and the promenade set 12 m back from it, smoothed, so it follows the shore for two and a half kilometres; a balustrade on the water side, lamps every 30 m, benches every 40 m facing the lake, a tree every 24 m on the land side, and a 14 × 30 m four-storey hotel every 44 m behind it (some sixty of them), clear of both avenues. The shore hamlet that stood here gives way: `SHORE.villages` in `src/shore-hamlets.js` is now empty, the module and its test kept for any lakeside village that gets one.

`world.js` builds the flats, houses and hotels with the kit behind the menu and then the scenery (`src/bellarive-scenery.js`, 10 draws); the woods, hedges, orchards, farms and the village's own houses keep off the town (`inBellarive`). `tests/bellarive.test.js` proves the avenue from the square to the shore and the boulevard along it with their blocks and shops clear of each other's corridor, the promenade on land with the lake within 40 m of every point, the hotels facing the lake across it and clear of the avenues, the hamlet gone, and every house on dry ground off the church, the village square and the landmarks. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the village, over the lake and over the square (above).
