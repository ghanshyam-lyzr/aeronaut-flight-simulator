# Cloud variety

All 110 clouds used to be the same puffy sprite. The sky now mixes three kinds, and the mix follows the weather:

- **Cumulus:** the original puffy cloud (height 0.4 × width).
- **Towering cumulus:** a flat-bottomed base with narrowing tiers of puffs rising from it (0.62 × width). Most common on clear days (22%).
- **Stratus:** long, thin, overlapping sheets (0.2 × width). Most common under overcast (55%).

| Weather | Towering | Stratus | Cumulus |
|---|---|---|---|
| Clear | 25 | 13 | 72 |
| Golden hour | 19 | 24 | 67 |
| Overcast | 9 | 58 | 43 |

## How it works

`src/world.js` draws two more canvas textures from their own random sequence, so nothing else in the world moves. Their puffs sit in the same part of the texture as the original cumulus, so the cloud lighting (bellies, sunlit side, lining) and the cloud shadows read them the same way. `cloudKind(index, weather)` picks each cloud's kind from a fixed hash of its index, so a cloud is always the same kind in the same weather. A cloud only changes kind when the weather does; `setWeather` then swaps the sprite's texture and height. Footprints and positions are unchanged.

## Cost

Two more 1024×512 textures, uploaded once. No change to draw calls, shaders or per-frame work.

## Before and after

Debug renders of the real `createWorld` from 1.2 km, looking up the valley.

Clear: a towering cumulus rises on the left.

![Before](cloud-variety/before-clear.png)
![After](cloud-variety/after-clear.png)

Overcast: thin stratus sheets spread across the sky.

![Before](cloud-variety/before-overcast.png)
![After](cloud-variety/after-overcast.png)
