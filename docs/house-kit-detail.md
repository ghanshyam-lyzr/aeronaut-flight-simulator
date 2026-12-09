# Houses with doors, shutters, chimneys and hipped roofs

The second milestone of the house kit (`src/house-kit.js`, see [alpine-houses.md](alpine-houses.md)): the kit's houses gain the details that make a box read as a house, and the villages' big original houses stop reading as blocks.

| Before | After |
| --- | --- |
| ![](house-kit-detail/before-verdance.jpg) | ![](house-kit-detail/after-verdance.jpg) |
| ![](house-kit-detail/before-orvane.jpg) | ![](house-kit-detail/after-orvane.jpg) |

- **A ground floor.** The timber, stone and rendered tiles are now two high: a ground-floor row with a plank door in a pale frame and a step, and the upper floors' row, which carries shutters either side of its window (green on render, dark timber on chalets). The fragment shader maps the wall's first floor to the lower row and every floor above to the upper row, so the same instanced box shows a door at street level and shutters above, however many floors it has.
- **Chimneys.** Every house (not barns or sheds) carries a brick or rendered stack through its roof, a little off the ridge toward one end, from the house's own draw.
- **Hipped roofs.** The widest houses (over 15 m across) and half the stone farmhouses take a hipped roof, the ridge shortened to the middle half and four slopes; the rest keep the gable. A chalet under a hip has no balcony.
- **Houses, not blocks.** The original village houses were drawn up to 18 m tall; they are capped at three storeys (9.5 m), so a village is houses under roofs rather than a cluster of tenements. Every random draw the builders make is kept, so nothing else moves.

A set of a thousand houses is eight or nine draws. `tests/house-kit.test.js` proves every house has walls, a roof (gable or hipped, and some of each in the villages and hamlets) and a chimney, that the houses' tiles are two high and a shed's one, and the regional styles as before. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over Verdance and Orvane (above).
