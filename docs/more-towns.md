# Four more towns from the kit: Cendre-Haut, Sorre, Lisse-Haut and Col-Vert

The town kit (docs/town-kit.md) takes a spec and makes a village a town. Four more specs in `src/towns.js` make four more: Cendre-Haut with a lakefront on the Cendre shore, Sorre as a market town on its plateau, Lisse-Haut on the plain above the Lisse, and Col-Vert under its pass in the alpine timber kit, its boulevard crossing the stream on two bridges.

| Before | After |
| --- | --- |
| ![](more-towns/before-cendre-haut.jpg) | ![](more-towns/after-cendre-haut.jpg) |
| ![](more-towns/before-sorre.jpg) | ![](more-towns/after-sorre.jpg) |
| ![](more-towns/before-lisse-haut.jpg) | ![](more-towns/after-lisse-haut.jpg) |
| ![](more-towns/before-col-vert.jpg) | ![](more-towns/after-col-vert.jpg) |

- **Cendre-Haut**: the Avenue du Lac from the village square 1.5 km south across the plain to the shore (its end found on the water), two hotels at its head and blocks with shopfronts on the lake half; the Boulevard de la Plaine east to west across it; and a lakefront promenade in two runs along the shore with a balustrade, lamps, benches, trees and thirty-five hotels facing the water.
- **Sorre**: the Grande Rue from the west into the village square and on from its east side, and the Boulevard du Plateau 1.7 km north to south across it, all three lined with blocks of flats with shopfronts about the square and the crossing, cross lanes of houses, lamps, plane trees, benches and parked cars: a market town of some 560 buildings on the flat plateau at 700 m.
- **Lisse-Haut**: the Avenue de la Plaine from the west into the village square, the Avenue de la Lisse from its east side down towards the river with two hotels at its head, and the Boulevard des Champs 2 km north to south across the plain: some 570 buildings.
- **Col-Vert**: the Rue du Col from the west up to the village square with two chalet hotels at its head, and the Boulevard des Alpages 1.7 km down the slope across it, crossing the stream twice on bridges; chalet blocks with balconies and shopfronts, cross lanes of chalets and spruces, some 350 buildings.

`world.js` builds every kit town behind the menu as before (the seven now take about three seconds of planning there). `tests/town-kit.test.js` covers any spec: these four pass its checks on their avenues, blocks, shops, footings, the fronts and the draw counts, and Cendre-Haut's front joins the shore checks. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over each town (above).
