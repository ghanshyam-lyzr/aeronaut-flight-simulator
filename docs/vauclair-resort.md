# Vauclair, a mountain resort

Vauclair was thirty chalets and a church on the floor of its glacial trough, with the Téléphérique de Vauclair's base station standing alone in the fields 550 m north of them. It is now a resort: the Place du Téléphérique, a terrace cut into the slope below the station with a grand hotel along its upslope side and a belvedere over the valley; the Route du Téléphérique down from the square to the old village square, lined with chalet hotels and apartment chalets; and a chalet quarter of some 350 chalets on lanes along the contours either side.

| Before | After |
| --- | --- |
| ![](vauclair-resort/before-resort.jpg) | ![](vauclair-resort/after-resort.jpg) |
| ![](vauclair-resort/before-square.jpg) | ![](vauclair-resort/after-square.jpg) |
| ![](vauclair-resort/before-village.jpg) | ![](vauclair-resort/after-village.jpg) |

- **The Place du Téléphérique** (`VAUCLAIR.square` in `src/vauclair.js`): 60 × 90 m between the station's hall and the village, paved level with its upslope edge, so that its valley side stands on a stone wall some five metres high with a balustrade and benches facing the view; a fountain, lamps, a bus shelter and three coaches drawn up on the village end. The Grand Hôtel, six storeys of the alpine timber kit with a shopfront ground floor, runs the length of its west side.
- **The Route du Téléphérique** (`VAUCLAIR.boulevard`): the avenue code Aurin's Avenue de la Gare introduced, now `avenuePlan(spec, …)` in `src/aurin.js` for any town, lays 380 m of carriageway with a pavement each side from the square to the old village square, two five-storey hotels on each side at the square end, then three- and four-storey chalet blocks with balconies, shopfronts on the upper half, spruces on both pavements, lamps and parked cars.
- **The chalet quarter** (`VAUCLAIR.quarter`): six lanes along the contours, three either side of the boulevard, with two-storey timber chalets with balconies and stone plinths shoulder to shoulder along both sides of each (a few plots empty, a spruce or two behind each chalet), lamps along the lanes, and three cross lanes joining them to the boulevard. Every chalet stands on ground no steeper than its footing takes, off the roads, the church and the old square.

`world.js` builds the chalets and hotels with the kit behind the menu and then the scenery (`src/vauclair-scenery.js`, 16 draws); the woods, hedges, farms and the village's own houses keep off the resort (`inVauclair`). `tests/vauclair.test.js` proves the terrace between the station and the village with its wall on the valley side and the grand hotel in the timber look, the boulevard from square to square with its four hotels, timber blocks, spruces and cars, and the quarter's chalets on their lanes with balconies, off the cross lanes and everything taken. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the station, over the square and from the village (above).
