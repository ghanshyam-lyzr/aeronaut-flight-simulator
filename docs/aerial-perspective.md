# Aerial perspective

Distant ridges now recede into blue, as they do in real mountain air: a thin layer of scattered blue light thickens with distance, from 4 km out to its full strength (a quarter of the colour) by 25 km. Looking towards the sun the haze stays warm, as before. It works on clear days too, when the haze itself is light. At golden hour the far hills and lake turn lavender-blue under the warm sky instead of the same flat peach as the near haze. Under overcast they turn a cool blue-grey.

## How it works

The shared fog chunk in `src/world.js`, used by every fogged material, adds two things. First, a mix towards the haze colour shifted to blue (`AERIAL.tint`), by `AERIAL.amount` × a distance ramp (`AERIAL.near` to `AERIAL.far`) × how far the view points away from the sun. Second, the same blue shift on the haze itself. Because the blue is a proportion of the haze colour, each weather keeps its own character.

## Cost

A smoothstep and two mixes per fogged pixel. No draws, textures or passes added.

## Before and after

Golden hour from 2.7 km, looking down the valley away from the sun (debug render of the real `createWorld`):

![Before](aerial-perspective/before-golden.png)
![After](aerial-perspective/after-golden.png)

From the game's default start, clear: the head of the valley and the distant clouds take a light blue cast.

![In game, clear](aerial-perspective/in-game-clear.png)
