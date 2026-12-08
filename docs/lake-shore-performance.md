# Lake shore depth from the drawn terrain

Near shores, within 11 km of the camera, the lake shader colours its shallows and
foam by water depth. It used to get that depth by evaluating the whole procedural
terrain function, the GLSL twin of `groundHeight`, for each water pixel inside a
branch. The software WebGL renderer used for these measurements paid for that
call on every water pixel, whether or not the branch was taken. Removing just
that call from an otherwise unchanged shader took a runway-side frame from about
2.38 s to 1.83 s.

The lake now reads the terrain heights that are actually drawn, from two
half-float textures with one texel per terrain vertex:

- **coarse:** 417², every tile's 338 m vertices, filled at startup in about 10 ms;
- **full:** 1,665², a tile's 84.6 m vertices, written when the tile gets its
  full-detail mesh, about 0.1 ms per tile, and uploaded as that tile's rows only.

The shader interpolates the same two triangles per quad the terrain mesh draws.
It uses the full grid where the tile is written and the coarse grid otherwise, so
the shallows and foam follow the shoreline on screen. The deep-water rules, the
11 km range and every colour are unchanged. The terrain height function is no
longer part of the lake shader. The two textures use about 5.9 MB of GPU memory.

`tests/shore-heights.test.js` checks where each vertex lands in both grids, that
tiles share their edge texels, and that a later tile uploads only its own rows. In
the browser, I read the full texture back after tiles were written both before and
after the first upload. It matched the CPU copy texel for texel (423,177 written
texels).

## Measurements

Same page and paused frame, alternating the previous shader (rebuilt in the page
with `groundHeight`) and this one on the same lake. Time is `renderer.render` plus
a 1-pixel `readPixels`. Headless Chromium, software WebGL (SwiftShader), 1600 × 900,
quality High, two-CPU sandbox.

| Frame, median | Previous | Drawn heights | Change |
| --- | ---: | ---: | ---: |
| Above Alpine Field, looking over the shore (4 pairs) | 2,098 ms | 1,913 ms | −9% |
| 350 m over Lake Azure (3 pairs) | 2,421 ms | 1,822 ms | −25% |
| 60 m over the eastern shore (3 pairs) | 2,430 ms | 1,793 ms | −26% |

Every new sample was faster than every previous sample. Hardware GPUs normally
skip a branch no pixel in a group takes, so their gain depends on how much
shallow water is on screen. In the eastern-shore frame, 8% of pixels changed,
and only one by more than 20/255.
