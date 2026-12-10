# Rivers that drain the world

## Milestone 1: the Vauclair, and La Calotte's meltwater

Only the Vérane and the Calme used to flow. Now (src/valley-rivers.js):
- **The Vauclair** runs about 74 km down its trough, from the Glacier de Vauclair's snout to the sea-level water of Lac Long. It meanders over the floor and keeps clear of the Plan de Vauclair and Pic Blanc runways and of Vauclair's streets.
- **La Calotte's meltwater** leaves Lac de la Vigie and Lac Noir in three braided channels each, across a plain of grey outwash gravel. The two plains join and run into **Lac des Graviers**, a new meltwater lake at the bottom of the Cendre basin: its own water at 672 m, its basin cut in the terrain (JS, GLSL and wasm), and no icebergs.

How the rivers are made:
- Like the Vérane's, their water is a ribbon draped on the drawn ground, with the Vérane's own water shader (current, ripples and white water where they drop).
- Each line is found on the ground: the lowest drawn ground within a search band either side of a rough line, avoiding runways and the town, smoothed, then given meanders. Where something is in the way, the river bends smoothly around it.
- Everything is two draws: water and gravel.

| Before | After |
| --- | --- |
| ![](rivers/before.png) | ![](rivers/after.png) |
| ![](rivers/vauclair-before.png) | ![](rivers/vauclair-after.png) |
