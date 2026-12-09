# Water that reflects (milestone 1)

The lake used to reflect a flat sky-coloured gradient. It now mirrors the world: the mountains, their snow and rock, the clouds and the sky appear upside down in it, gently broken up by the swell. The lake fills half of the game's opening view, so the whole scene changes.

## How it works

`src/water-reflection.js` is a planar mirror for the water level, adapted from three.js's Reflector. Just before the water draws (`lake.onBeforeRender`), the scene is drawn again into a half-float texture:

- **Mirrored camera:** the view comes from the camera mirrored in the water plane.
- **Nothing from below the surface:** an oblique near plane at the water (Lengyel's method) clips everything beneath it.
- **Water shader:** `src/world.js` samples the texture projectively. The swell bends it, more near the camera than far off where it flattens. A Fresnel term decides how much mirror and how much water colour shows, with a calm lake mirroring a little more than glass.

## Cost and quality presets

- **Performance:** no reflection; the water is as before (the `WATER_REFLECTION` define is off and the pass never runs).
- **Balanced:** reflection at 30% of the view's resolution.
- **High:** reflection at 50%.

The mirror pass leaves out the tree instances, keeps the shadow maps from the main pass, and is skipped when the camera is under the surface. The extra pass costs roughly a second scene draw at reduced resolution; the performance lane may want to trim it further.

## Before and after (clear, High; default start)

Chase view:

![Before](water-reflections/before-chase.png)
![After](water-reflections/after-chase.png)

Orbit view:

![Before](water-reflections/before-orbit.png)
![After](water-reflections/after-orbit.png)

Golden hour:

![Golden hour](water-reflections/after-golden.png)

## Next milestones

Wakes behind the boats, shoreline foam that follows the waves, and depth colour with the lake bed visible through shallow water.
