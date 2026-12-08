# Simpler trees in far stands

A stand whose nearest edge is 7 km (`FOREST_FAR`) or more from the camera now
draws its trees with fewer triangles. At that distance a 20 m tree is two or
three pixels tall at 1600 × 900 with the 54° camera.

- **Conifers:** three tiers (15 triangles) become one cone (5) over the same
  footprint and height (3 m to 28 m).
- **Broadleaves:** a lumpy 20-face crown on a trunk (28 triangles) becomes a
  smooth eight-face crown (8). It reaches a little wider (radius 7.6 m), because
  eight faces cover less than twenty of the same reach.

Each stand keeps its trees, positions, sizes and colours. Only its geometry is
swapped, when the camera has moved 500 m and the stands' ranges are rechecked
anyway. The near broadleaf is now drawn indexed: 22 shared vertices instead of
84 face corners. It is the same 28 triangles, normals and colours, checked by
expanding both geometries and comparing every attribute (difference 0).

![Distant woods from the default start, before (top) and after (bottom), 2× zoom](forest-lod/far-woods-before-after.png)

## Measurements

From the default free-flight start, 93 of 128 stand meshes (39,191 of 57,057
trees) use the far shapes. In the same page and paused frame, I alternated the
all-near and near/far geometries. Each sample is `render` plus a 1-pixel
`readPixels`, in headless Chromium with SwiftShader at 1600 × 900, quality High.

| Frame | All near | Near/far | Change |
| --- | ---: | ---: | ---: |
| Default start, triangles drawn | 683,177 | 643,887 | −5.8% |
| 2.6 km aerial view, triangles drawn | 789,889 | 750,499 | −5.0% |
| Default start, median frame (3 pairs) | 3,154 ms | 3,099 ms | −1.7% |
| Aerial, median frame (3 pairs) | 3,032 ms | 2,955 ms | −2.5% |
| Chase view at 160 × 83 (vertex-bound), median (5 pairs) | 1,112 ms | 1,048 ms | −5.8% |

Pixels: from the start, 4,649 pixels changed (0.35% of the frame), and only 25
by more than 40/255. The changed pixels' mean colour moved by under one level
(100.4, 123.3, 98.5 → 101.0, 123.7, 98.9). From the aerial view, 3,080 pixels
changed and 11 by more than 40/255.

The indexed broadleaf does not change timings in SwiftShader, which shades
every face corner either way. GPUs with a post-transform vertex cache run its
vertex shader up to about 3.8× fewer times per tree.
