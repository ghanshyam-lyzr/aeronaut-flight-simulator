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
