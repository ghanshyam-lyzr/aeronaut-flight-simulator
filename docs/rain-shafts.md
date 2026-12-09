# Rain shafts

Under overcast skies, soft grey curtains of rain now hang from the clouds down to the valley floor and the lake. Every towering cloud rains, and about a third of the others. At golden hour the towers trail virga: rain that evaporates partway down and never reaches the ground. Clear skies stay dry.

## How it works

`src/rain-shafts.js` hangs one quad below each raining cloud. It starts just inside the cloud's lower puffs, is about 40% of the cloud's width across, and reaches to sea level, where the terrain in front of it hides the rest. The quads turn only about the vertical to face the camera, so a curtain always hangs straight, with a slight lean as if falling through moving air. The fragment shader gives it soft wandering sides, a fade under the cloud base, soft streaks drifting slowly downward, and for virga a fade-out partway down. The haze thins distant shafts like everything else.

`rainReach(index, kind, weather)` decides which clouds rain and how far down, from a fixed hash, so the same clouds rain each time. Shafts are re-chosen when the weather or the quality changes; only clouds that quality draws can rain.

## Cost and quality presets

- **Performance (low):** none.
- **Balanced and High:** one instanced transparent draw (230 → 231 calls in the view below) of at most one quad per raining cloud. There is no per-frame work beyond a time uniform.

## Before and after

Overcast, from 1.2 km over the valley (a debug render of the real `createWorld`):

![Before](rain-shafts/before-overcast.png)
![After: rain falling to the lake](rain-shafts/after-overcast.png)

From the game's default start at golden hour, virga trails under the towers far up the valley (captured before the streaks were softened):

![Virga at golden hour](rain-shafts/golden-virga-chase.png)
