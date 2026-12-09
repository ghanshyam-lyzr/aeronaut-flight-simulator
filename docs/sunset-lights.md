# The towns light up at the golden hour

Lane goal 4, night lights, was to pair with a day/night cycle that has not yet arrived. Rather than wait, the towns now light up at the game's own sunset: the golden-hour weather preset. When a day/night cycle lands, the same switch binds to its night.

| Before | After |
| --- | --- |
| ![](sunset-lights/before-skyline.jpg) | ![](sunset-lights/after-skyline.jpg) |
| ![](sunset-lights/before-old-town.jpg) | ![](sunset-lights/after-old-town.jpg) |

- **Lit windows.** Every facade tile (`facadeTexture` in `src/city-scenery.js`) now marks its window panes in the alpha channel: the panes of the punched, timber, stone and curtain-wall tiles and the shopfronts' plate glass, never frames, doors, walls or sheds. The facade shader multiplies the wall by the tile's colour as before and takes the pane mask from its alpha; a hash of the window's own index and the building's position leaves 45% of windows dark, and the rest glow warm (`WINDOW_GLOW`) by the shared `lit` uniform. The city's blocks and towers, the kit's chalets, farmhouses and villas, the shops and the shore hamlets all share it.
- **Lamps.** Every lamp in the city and the villages carries a soft point of light 4.3 m up its post (`lampGlow` in `src/lighting.js`): one additive points draw per scenery group, sized in metres, its opacity following `lit`. The mast's beacon already pulsed.
- **The switch.** `setLit(value)` in `src/lighting.js` sets the uniform and every lamp's opacity; `setWeather` in `world.js` calls it with 1 for the golden preset and 0 otherwise. `window.aeronaut.setWeather(preset)` is exposed for screenshots and scripts.

`tests/lighting.test.js` proves the pane shares of every tile (and that doors and sheds stay opaque), the shader's uniform and seeding, the lamp lights' opacity following `setLit`, and one points draw per group with a light per lamp. `npm test`, `npm run test:wasm` and `npm run build` pass; reviewed in the browser over Calmeterre's skyline and old town in the golden preset (above).
