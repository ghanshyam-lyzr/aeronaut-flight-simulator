# Îles de Kervenn

The south-west corner of the world, once a solid block of 2,500–3,500 m ranges, is now a drowned coast: the
Baie de Kervenn, a bay ringed by sheer mountain walls and open east into the Mer d'Aurin, with more than 30
cliff-bound islands from rocks to 16 km² (`SHAPES.isles` in src/regions.js, `outerHeight` and its GLSL twin
in src/terrain.js).

- **Islands**: wherever the island noise (`scale`, `land`) passes its threshold, land stands out of a sea
  floor 55 m deep, rising `rise` metres per unit of noise inland. A second noise picks the coast: sheer cliffs
  up to 70 m where it is hard, low shelving shores where it is soft. More land gathers toward the walls
  (headlands and coves) but none across the bay's mouth.
- **Island fields**: Île Haute (QAIH, 1,400 m paved, lit) and Île aux Phoques (QAIP, 800 m grass). terrain.js
  raises each field in the isles on its own island: flat over its graded box, falling gently to cliffs beyond
  the grading blend, with the land around it rising no higher than the field until well beyond.
- **Places**: Baie de Kervenn, Grande Île, Les Aiguilles, the village of Port-Kervenn, the Phare de Kervenn on
  the headland at the bay's mouth, and the Bouches de Kervenn route from the Mer d'Aurin.
- Boats now sail among the islands: their loops are checked every 30 m as well as round a ring outside them.

| Before | After |
| --- | --- |
| ![](kervenn-isles/before.png) | ![](kervenn-isles/after.png) |
| ![](kervenn-isles/before-aerial.png) | ![](kervenn-isles/after-aerial.png) |
