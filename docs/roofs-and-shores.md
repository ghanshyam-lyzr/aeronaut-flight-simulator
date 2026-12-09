# Roofs with real coverings, and hamlets on Lac Serein's shore

Two things left open by the house kit and by towns with character: every roof outside the city's towers now carries its covering, and Port Serein and Bellarive, whose shores lie a kilometre and more from their centres, each get a hamlet on the shore with a jetty.

| Before | After |
| --- | --- |
| ![](roofs-and-shores/before-roofs.jpg) | ![](roofs-and-shores/after-roofs.jpg) |
| ![](roofs-and-shores/before-shore.jpg) | ![](roofs-and-shores/after-shore.jpg) |

- **Roof coverings** (`src/roof-kit.js`). One atlas of three 64-pixel tiles in luminance, so each roof's own colour stays its tint: pantiles in curved courses, staggered slates, and staggered wooden shakes with their grain. The unit gable and hip now carry uvs (u up each slope, v along the ridge), and a per-instance `facade` attribute gives the repeats across the slope and along the ridge (one per 2.4 m) and the tile's row, which the fragment shader picks from the atlas. Chalets take shingles or slates with their colour, stone farmhouses slates, rendered houses pantiles (or slates or shingles where their colour says so), timber barns shingles, sheds slates; the city's gable roofs (the old town, the terraces, the suburbs) the same by colour.
- **Shore hamlets** (`src/shore-hamlets.js`). `nearestShore(cx, cz)` finds the nearest shore with open water beyond in any direction; for Port Serein and Bellarive it lies 1.6 and 1.1 km from the centre. Seven houses of the region's kit stand in a loose row 30 to 60 m back from the shore on gentle dry ground, a jetty of planks on posts runs straight out to water deep enough to float (30 to 90 m), and two boats moor at its end where it is deep (Bellarive's shore stays shallow past the jetty, so it has none). The planters keep woods, hedges, groves and orchards off the houses.

`tests/house-kit.test.js` proves every roof is textured with the atlas and carries its repeats; `tests/villages.test.js` the hamlets' shore, houses on dry ground back from the water, jetties ending over water and boats afloat, and the shore finder on a lakeside village. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over Verdance and Port Serein's shore (above).
