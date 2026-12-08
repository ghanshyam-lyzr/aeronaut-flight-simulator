# Cloud shadows

The clouds in the sky now cast soft shadows on the mountains, the forest and the lake. The shadows lie where the sun puts them: almost beneath each cloud at midday, long and offset towards the far side at golden hour. They only take away direct sunlight, so the light from the sky still fills them and they never go black.

## How it works

`src/world.js` paints each drawn cloud's footprint (seven soft puffs per cloud, the same every time) into one 1024×1024 coverage map that spans the whole 140.8 km world, about 137 m per texel. The map is redrawn only when the graphics quality changes which clouds are drawn, so a shadow never appears without its cloud. The terrain, the tree instances and the lake look up that map where their ray towards the sun crosses the cloud layer (3,300 m) and dim direct sunlight by the coverage times a per-weather strength: 0.62 clear, 0.5 golden and 0.3 overcast, where light is already diffuse. On the lake, the water body darkens a little and the sun glint much more.

## Cost and quality presets

- **Performance (low):** off. The shader code is compiled out with the `CLOUD_SHADOWS` define, so this preset pays nothing.
- **Balanced and High:** one texture fetch and a few multiplies per terrain, tree and water pixel. No new meshes, draw calls or render passes: it only adds code to materials that were already drawn.
- One 4 MB canvas texture, uploaded at start and on a quality change.

The sandbox's software renderer (SwiftShader, about 1 FPS) cannot measure frame time meaningfully, so no FPS claim is made.

## Before and after

Clear skies, orbit camera, High quality, 1280×800. The left valley wall and the lake now carry the shadows of the clouds overhead:

![Before: evenly lit valley](cloud-shadows/before-clear-orbit.png)
![After: cloud shadows on the slopes and the lake](cloud-shadows/after-clear-orbit.png)

Golden hour, the long low-sun offsets:

![Before: golden hour](cloud-shadows/before-golden-orbit.png)
![After: golden hour with cloud shadows](cloud-shadows/after-golden-orbit.png)

The clouds are billboards that turn to face the camera, so a shadow matches its cloud's position and size, not the exact outline seen from every angle.
