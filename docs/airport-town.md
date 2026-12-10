# Calmeterre-Aéroport, the airport town

The Calmeterre-Aéroport halt stood alone on the slope between the Calme and Calmeterre International, with nothing but fields on the floodplain west of it. The plain is now the airport town: a station square west of the platform with the Hôtel de l'Aéroport, airport coaches and a taxi rank; the Avenue de l'Aéroport running west from the square to the Calme's bank, two hotels each side at its head and blocks of flats with shopfronts all along it; the Boulevard de la Calme crossing it along the plain for 2.6 km; and cross lanes of houses off both. Every arrival at the international airport flies past it.

| Before | After |
| --- | --- |
| ![](airport-town/before-town.jpg) | ![](airport-town/after-town.jpg) |
| ![](airport-town/before-boulevard.jpg) | ![](airport-town/after-boulevard.jpg) |
| ![](airport-town/before-station.jpg) | ![](airport-town/after-station.jpg) |

- **The station square** (`AIRPORT_TOWN.station` in `src/airport-town.js`): 44 × 90 m west of the halt's platform, its slab tilted to the ground rising to the track, with the Hôtel de l'Aéroport (seven storeys, shopfront ground floor) along its north side, four airport coaches drawn up on its south part, a taxi rank, a kiosk, lamps, benches and a row of trees.
- **The Avenue de l'Aéroport** (`AIRPORT_TOWN.aeroport`): 930 m of carriageway with a pavement each side from the square west to the Calme's bank, the avenue code Aurin introduced (`avenuePlan` in `src/aurin.js`): two eight-storey hotels each side at its head, then five- and six-storey blocks with shopfronts shoulder to shoulder in blocks of 128 m, a cross lane of three-storey houses between the blocks, lamps, plane trees, benches and parked cars.
- **The Boulevard de la Calme** (`AIRPORT_TOWN.calme`): 2.6 km north to south along the plain across the avenue, four- and five-storey blocks with shopfronts about the crossing, the same cross lanes and furniture; each avenue's blocks keep off the other's corridor at the crossing.

`world.js` builds the flats, houses and hotels with the kit behind the menu and then the scenery (`src/airport-town-scenery.js`, 11 draws), with the roads, the halt, the airfield and its protected ground kept clear; the woods, hedges, orchards and farms keep off the town (`inAirportTown`). `tests/airport-town.test.js` proves the square beside the platform with its hotel, coaches and taxis, the avenue ending above the river and the boulevard along the plain with their blocks, shops, hotels, lanes, trees, lamps and cars, and every house on its own ground off the halt. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the halt, from the south along the boulevard and over the square (above).
