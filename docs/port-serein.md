# Port Serein, a lakeside town

Port Serein was a village of a few dozen houses on the plain 1.2 km from Lac Serein, with the Ligne de Verdance's terminus alone in the fields 1.4 km to the south-west and a hamlet of seven houses on the shore. It is now a town between its station and its lake: a station square at the terminus, the Avenue de la Gare from it to the old village square, the Avenue du Lac from the village square down to the shore, both lined with blocks of flats and cross lanes of houses, and a lakefront promenade two kilometres long round the point, with a row of hotels facing the lake.

| Before | After |
| --- | --- |
| ![](port-serein/before-town.jpg) | ![](port-serein/after-town.jpg) |
| ![](port-serein/before-lakefront.jpg) | ![](port-serein/after-lakefront.jpg) |
| ![](port-serein/before-station.jpg) | ![](port-serein/after-station.jpg) |

- **The station square** (`PORT_SEREIN.station` in `src/port-serein.js`): a paved square beside the end of the line, its slab tilted to the ground's fall both ways, with the Hôtel de la Gare (five storeys, shopfront ground floor) on its north side, a kiosk, lamps, benches, a row of trees and a taxi rank.
- **The Avenue de la Gare** (`PORT_SEREIN.gare`): 2 km of carriageway with a pavement each side from the station square north-east to the village square's west side, lined shoulder to shoulder with three- and four-storey blocks in blocks of 128 m, shopfronts on the village half, a cross lane of houses between the blocks, lamps, plane trees, benches and parked cars; the avenue code Aurin introduced (`avenuePlan` in `src/aurin.js`).
- **The Avenue du Lac** (`PORT_SEREIN.lac`): from the village square's east side 1.5 km south-east to the shore, its end found by walking its line to the water, four- and five-storey blocks with shopfronts on the lake half, the same furniture.
- **The lakefront** (`PORT_SEREIN.lakefront`): for every 12 m of a baseline inland the shore is found towards the lake and the promenade set 12 m back from it, smoothed, so it follows the shore round the point for two kilometres; a balustrade on the water side, lamps every 30 m, benches every 40 m facing the lake, a tree every 24 m on the land side, and a 14 × 30 m four-storey hotel every 44 m behind it (some sixty of them), clear of the avenue's end. The shore hamlet that stood here gives way (`SHORE.villages` in `src/shore-hamlets.js` keeps Bellarive's).

`world.js` builds the flats, houses and hotels with the kit behind the menu and then the scenery (`src/port-serein-scenery.js`, 13 draws); the woods, hedges, orchards, farms and the village's own houses keep off the town (`inPortSerein`). `tests/port-serein.test.js` proves the square beside the terminus and the avenue from it to the village square with its blocks and shops, the Avenue du Lac ending at the shore, the promenade on land with the lake within 40 m of every point, the hotels facing the lake across it and clear of the avenue, and every house on dry ground off the church, the village square and the landmarks. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the station, over the lake and over the square (above).
