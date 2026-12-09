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
