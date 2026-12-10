# Verdance, a valley town

Verdance was a village of chalets on the floor of Val Verdance, with the Ligne de Verdance's upper terminus 900 m away across the river. It is now the valley's town: a station square east of the terminus with the Hôtel de la Gare; the Avenue de la Gare from the square over the railway and, on a bridge, over the Verdance to the old village square; the Boulevard du Val along the valley floor for 2.7 km across it; and cross lanes of chalets off both, all in the alpine timber kit with shopfronts, spruces, lamps, benches and parked cars.

| Before | After |
| --- | --- |
| ![](verdance-town/before-town.jpg) | ![](verdance-town/after-town.jpg) |
| ![](verdance-town/before-bridge.jpg) | ![](verdance-town/after-bridge.jpg) |
| ![](verdance-town/before-boulevard.jpg) | ![](verdance-town/after-boulevard.jpg) |

- **The station square** (`VERDANCE.station` in `src/verdance.js`): 56 × 44 m on the dry side of the track (the platform stands on the river side), its slab tilted to the ground's fall, with the Hôtel de la Gare (five storeys of timber with a shopfront ground floor) along its north side, a kiosk, lamps, benches, spruces and a taxi rank.
- **The Avenue de la Gare** (`VERDANCE.gare`): 940 m of carriageway with a pavement each side from the square north-west over the railway and the river to the village square, the avenue code Aurin introduced (`avenuePlan` in `src/aurin.js`); a hotel at its head, then three- and four-storey chalet blocks with balconies, shopfronts on the village half, a cross lane of chalets between the blocks, spruces, lamps, benches and parked cars.
- **The bridge**: where an avenue's points fall on the river they take the deck's height, 1.6 m over the higher bank, so the carriageway and pavements run level across; a concrete deck with a parapet each side and a pier at each bank is drawn under them, and no car, lamp, bench or tree stands on the water.
- **The Boulevard du Val** (`VERDANCE.val`): 2.7 km north to south along the valley floor west of the river, across the avenue, chalet blocks with shopfronts about the crossing, the same cross lanes and furniture; each avenue's blocks keep off the other's corridor at the crossing.

`world.js` builds the blocks, chalets and hotels with the kit behind the menu and then the scenery (`src/verdance-scenery.js`, 12 draws), with the roads, the railway, the church, the village square and the river kept clear; the woods, hedges, farms and the village's own houses keep off the town (`inVerdance`). `tests/verdance.test.js` proves the square on the dry side of the track with its hotel, the avenue from square to square, the bridge from bank to bank with its deck above the water and the carriageway level over it, the boulevard on the west bank, the blocks and shops along both, and every chalet in the timber kit on its own ground off the river and everything taken. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the station, over the bridge and along the boulevard (above).
