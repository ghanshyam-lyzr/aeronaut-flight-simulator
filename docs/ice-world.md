# La Calotte, an ice world

## Milestone 1: outlet glaciers

The ice cap used to be a flat white sheet hidden behind its walls. Now three outlet glaciers pour from it, each down the U-shaped valley it has cut:
- **Glacier de la Vigie** and **Glacier de Pointe Noire** go through the gaps in the cap's southern wall to the Cendre valley floor.
- **Glacier de Vauclair** goes east into the head of the Vauclair trough.

What changed:
- **Shape** (regions.js `SHAPES.icecap.outlets`; terrain.js `outletCut`, its GLSL twin and the wasm):
  - Each glacier is a line of [x, z, ice surface, half-width].
  - The valley's walls rise beyond the ice.
  - Low down, the ice stands on the valley floor with convex flanks and ends in a rounded lobe.
- **Surface** (src/glaciers.js, painted by the terrain shader):
  - Firn above about 2,050 m, and bare blue-white ice below it, greyer toward the snout.
  - Chevron crevasses where the ice steepens, and seracs in the icefalls.
  - Wandering medial moraines and lateral moraines along the edges.
- No trees or hedgerows stand on the ice, and the three glaciers are on the chart.

| Before | After |
| --- | --- |
| ![](ice-world/before.png) | ![](ice-world/after.png) |
| ![](ice-world/tongue-before.png) | ![](ice-world/tongue-after.png) |

## Milestone 2: meltwater lakes, horns and the cap's margins

- **Meltwater lakes** (src/glacier-lakes.js; basins in terrain.js `lakeBasin`, its GLSL twin and the wasm):
  - Lac de la Vigie and Lac Noir lie at the two southern snouts, dammed by terminal moraines.
  - Their water stands at its own level (765 m and 840 m), milky turquoise with glacial flour.
  - Icebergs calved from the ice front drift on them, more and bigger near the glacier.
- **Nunataks** (`SHAPES.icecap.nunataks`): six four-faced horns of rock stand 650–950 m through the ice, steep enough to shed their snow. The dome's summit is left clear for the landing strip.
- **The cap's margins** (glaciers.js `capMargin`): fields of narrow crevasses where the cap steepens toward its walls, and wind-scoured patches of blue ice.
- Side effect: the wind farm that stood at the Vigie snout keeps its distance from the new lake's landmark, so it now stands elsewhere. There are still eight farms.

| Before | After |
| --- | --- |
| ![](ice-world-2/before.png) | ![](ice-world-2/after.png) |
| ![](ice-world-2/horns-before.png) | ![](ice-world-2/horns-after.png) |
| ![](ice-world-2/south-before.png) | ![](ice-world-2/south-after.png) |
