# Aurin, a real coastal town

Aurin's village stood 1.8 km inland of its harbour, with nothing but beach between. The town now reaches the sea: a harbour quarter of ring lanes and narrow houses behind the Vieux-Port's quay, a seafront promenade along the beach from the lighthouse past the harbour to the east, a row of hotels facing the sea across it, and a square with a fountain before the quay.

| Before | After |
| --- | --- |
| ![](aurin-town/before-harbour.jpg) | ![](aurin-town/after-harbour.jpg) |
| ![](aurin-town/before-seafront.jpg) | ![](aurin-town/after-seafront.jpg) |

- **The harbour quarter** (`AURIN.quarter` in `src/aurin.js`): Calmeterre's old-town generator, now `oldTownPlan(spec, …)` in `src/city.js` for any town, lays three ring lanes and six radial lanes about a small square behind the quay, lined shoulder to shoulder with narrow three- and four-storey houses of the coast's rendered kit under pantiles, down to just above the water. Its own hash seed keeps it unlike Calmeterre's.
- **The promenade** (`AURIN.promenade`): for every 12 m of beach from the lighthouse to 1.2 km east of the harbour, the first land north of the sea is found and the paving set 12 m back from it, smoothed, in two runs either side of the harbour where the quay takes its place; a balustrade on the sea side, lamps every 30 m and benches every 40 m facing the sea, a tree every 24 m on the land side.
- **The hotels**: every 44 m along the promenade, 6 m behind it, a 14 × 30 m hotel of five storeys with a shopfront ground floor (the kit's `hotel` kind), on the flat beach terrace. Thirty-two of them.
- **The harbour square**: 70 × 44 m of paving before the quay, a fountain at its middle, four benches round it and lamps at its corners. The lamps all light at the golden hour with the rest.

`world.js` builds the houses and hotels with the kit behind the menu and then the scenery (`src/aurin-scenery.js`, nine draws); the woods, hedges, groves, orchards, farms, hamlets and the village's own houses keep off Aurin's seafront (`inAurin`). The inland village keeps its streets, square and market hall. `tests/aurin.test.js` proves the quarter and hotels on dry ground off the harbour, lighthouse and square, the promenade along the beach with the sea 40 m south of it, the hotels facing the sea across it, and the square's fountain. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser from over the sea (above).
