# Alpenglow

At golden hour the high snow that faces the low sun now glows pink: the alpenglow of a Swiss evening. It is strongest on the highest summits (fading in from 1,500 m to full at 2,100 m) and on slopes turned straight to the sun. Shaded faces stay cool. Clear and overcast weather are unchanged.

## How it works

The terrain shader in `src/world.js` adds a pink emissive term after the existing snow mask. The term is the snow cover × how squarely the slope faces the sun (`dot(normal, sunDirection)`) × a height ramp × the weather's strength (`ALPENGLOW`: golden 1, otherwise 0). Being emissive, it shows even where the orange sunlight is weak, and the haze still thins it with distance.

## Cost

Two uniforms and a few ALU operations per terrain pixel. No draws, textures or passes added.

## Before and after

Golden hour from 2.2 km, looking across the summits away from the sun (debug render of the real `createWorld`):

![Before](alpenglow/before.png)
![After: pink sun-facing snow](alpenglow/after.png)

In the game, from the default start's orbit camera:

![In game](alpenglow/in-game.png)
