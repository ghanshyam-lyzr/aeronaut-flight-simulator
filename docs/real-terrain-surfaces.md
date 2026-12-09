# Real terrain surfaces (milestone 1)

The ground used to be flat colour from a few noise functions: smooth olive hills, smooth grey cliffs, a smooth beige shore. It is now made of real surfaces:

- **Grass and dry grass:** tufts, hollows and clover over the meadow's colour, which still carries the fields, woods and vineyards.
- **Rock:** cracked, banded and lichen-spotted, projected from three sides so cliffs read as rock faces from any angle.
- **Scree:** loose pebbles and grit on the high slopes.
- **Snow:** drifts and wind ripples.
- **Sand:** ripples and wet patches along the shore.

Each surface has a normal map, so the sun picks out every tuft, crack and pebble.

## How it works

`src/terrain-surfaces.js` synthesises six tileable 512×512 surfaces from seeded periodic noise (value noise, fractal sums, cellular pebbles): an albedo layer and a normal-and-height layer each, packed into two `DataArrayTexture`s with mipmaps. No assets are needed. The terrain shader in `src/world.js` samples them under the `TERRAIN_TEXTURES` define, using the existing slope, height and snow weights:

- **Scales by distance:** fine tiles (6–22 m) near the ground, 9× for the middle distance, and 60× far out, each rotated and offset. The ground shows its grain close up and its patches and banding from cruise height, and no repeat shows.
- **Triplanar rock:** on cliffs, rock is sampled from the three axes and blended by the surface normal.
- **Normals:** each surface's normal map bends the shading normal, which is already shaped by the broad relief bump, blended like the colours.
- **Layers skipped when unused:** a surface with no weight at a fragment isn't sampled.

## Quality presets

- **Performance:** unchanged, the flat procedural shading, and the textures are never synthesised.
- **Balanced and High:** textured. Synthesis takes about 1.5 s once, on the first frame that needs it. The two texture arrays are about 12 MB of GPU memory plus mipmaps.

## Before and after (clear, High, 1280×720)

Approach to Alpine Field over the lake:

![Before](real-terrain-surfaces/before-approach.png)
![After](real-terrain-surfaces/after-approach.png)

Default start, orbit camera:

![Before](real-terrain-surfaces/before-orbit.png)
![After](real-terrain-surfaces/after-orbit.png)

## Milestone 2: mountains that read as rock

The mountains were snow-blanketed hills with grass up their sides. Now:

- **Rock above the meadows.** Above the alpine meadows (from about 1,100 m to 1,650 m) open slopes turn to rock and scree. Where rock meets grass, the rock texture's own relief decides the edge, so it breaks through in outcrops rather than fading in.
- **Rock bands and gullies.** Broken ledges of rock step across the slopes, and a network of gullies is cut into them. Both darken the rock and shape its lighting.
- **Snow-free walls.** Steep faces shed their snow, so dark rock walls stand between the snowfields, as on real Alpine peaks.

The new structure noise uses a hash that stays exact at large world coordinates. A first attempt with the existing sin-based hash broke up into blocky "camouflage" patterns, and snow-filled gullies read as squiggles, so both were changed. All of it is in the textured path: Performance is unchanged.

From 2.7 km over the peaks (debug render of the real `createWorld`):

![Before](real-terrain-surfaces/m2-before-peaks.png)
![After: rock walls between snowfields](real-terrain-surfaces/m2-after-peaks.png)

A mountain flank from 2.2 km:

![Before](real-terrain-surfaces/m2-before-flank.png)
![After](real-terrain-surfaces/m2-after-flank.png)

In the game, default start, orbit camera:

![Before](real-terrain-surfaces/m2-before-game.png)
![After](real-terrain-surfaces/m2-after-game.png)

## Next milestones

Parallax or geometry relief on rock near the camera, textured fields and forest floor, and a dirt surface for paths and field edges.
