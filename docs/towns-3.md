# Five plateau towns from the kit: Val-Blanc, Orvane, Saint-Loup, Cendre and Calme-Amont

The town kit (docs/town-kit.md) takes a spec and makes a village a town. Five more specs in `src/towns.js` make five upland villages towns: Val-Blanc and Orvane on their high plateaus in the stone kit, Saint-Loup and Cendre on the western uplands, and Calme-Amont at 1,330 m in the alpine timber kit with spruces.

| Before | After |
| --- | --- |
| ![](towns-3/before-val-blanc.jpg) | ![](towns-3/after-val-blanc.jpg) |
| ![](towns-3/before-orvane.jpg) | ![](towns-3/after-orvane.jpg) |
| ![](towns-3/before-saint-loup.jpg) | ![](towns-3/after-saint-loup.jpg) |
| ![](towns-3/before-cendre.jpg) | ![](towns-3/after-cendre.jpg) |
| ![](towns-3/before-calme-amont.jpg) | ![](towns-3/after-calme-amont.jpg) |

- **Val-Blanc** (about 580 buildings): the Grande Rue from the west into the village square and on from its east side down the plateau with two hotels at its head, and the Boulevard du Plateau 1.8 km north to south across it.
- **Orvane** (about 480): the Avenue du Plateau from the west down into the village square with two hotels at its head, and the Boulevard d'Orvane 2 km north to south east of the square.
- **Saint-Loup** (about 490): the Grande Rue from the west into the village square with two hotels, and the Boulevard de Saint-Loup 2 km north to south east of the square.
- **Cendre** (about 330): the Grande Rue from the west into the village square, and the Boulevard de Cendre 1.6 km north to south down the slope east of it.
- **Calme-Amont** (about 350): the Rue de la Calme from the west down into the village square with two chalet hotels at its head, and the Boulevard des Sources 2 km north to south east of the square, chalet blocks with balconies and shopfronts, cross lanes of chalets and spruces.

Every town has blocks of flats with shopfronts about its square and crossing, cross lanes of houses, lamps, trees, benches and parked cars. `world.js` builds every kit town behind the menu as before (twelve now, about three seconds of planning). `tests/town-kit.test.js` covers any spec: these five pass its checks on their avenues, blocks, shops, footings and draw counts (an avenue on a slope may have 25 blocks, where its footings allow no more). `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over each town (above).
