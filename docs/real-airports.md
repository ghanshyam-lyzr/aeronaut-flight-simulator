# Real airports everywhere

Every field but the hub is dressed by `src/airfield-dressing.js` (`dressField`), which `world.js` calls for Alpine Field and every network field.

| | Before | After |
| --- | --- | --- |
| Alpine Field, the default start | ![before](real-airports/before-alpine.png) | ![after](real-airports/after-alpine.png) |
| Orvane Regional | ![before](real-airports/before-orvane.png) | ![after](real-airports/after-orvane.png) |
| Verdance Meadow, a grass strip | ![before](real-airports/before-verdance.png) | ![after](real-airports/after-verdance.png) |

## What every field gets
- **Parked aircraft** that suit it (`PARKED`, `parkingSpots`): the game's own models, baked once and instanced by `src/parked-aircraft.js` (`bakedAircraft`, `parkAircraft`). They stand in a row down the apron, noses toward the runway, between the taxi lane and the buildings.
  - Alpine Field: Mira T2s, a bush plane, a commuter, a utility and a biplane.
  - Orvane: a regional jet, commuters, a trainer and a utility.
  - Aurin Côte: a 737, regional jets and a commuter.
  - Grass and mountain strips: biplanes, ultralights and bush planes.
- **Paved fields**:
  - a jointed concrete apron
  - a full parallel taxiway with centreline and end connectors, where there is room between the runway and the apron
  - yellow centrelines and hold bars on the taxiway stubs
  - PAPIs at both ends
- **Lit fields**: blue taxiway edge lights, and a beacon on a mast by the buildings.
- **Fuel**: a tank on a pad with a pump under a canopy at the apron's end, and a bowser at the bigger fields.
- **The windsock** gets its segmented circle.

## Trees off the runways
Groves, woodland fill, hedgerows and farms kept clear of every field except Alpine Field, where trees had grown up beside, and even on, the runway. `NETWORK` in `world.js` now includes Alpine Field; the original core forest still keeps its own ellipse round it.

Tests: `tests/airfield-dressing.test.js`.

## Milestone 2: circuit traffic at every field

Every field but the hub now has one of its own light aircraft flying circuits all day
(src/circuit-traffic.js): it leaves its stand, taxis out, back-tracks to the threshold,
takes off, flies upwind, crosswind, downwind, base and final, lands, rolls out, taxis
back and parks, banking into each turn. Each field's circuit is laid out for it: the
end nearer the apron first, then both sides of the runway, 700 to 1,200 m wide and
300 to 560 m high, and the first that keeps 80 m over the terrain all the way round
(60% of its height low on the climb-out and final) wins. A field with none gets no
circuit traffic.

| Before | After |
| --- | --- |
| ![Before](real-airports-2/before.png) | ![After](real-airports-2/after.png) |

A bush plane turning base in the valley at Col de Brume:

![Circuit at Col de Brume](real-airports-2/circuit-col-de-brume.png)
