# Under three seconds to the main menu

![Load timeline over the last two fast-start changes](load-timeline.png)

On a first visit the main menu is ready in 2.96 s, down from 3.44 s on main and 4.77 s before
#409. Three more parts of the world that the menu never shows now wait behind it, built one per
frame like the towns. `world.finish()` builds anything still waiting before a flight.

- **Alpine Field's circuit aircraft.** Its model is baked from the full aircraft. Until the
  aircraft is built, the field's update has nothing to move.
- **The wind farms.** Finding each turbine's clear ground took most of the time.
- **Argent 2000, the ski resort.** Its lift chairs start turning, and its floodlights join
  the towns' night lights, once it is built. The night lights are gathered after everything
  else, as before.

Without workers (Node tests), everything is built at once, as before.

## Measurements

Production build (`vite preview`), headless Chromium with software WebGL, 1280×720,
localStorage cleared. Three loads of each build, alternating. Medians in ms from navigation.

| Step | Main | This change |
| --- | ---: | ---: |
| Building the world | 1,173 | 939 |
| Ready | 3,438 | 2,956 |
| Welcome screen's second frame | 9,343 | 7,506 |

In a flight started with `?start=runway`, both builds had the same scene: 122 wind turbines,
the Argent 2000 group with 9 children, 178 circuit-traffic instances and 395 parked-aircraft
meshes.
