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

## Milestone 2: the long runways and the traffic

- **Centreline lights** on runways of 1,800 m and longer (runway-glow.js `RUNWAY_LIGHTS`), every 30 m. Each spot has two lights, one facing each approach in that approach's colour: white, then red and white in turn over the last 900 m, red over the last 300 m.
- **Touchdown zone** barrettes either side of the centreline over the first 900 m of runways of 2,400 m and longer.
- **The long approach system**: its 1,000 ft crossbar and red side-row barrettes over the inner 270 m.
- **Stop bars**: red lights across every stub at the hold, facing the aircraft coming from the apron.
- **Aircraft lights** (nav-lights.js): every circuit aircraft and every airliner in the hub's traffic carries a red left and green right wingtip light, a white tail light, double-flashing strobes and a red beacon, moved each frame with its pose. One points draw per fleet.

| Before | After |
| --- | --- |
| ![](airports-at-night-2/before.png) | ![](airports-at-night-2/after.png) |

## Milestone 3: pilot-activated lighting at the dark strips

The eight fields without lights of their own now have them, switched off until an aircraft comes near (src/pilot-lighting.js).
- What lights up: edge lights every 60 m, green thresholds facing each approach, red ends facing back down the runway, and a lamp over the windsock.
- When: the lights come on within 5 NM and below 3,000 ft over the field, and stay on until the aircraft is a mile further out, so they never flicker on the boundary.
- The lit fields gain a windsock lamp too.

| Before | After |
| --- | --- |
| ![](airports-at-night-3/before.png) | ![](airports-at-night-3/after.png) |
