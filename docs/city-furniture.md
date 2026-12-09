# Calmeterre's street furniture

The third milestone of towns with character brings the villages' kit of lamps, benches, shelters and fountains ([village-distinct.md](village-distinct.md)) to the city.

| Before | After |
| --- | --- |
| ![](city-furniture/before-cathedral.jpg) | ![](city-furniture/after-cathedral.jpg) |
| ![](city-furniture/before-station.jpg) | ![](city-furniture/after-station.jpg) |

- **The cathedral square** grows to 150 × 100 m, with a fountain before the west front, four benches round it and lamps every 25 m along its long edges.
- **The station square** gets a bus station: three glass shelters along the far side facing the hall, a kiosk (an octagonal pavilion under a cone roof), benches on the hall's side, lamps at the corners and a row of trees along the far edge.
- **The boulevards** get a lamp on both kerbs at every other point of their centreline; **the bridge** lamps along both kerbs of its deck every 25 m; **the promenade** lamps on the town side every 36 m and benches every 40 m, their backs to the town so they face the gorge.

`src/city-furniture.js` (`cityFurniture(plan)`) is pure data from the city's plan; `src/city-scenery.js` draws it with the helpers now exported from `src/village-scenery.js` (`instanced`, `lampGeometry`, `benchShape`, `shelterShape`, `fountain`): lamps, benches, shelters and the kiosk instanced, the fountain merged, the trees in the city's stand. The city is 32 draws. `tests/city.test.js` proves the lamps stand on their kerbs, the deck or the paving, the fountain before the west front with its benches, the station furniture on the plaza and the promenade benches facing the gorge. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over the cathedral and station squares (above).
