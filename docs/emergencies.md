# Emergencies

Six missions where something fails in flight. The run raises the failure at its moment (seconds in, or once a
climb objective is next): the engine stops over the Narrows or the lakes or the isles, the electrical system dies
over the plateau, the engine quits right after take-off, the airliner's flaps jam on the way into Calmeterre. A
MAYDAY strip appears on the mission card, the radio offers the Mayday call in red (press X), and the tower names
the nearest of the mission's fields, gives the heading and distance, and clears you to land on any runway. The
divert objective judges the landing there like any landing. Emergencies pay the most (₣ 11,000 base), carry a
frightened passenger or two, and count toward ratings like any mission.

| Before: a mission in flight | After: the engine fails, the MAYDAY strip and the red call |
| --- | --- |
| ![before](emergencies/before-flight-1280.png) | ![after](emergencies/after-mayday-1280.png) |

![After the call: the divert to the field ATC named](emergencies/after-divert-1280.png)

## The missions

| Mission | Aircraft | What fails, when | Divert to |
| --- | --- | --- | --- |
| Engine failure over the Narrows | Mira T2 | engine, 20 s in | Serein Lakeside or Alpine Field, whichever is nearer |
| The impossible turn | Mira T2 | engine, once *Climb to 250 m* is the objective | Alpine Field (ahead or the turn back) |
| Lights out over the plateau | Merla D4 | electrical, 30 s in (two minutes of battery) | Orvane Regional or Brume Col |
| Dead stick over the lakes | Brenta B6 | engine, 15 s in | Mille Lacs |
| Flaps jammed at Calmeterre | 737 | flaps, 20 s in | Calmeterre International |
| Engine failure over the isles | Brenta B6 | engine, 15 s in | Île Haute or Île aux Phoques |

## Where it lives

| File | What |
| --- | --- |
| `src/mission-catalog.js` | Kind `emergency`; `mayday()` and `divert(airports)` objectives; `emergency(failure, { after, atObjective, cause, label, warning })` on the mission; `missionDestination` and `missionFields` know diverts. |
| `src/mission.js` | `update()` raises `run.emergency` and an `emergency` event; `mayday` is judged by the radio's flag (`setContext({ mayday })`); `divert` picks the field the radio named (`divertField`) or the nearest candidate (`nearestAirport`) and judges it as a landing. |
| `src/atc.js` | `declare({ field, failure, pob, type, state, wind }, time)`: the `emergency` phase, the Mayday call offered (sent at once on auto), the tower's reply with field, distance, heading and runway, a vector call near the field, and the fire service on the ground. `snapshot()` carries `mayday` and `emergency`. |
| `src/main.js` | On the event: `systems.fail`, the divert field chosen, `atc.declare`, the MAYDAY strip and toast; the context flags `mayday` and `divertField`; the red Mayday prompt. `window.aeronaut.getEmergency()`, `skipMission(seconds)`. |
| `src/mission-screens.js`, `src/mission-map.js` | Brief lines and card cues for `mayday` and `divert`; the map and the nav target follow the chosen field. |
| `src/career.js`, `src/payload.js` | ₣ 11,000 base pay; one or two passengers who want a smooth ride. |
| `tests/emergencies.test.js` | The catalog rules, the trigger and the judging, the field choice, the radio's Mayday exchange. |
