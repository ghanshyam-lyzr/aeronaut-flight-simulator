# Faster to the main menu

![Load timeline, before and after](load-timeline.png)

Two of the dearest pieces of start-up work no longer block the first frame:

- **Alpine Field's parked aircraft** (about 120 instanced models of eight types, each baked
  from the full aircraft and drawn into card impostors) are built behind the main menu, as the
  other fields already were. The menu draws only its hangar, and `world.finish()` builds whatever
  is still waiting before any flight, so every flight starts with them parked as before.
- **The trees' atlas** (about half a second of canvas painting) is painted in a worker,
  `src/tree-atlas-worker.js`, with an OffscreenCanvas while the world is built. Its pixels go into
  the same texture when they arrive. Until then the texture is clear, so no tree draws a black card.
  If the worker or OffscreenCanvas is missing, or the pixels are still on their way when
  `finish()` runs, the atlas is painted on the main thread as before.

## Measurements

Production build (`vite preview`), headless Chromium with software WebGL, 1280×720, localStorage
cleared (a first visit). Three loads of each build, alternating. Times are milliseconds from
navigation to each loading step, medians.

| Step | Before | After |
| --- | ---: | ---: |
| Building the world (Shaping → Rolling out) | 2,052 | 1,095 |
| First frame of the menu (Clearing → Ready) | 2,103 | 1,550 |
| Ready | 4,773 | 3,228 |

In the new build, a flight started with `?start=runway` had every parked type at the fields
(the same instance counts as before) and the tree atlas filled from the worker (texture version 2,
opaque foliage in its cells).
