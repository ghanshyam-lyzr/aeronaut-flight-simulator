# Rocky coasts

The seas and lakes used to meet the land in smooth grass banks with a band of sand all round. Now:
- **Sea cliffs** (regions.js `SHAPES.isles.cliff`): Kervenn's hard coasts rise 18–115 m from the water, up from 6–70 m. That is steep enough over the terrain's 85 m mesh to read as cliffs.
- **Rock on steep shores** (world.js terrain shader, `shoreRock`): below about 170 m, steep ground is bare rock, so sea cliffs, gorge walls and rocky lake shores show rock faces.
- **Patchy beaches**: sand and shingle only on gentle shores, and only in some coves, instead of a band round every lake and island.
- **Sea stacks** (src/sea-stacks.js): about 170 tapered, weathered rock pillars, 34–84 m tall and banded with strata, stand in the shallows off Kervenn's cliffs and a few off the Mer d'Aurin.
  - They are dark where the sea wets their foot and capped with turf, all in one mesh.
  - They keep clear of every runway's approach (5 km out, 600 m either side).

| Before | After |
| --- | --- |
| ![](rocky-coasts/before.png) | ![](rocky-coasts/after.png) |
| ![](rocky-coasts/lake-azure-before.png) | ![](rocky-coasts/lake-azure-after.png) |

## Milestone 2: surf and sea arches

- **Surf** (world.js lake shader, `SURF`): on the southern seas (from z 42 km), a white breaking line lies along the shore where the water is under 4 m deep. Swell rolls in across the shallows down to 14 m.
  - Both are drawn from the air: they fade in from 300–400 m out and away beyond 11 km. The lakes keep their soft lap of foam.
- **Sea arches** (src/sea-stacks.js `seaArchSpots`, `ARCHES`): up to 12 stacks close under a cliff are still joined to it by an arch of rough, strata-banded rock, 60–140 m across. They stay clear of the approaches.
- Stacks and arches are darker grey-brown rock now, not pale stone. Everything is still in one mesh.

| Before | After |
| --- | --- |
| ![](rocky-coasts-2/before.png) | ![](rocky-coasts-2/after.png) |
| ![](rocky-coasts-2/surf-before.png) | ![](rocky-coasts-2/surf-after.png) |
