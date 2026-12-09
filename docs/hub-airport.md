# Calmeterre International as a hub airport

Calmeterre International is drawn as a major hub by `src/hub-airport.js` (`buildHub`). `world.js` calls it, as `hubField`, for any field with a `parallel` runway.

| | Before | After |
| --- | --- | --- |
| From the north-east, 650 m up | ![before](hub-airport/before-overview.png) | ![after](hub-airport/after-overview.png) |
| The apron | ![before](hub-airport/before-apron.png) | ![after](hub-airport/after-apron.png) |
| A 2.8 km final to 01 | ![before](hub-airport/before-final.png) | ![after](hub-airport/after-final.png) |

## What is there
- **Two parallel runways**:
  - 01R/19L is the original 3,200 × 45 m runway.
  - 01L/19R is new: 2,800 × 45 m, 1 km to the west.
  - Both have L/R designators, threshold bars, touchdown zones, aiming points, centrelines and edge lines, shoulders, white centreline lights, and PAPIs at each touchdown zone.
  - The parallel has its own edge, threshold, end and approach-light halos with the sequenced flasher.
- **Taxiways**:
  - A runs east of the main runway and B between the runways.
  - Nine connectors link them, crossing the runways.
  - All have yellow centrelines and blue edge lights.
  - At every runway crossing there are hold-short bars 75 m from the runway's centreline, with a red sign.
- **The apron**: two piers out from a 1 km glazed terminal under a vaulted roof. Each pier has six gates with jet bridges, and a **737 parked nose-in at every gate**, using the game's own 737 model baked once and instanced. Stands have lead-in lines.
- **Ground services**: tugs, fuel trucks, buses and baggage-cart trains on the apron.
- **Other buildings**: a 62 m control tower with a glazed cab and a mast, a cargo apron with two sheds, and three maintenance hangars.

## Terrain and flight
- **The airport model**: the field's `parallel` (`airports.js`) widens its `footprint`, so the grading flattens the ground under both runways and the whole apron. The terrain, in JS and in WebAssembly, is graded from it. You can land on 01L/19R in free flight.
- **Missions and selection**: they still use the main runway (01/19). Making the parallel selectable is the next milestone.
- **Hold-short and road gaps**: protected-area tests and the road gaps cover the larger footprint. The Ligne de la Calme stays clear, about 600 m west of the parallel.

## Cost
- Static parts are merged per material (`batchStatic`).
- Lights, vehicles and the parked airliners are instanced: one draw per material for all 12 aircraft.
- Like every field, it is undrawn beyond 40 km, except its light halos.

## Milestone 2: traffic, paving, floodlights and signs

| | Before | After |
| --- | --- | --- |
| Beside 01R, mid-morning | ![before](hub-airport-2/before-runway.png) | ![after](hub-airport-2/after-runway.png) |
| Behind a 1.8 km final | ![before](hub-airport-2/before-final.png) | ![after](hub-airport-2/after-final.png) |
| The apron | ![before](hub-airport-2/before-apron.png) | ![after](hub-airport-2/after-apron.png) |

- **Traffic** (`HUB_TRAFFIC`, `routeLegs`, `trafficPose`): three airliners run loops, each a few minutes long.
  - One departs from a remote stand, taxis down taxiway A, lines up on 01R, rolls, rotates at about 76 m/s and climbs out to the north.
  - One flies a 3° approach from 12 km to 01R, rolls out, vacates and taxis to a stand.
  - One lands on the parallel 01L, vacates onto taxiway B, crosses 01R at the hold bars and parks.
  - Speeds change evenly along each leg. The nose follows the motion, pitches up with the climb, and sits a couple of degrees nose-up on final.
  - They are instanced from the same baked 737 as the parked airliners and moved each frame by the field's `animate(time)`.
- **Paving**: the apron and cargo apron are jointed concrete slabs, 5 m square, with grain and stains. Taxiways are asphalt with a worn centre lane. Both are canvas textures tiled every 20 m (`PAVE`).
- **Floodlights**: five masts along the apron, each with a bank of lamps.
- **Signs**: readable taxiway signs beside taxiway A at its junctions. Location signs are yellow on black, direction signs black on yellow, and runway signs white on red.

