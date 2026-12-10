# Airports at night

At dusk and night a lit field now reads as an airport, not just two lines of runway lights.
- **PAPIs** (runway-glow.js): four glowing units left of each touchdown zone. Each shows white from above its angle (3.5°, 3.17°, 2.83°, 2.5°) and red from below, so on a 3° path the pilot sees two white and two red.
- **Taxiways** (airfield-dressing.js, hub-airport.js): every edge light glows blue and the centrelines green, along the parallel taxiway and the stubs. At Calmeterre all of taxiways A and B and the runway centrelines glow too.
- **Beacons**: each lit field's beacon flashes white and green in turn, half a turn apart (a `rate` per light in the glow shader).
- **Floodlit aprons** (airport-night.js): masts along each apron's runway side, their lamps glowing, throw pools of sodium-white light across the concrete, one mesh a field. Calmeterre's five masts light its stands.
- **Glazing**: terminal, tower and hangar glass glows warm from inside, at every field and at the hub.

world.js sets the night level with the towns' windows: 0 by day, 1 after dusk, and on in the golden-hour preset. Unlit strips stay dark. Everything new at a field draws in the field's single points draw, plus one pool mesh.

| Before | After |
| --- | --- |
| ![](airports-at-night/before.png) | ![](airports-at-night/after.png) |
| ![](airports-at-night/before-approach.png) | ![](airports-at-night/after-approach.png) |
