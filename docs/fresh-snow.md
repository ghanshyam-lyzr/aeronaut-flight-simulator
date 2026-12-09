# Fresh snow under overcast

The snow line used to sit at about 1,580 m whatever the weather. Under an overcast sky, alongside the rain in the valley (rain-shafts.md) and the wet runways (wet-surfaces.md), fresh snow now dusts the mountains 500 m lower. Below the usual line it is a thin, patchy cover on the gentler ground, so the upper slopes look freshly whitened rather than buried. Clear and golden-hour weather keep the usual snow line.

## How it works

The terrain shader's snow mask in `src/world.js` takes a uniform, `alpineSnow`, set per weather from `FRESH_SNOW` (overcast 1, otherwise 0). It lowers the snow line by `FRESH_SNOW.drop` (500 m) at its foot and half that at its top. Between 1,500 m and 1,700 m the dusting fades in, its cover broken up by the existing grain and detail noise. Snow still slides off slopes steeper than before.

## Cost

One uniform and a few ALU operations per terrain pixel. No new draws, textures or passes (draw calls unchanged: 209 in the chase view below).

## Before and after (overcast, the game's default start)

Chase view:

![Before](fresh-snow/before-chase.png)
![After](fresh-snow/after-chase.png)

Orbit view:

![Before](fresh-snow/before-orbit.png)
![After](fresh-snow/after-orbit.png)
