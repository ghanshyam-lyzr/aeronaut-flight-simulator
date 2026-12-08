# Sun glare

When the sun is in view, it now has a soft warm glow around it, and a faint chain of hexagonal lens ghosts runs from the sun through the centre of the view, as through a real camera or a windscreen. It is strongest at golden hour, when the low sun often sits ahead. Mountains and the aircraft hide it: the flare tests the depth buffer at the sun, so it vanishes the moment a ridge covers the sun. Overcast skies have no visible sun and no glare.

## How it works

`src/sun-flare.js` builds a three.js `Lensflare` from three canvas textures: glow, ring and hexagonal ghost. `src/world.js` places it 60 km from the aircraft along the sun's direction, behind all terrain but inside the 65 km far plane. It takes the sun's colour times a per-weather strength (clear 0.8, golden 1, overcast 0) and scales its elements with the view's pixel height, so it looks the same on high-DPI screens.

## Cost and quality presets

- **Performance (low):** off.
- **Balanced and High:** nothing while the sun is off screen (the flare returns before drawing). With the sun in view, two 16×16 framebuffer copies and 9 small extra draws. In the golden-hour chase view below, draw calls went from 196 to 206.
- The software renderer here cannot measure frame time, so no FPS claim is made.

## Before and after

Golden hour, chase camera, High, on final for Orvane Regional runway 32 (heading 318°, towards the setting sun):

![Before](sun-flare/before-golden-chase.png)
![After: glow on the sun and faint ghosts across the view](sun-flare/after-golden-chase.png)
