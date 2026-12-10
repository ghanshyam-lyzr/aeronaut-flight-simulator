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

## Milestone 2: the original world's own ranges

The crests now stand on the original world's ranges too:
- the block between the Alpine Valley and Val Verdance
- the Northern Range beyond the valley's walls
- the ranges toward the Orvane Plateau

Their high ground is steeper there as well: the median slope went from 1.22 to 1.67.

What stays as it was:
- **The original valley** (terrain.js `ALPINE.valley`): no crests within 5.7 km of its line, easing in by 8.5 km. Its walls stay bit for bit, as world-regions.test.js still checks.
- **Every field's finals**: still guarded by `alpineReach`.

Consequences:
- **Re-recorded baselines**, both deliberately: the original world's checksum (world-scale.test.js) and the core streaming tile's digest, taken from an uninterrupted build.
- **Higher airway minimums near Azure**, so the IFR missions start higher and brief the new figures:
  - A2 Azure–Serein: 10,300 ft, starting at 3,200 m
  - A1 Azure–Orvane: 14,000 ft, starting at 4,300 m

| Before | After |
| --- | --- |
| ![](alpine-ridges-2/before.png) | ![](alpine-ridges-2/after.png) |
| ![](alpine-ridges-2/west-before.png) | ![](alpine-ridges-2/west-after.png) |

## Milestone 3: couloirs and rock bands on the faces

The crests' faces were smooth pyramids. Now they are cut and stepped (terrain.js `alpineFace` and its GLSL twin, wasm rebuilt):
- **Couloirs**: grooves about 130 m deep, every 330 m across the faces, running down each face's fall line. The fall line comes from the crests' broad shape.
  - They are laid out from a lattice every 600 m. Each lattice point has its own phase and holds most of the ground round it.
  - Grooves measured from far-off world coordinates would sweep into metre-scale jitter wherever the fall line turned. A ground-cover test and a terrain-relief test caught that in the first draft.
- **Rock bands**: steep high ground is pulled 60% of the way toward ledges every 180 m of height, so faces read as layered rock.
- Both apply only where the crests' own slope is steep, and both stay off the valley band and every field's finals, like the crests.
- Snow and the cirque ice (#428, #434) now lie in the new gullies and on the ledges.
- Re-recorded deliberately: the original world's checksum and both streaming tile digests, from uninterrupted builds.

| Before | After |
| --- | --- |
| ![](alpine-ridges-3/before.png) | ![](alpine-ridges-3/after.png) |
| ![](alpine-ridges-3/far-before.png) | ![](alpine-ridges-3/far-after.png) |
