# Mission system

Free flight alone gets old. The mission system gives every flight a goal: a catalog of 29 scored missions of six
kinds across the whole world, each with a briefing, objectives shown on the card and in the world, a score out of
1,500 with stars, and a result card. Bests are kept on this browser.

![Flight deck before and after](mission-system/before-flight-deck-1280.png)
![A cargo run from the runway](mission-system/after-flight-deck-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/mission-catalog.js` | The missions as data: kinds, briefings, aircraft, starts, objectives, par times and limits. Heights come from the terrain function at build time. |
| `src/mission.js` | `MissionRun`: judges the objectives in order from the flight state, enforces the limits, scores a finished run. |
| `src/mission-markers.js` | three.js markers: a beacon (ring and beam of light) per waypoint, gate frames, landing circles. The next objective is chartreuse. |
| `src/mission-progress.js` | Bests per mission in `localStorage` (`aeronaut-missions`), and the totals the Missions screen shows. |
| `src/mission-screens.js` | The words and markup: the Missions screen, a brief, the in-flight card and the result. DOM-free. |
| `src/activities.js` | A mission is one more scored activity (`kind === 'mission'`); starting one ends the others and vice versa. |
| `tests/missions.test.js` | Catalog validity (ids, aircraft fit, terrain clearance under every gate and leg), each objective kind, limits, scoring, progress and screens. |

## Kinds and missions

- **Cargo runs** (6): runway departure, beacons along the route, a landing at the destination. Plateau freight,
  Down the Rampe, Grass strip supplies, Coast express, Glacier mail, Highland run.
- **Sightseeing tours** (6): beacons past landmarks, some under a ceiling. Lake Azure loop, Serein lighthouse tour,
  Aurin coast, Val Verdance heritage, Glacier flight, Observatory flight.
- **Races** (4): gates in order, front to back, as the checkpoint course judges them. Azure sprint (8 low gates),
  Serein circuit (a ring of 8), Calme river run (fighter, 7 gates), Tableland slalom (6).
- **Landing challenges** (5): a short final onto the hardest strips. Pic Blanc, Col de Brume, Col de Vauclair,
  Over the water (Aurin Estuary 09), Big jet short shore (a 737 at Serein Lakeside).
- **Helicopter rescues** (5): a beacon, a held hover or a set-down on a ledge, and a set-down on the apron.
  Mont Argent, the Northern Pass refuge, Lighthouse supply, Gorge extraction, Three Sisters tiltrotor.
- **Aerobatic routines** (3): figures judged from attitude (roll: past 75°, through inverted, level; loop: past 60°
  nose up, over the top, down the back, level), a climb, and a landing. Silex routine, Victory roll, Interceptor climb.

## Starting one

- **Missions** in the top bar, the *Missions · 29 to fly* entry on the flight card, *Missions* in Explore and in the
  phone menu all open the Missions screen: totals, then every kind with its cards (kind, difficulty, name, tagline,
  region, the aircraft it was written for, par or best). A card opens the brief.
- The **brief** names the kind, difficulty, region, length and par, the text, the aircraft (with *Switch to the …*
  when another is selected), the numbered objectives, the limits and the scoring. *Start the mission* starts it;
  an aircraft the mission cannot take (a helicopter on a race, a trainer on a rescue) gets the reason instead.
- `?mission=<id>` starts a mission on load, switching to its aircraft when the selected one cannot fly it.
- Starts: on the runway threshold (cargo, some tours, the Victory roll), in the air lined up with the first
  objective with flight assist on (tours, races), on a short final (landing challenges), or in a hover over the apron
  (rescues). Aerobatic air starts are manual.

## Flying one

- The card shows the kind, the mission name, *n / total · objective*, pips, mission time, the next reading (distance
  to the beacon or gate, hover held, altitude, figure step, runway left), a cue (turn, climb, slow down, line up,
  flare) and the objective line. Each objective passed shows a toast with its split and the next objective.
- World markers: beacons are a ring at the waypoint's height with a beam of light to the ground; gates are frames;
  hover and set-down spots are rings on the ground with a pole. The next one is chartreuse, later ones ivory,
  passed ones disappear.
- A mission that lands somewhere selects that field, so the navigation map and the glide-path lights point at it.
- Limits end an attempt: a crash; the ceiling (8 s above it) on the low tours; the safety floor (3 s below 300 m
  AGL) in aerobatics; landing before the objective; out of time (three times par). Changing aircraft cancels.
- Landing judgement is the landing mission's, loosened for the destination: anywhere on the runway, gear down,
  sink under the aircraft's limit, within 15° of the runway, level, then stopped for 2 seconds on the runway.
  Helicopters set down anywhere on the field.

## Scoring

500 for finishing, up to 500 for time (full inside par, nothing at twice par), up to 500 for precision (the landing's
sink, centreline and alignment; otherwise 500 less 50 per gate missed), less 40 per hard pull over 3.2 g and 60 per
stall, capped at 400. Three stars from 1,350, two from 1,050, one for finishing. The result card shows the score,
stars, time against par, precision and penalties; a failed run shows the reason and how far it got.

## Verified

`npm test`, `npm run test:wasm` and `npm run build` pass. In the browser (software WebGL, 1280×720): the Missions
screen, a brief, a cargo run from the runway, a race start with its gates in view, and a landing-challenge result.
