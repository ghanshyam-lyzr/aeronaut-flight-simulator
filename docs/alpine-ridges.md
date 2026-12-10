# Mountains that look like real Alps

## Milestone 1: alpine crests on the outer ranges

The ranges beyond the original world were soft, rounded lumps. Now their high ground carries sharp crests (terrain.js `ALPINE`, `alpineCrest`, with its GLSL twin and the wasm):
- Ridged noise in three octaves, each gated by the one above, squared so the ridgelines come to sharp arêtes and pointed summits and the faces between them are concave.
- About 1,300 m of relief from the gullies to the crests. It applies on ground above 950–1,750 m, so valley floors, plains, plateaus and the ice keep their shapes.
- High ground beyond the core is a third steeper: the median slope over 80 m went from 1.17 to 1.56.

What stays as it was:
- **The original 70.4 km world**, bit for bit: the crests ease in over 4 km beyond it.
- **Every field's runway and finals**: the crests ease off within 1.5–3.5 km of each runway's centreline, out to 9 km beyond each end (`alpineReach`), so no approach gains a wall.
- **La Calotte's summit**: its smooth zone is wider, so the glacier strip's finals stay open.

Consequences:
- **Higher airway minimums** across the outer ranges, so the IFR missions start and brief at the new figures:
  - B4 Aurin–Kervenn: 13,400 ft, starting at 4,150 m
  - A2 Serein–Aurin: 12,000 ft, starting at 3,700 m
  - B6 Calmeterre–Les Lacs: 5,100 ft
  - A2 Vauclair–Azure: 16,400 ft
- **Waterfalls** must now drop 250 m overall as well as fall steeply. A path traced over the sharper relief could climb back over a crest.

| Before | After |
| --- | --- |
| ![](alpine-ridges/before.png) | ![](alpine-ridges/after.png) |
| ![](alpine-ridges/vauclair-before.png) | ![](alpine-ridges/vauclair-after.png) |
