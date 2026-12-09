# Towns with character: main streets, squares and quays

Every village now has a main street of shopfronts and a square with a fountain or a war memorial beside its church, and Lake Azure's two lakeside villages have a stone quay with moored boats.

| Before | After |
| --- | --- |
| ![](village-character/before-lakeside.jpg) | ![](village-character/after-lakeside.jpg) |
| ![](village-character/before-verdance.jpg) | ![](village-character/after-verdance.jpg) |

![Down a main street](village-character/after-main-street.jpg)
![A quay from close by](village-character/after-quay.jpg)

- **Main streets.** A village's first street is its main street: 9 m wide where the others are 6, and the houses along its nearer half are shops of three storeys. The facade tiles gain a shopfront ground row (`facadeTexture(kind, 'shop')` in `src/city-scenery.js`): plate glass with a door in the middle under a striped awning and a dark fascia, in the region's own timber, stone or render above. The kit (`src/house-kit.js`) draws a `shop` as the region's house with the shop tiles.
- **Squares** (`villageSquares()` in `src/villages.js`). A paved circle of 24 m (16 m where the ground allows no more) beside the church, 50 m from it on the first side clockwise from its front with level ground, further out or at the village's centre otherwise; a fountain (a stone basin and bowl holding water) or a war memorial (steps, plinth, obelisk and a bronze wreath) at its middle, lamps at its quarters, and six trees round the rim away from the church. The villages' own houses and street houses keep off it. The hilliest alpine villages, where no 16 m disc is level within 9 m, go without.
- **Quays** (`quays()`). For Lake Azure's two villages: the shore is found from the village's centre toward the highest ground 200 m out; a 200 m stone wall stands there, its deck a little proud of the ground along the back of a 9 m apron, with bollards every 12 m, lamps every 25 m, a row of trees behind, and boats (hull, raked bow, cabin and mast, in five liveries) moored off it at the first water deep enough to float.

`src/village-scenery.js` draws it all in about a dozen draws: instanced paving, lamps, bollards and boats, the fountains, memorials and quays merged by material, the trees as a forest stand. `tests/villages.test.js` proves the squares' ground, offsets, trees and lamps; the quays' shore, deck, boats afloat and furniture on deck; that no house stands on a square and each village has a wider main street with shops; and the draw count. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over Lake Azure and Verdance (above).
