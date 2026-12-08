# Fit the sun's shadow to the aircraft

The aircraft is the only object that casts a shadow, and the sun's target follows
it. The shadow camera nevertheless framed 1,800 × 1,800 m at 2,048² texels, about
0.88 m per texel, so a Vela J8's ground shadow was a blurred smudge. The camera now
frames just the aircraft: the furthest bounding-box corner of its shadow-casting parts from its
origin, times 1.15 for moving parts, plus 2 m, at 1,024² texels. The normal bias
keeps the same size in texels as before. Depth range, depth bias, quality-preset
behaviour (shadows on High only) and every material are unchanged.
`world.fitShadow` runs whenever an aircraft is created.

| Aircraft | Half-width | Texel |
| --- | ---: | ---: |
| Ultralight | 8 m | 0.016 m |
| Vela J8 (default) | 13 m | 0.025 m |
| Orsino R70 regional jet | 25 m | 0.049 m |
| Aven W280 widebody (largest) | 50 m | 0.098 m |

The shadow map has 4× fewer texels (1.05 M instead of 4.19 M). Terrain fragments
outside the small frame skip the shadow-map filtering.

![Before (left) and after (right): Vela J8 on grass beside Alpine Field runway 36](screenshots/aircraft-shadow-fit.png)

## Measurement

The Vela J8 was placed on grass beside Alpine Field runway 36, with a chase-style
camera 20 m behind it and the simulation paused. In the same page, the old and new
shadow settings were swapped on the same light. Each sample is one
`renderer.render` plus a 1-pixel `readPixels`, after one warm-up render per switch.
Two rounds gave 11 alternating pairs and 8 shadows-off samples. Setup: Linux
sandbox with two CPUs, headless Chromium, software WebGL (SwiftShader),
1600 × 900, DPR 1, quality High.

| Frame | Median | Range |
| --- | ---: | ---: |
| Old shadow (±900 m, 2,048²) | 1,375 ms | 1,321–2,193 ms |
| Fitted shadow | 1,267 ms | 1,218–1,742 ms |
| Shadows off | 1,187 ms | 1,148–1,252 ms |

Against the shadows-off frame, the shadow's own cost drops from about 188 ms to
80 ms, and the whole frame from 1,375 ms to 1,267 ms (−8%). These are
software-rendering times. A hardware GPU is much faster, and the share it saves
depends on how much of the screen fell inside the old 1.8 km frame.
