# Draw water only where the terrain dips below it

The lake used to be one plane across the whole 140.8 km world at the water level.
The terrain hid almost all of it, but the GPU still rasterized and shaded that
plane wherever it was in view. Near the central lake and Alpine Field, that
shading includes a per-pixel terrain height for the shore depth. Removing only the
lake from a paused runway frame took the frame from about 3.3 s to 2.0 s in the
measurement environment below. Changing draw order did not help there: the lake
drawn first or last cost the same.

The water is now a mesh of 338 m cells (one coarse terrain quad each). A cell is
wet when any quad of the terrain mesh drawn there has a vertex at or below the
water. It starts from the coarse tiles. When a tile gets its full-detail mesh, that
mesh's own vertices decide its cells. A full tile's vertices include its coarse
ones, so sharpening only adds water, and a tile keeps its cells afterwards. The
cells share one vertex grid, with no T-junctions to crack. At startup the water is
11,210 cells (22,420 triangles), 6.5% of the world's area. The lake shader, its
colours, waves, shore depth and foam are unchanged.

`tests/water-cells.test.js` builds every tile at both coarse and full detail. It
checks that every quad dipping below the water lies in a wet cell, that sharpening
only adds cells, and that the mesh holds exactly one upward quad per wet cell.

## Measurements

Same page, same paused frame, alternating the old world plane and the new cells
on the same lake mesh and material. Time is `renderer.render` plus a 1-pixel
`readPixels` to wait for the GPU. Linux sandbox with two CPUs, headless Chromium,
software WebGL (SwiftShader), 1600 × 900, DPR 1, quality High. Absolute times are
software-rendering times; on a hardware GPU they are far smaller, and how much a
GPU's early depth test already saved varies by GPU and by draw order.

| Frame, median of 4 (aerial: 3) | World plane | Water cells | Change |
| --- | ---: | ---: | ---: |
| Chase camera on Alpine Field runway 36 | 3,604 ms | 2,704 ms | −25% |
| 350 m over Lake Azure, looking north | 3,016 ms | 2,746 ms | −9% |
| 5 km up, looking along the valley | 4,215 ms | 3,116 ms | −26% |

Every candidate sample was faster than every baseline sample in the runway and
aerial views. Over the lake, most of the view is real water that still has to be
shaded.

Pixel comparison of the same frames: runway view, 430 pixels differ (max 15/255),
all on the grazing far shore. Over the lake, the water differs by 1–2 levels from
interpolation over small rather than 140 km triangles, plus a one-pixel shift of
the shoreline edge. From 5 km, 385 pixels differ by more than 30/255, all on the
shoreline edge. No water is missing.

Building the water mesh takes about 3 ms when warm in Node, plus 10–25 ms on the
first, cold call at startup. Later rebuilds happen at most once per tile, when its
full-detail mesh first adds wet cells.
