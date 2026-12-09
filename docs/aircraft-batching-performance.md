# Batch the Vela's and the 737's fixed parts

The Vela J8 (the default aircraft), the Boeing 737-800 and the fighter were built from many
small meshes, and each was drawn twice on High: once in view and once into the
shadow map. Most of those parts never move relative to the frame they hang from,
which is the airframe or one moving pivot (a control surface, spoiler, gear leg
or reverser sleeve).

`batchStaticMeshes` (`src/static-batch.js`) merges a frame's own fixed meshes
into one mesh per material and shadow flags, in that frame's coordinates. Every
frame keeps its pivot, so surfaces, gear, spoilers and reversers move exactly as
before. Left as they are:

- anything the model moves, flashes or hides itself: the fans, and the 737's nav
  bulbs;
- named parts (doors, tyres, the reverser cascade), which tests and effects find
  by name;
- textured or transparent parts (decals, heat glow, glass);
- parts with their own render order or culling.

A mirrored part (negative scale) is re-wound when it is baked, so its faces stay
the right way out. The paint roles are unaffected: they bind materials, and
merged parts keep theirs.

| Meshes | Before | After |
| --- | ---: | ---: |
| Vela J8 | 79 | 34 |
| Boeing 737-800 | 123 | 65 |
| Fighter | 86 | 38 |

## Same triangles

For each aircraft, every visible triangle was taken into airframe space (corner
positions and normals, winding kept), keyed by material type, colour, side,
transparency, vertex colours and shadow flags, then compared as sorted lists
before and after:

- Vela: 63,416 triangles before and after. 24 differ only by rounding in the
  third decimal (at most 0.001 m, or 0.00001 of a normal), from baking transforms
  into 32-bit vertices.
- 737: 84,784 triangles before and after. 74 differ the same way, also at most
  0.001.

`tests/vela-geometry.test.js` pins a hash of the Vela's construction. It was
re-recorded for this change on that evidence.

## Browser

These checks used the dev build in headless Chromium with SwiftShader, at
1600 × 900 and quality High. The Vela was built fresh on Alpine Field's runway,
with its fans unturned, and seen from a fixed close camera.

- **Draw calls:** 319 → 274.
- **Image:** 1 pixel of 1,328,000 differs, and by under 30/255.

The fighter was batched the same way afterwards. All 45,592 triangles match; 44
differ by at most 0.001 from rounding. On the runway, from a fixed close camera,
draw calls went from 316 to 277 and visible fighter meshes from 71 to 32. The
aircraft's pixels are identical; the 30 pixels that changed belong to the
time-driven runway-end lights.
