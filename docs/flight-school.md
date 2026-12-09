# Flight school

Eight graded lessons in the Mira T2 at Alpine Field, one unlocking the next, that teach the game's flying and its
radio: taxi and take-off, straight and level, turns, climbs and descents, the circuit, the radio arrival, slow flight
and a navigation flight. Passing all eight graduates the pilot: a career rating, and the catalog beyond.

![The flight school](flight-school/after-school-1280.png)
![Lesson 1 at the stand](flight-school/after-lesson-1-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/mission-catalog.js` | The lessons are missions of kind `lesson` with a `lesson` number and objectives that carry an instructor `tip`. Lesson 1 starts at the stand. |
| `src/mission.js` | New objective kinds: `steady` (hold height and heading), `turn` (degrees through a banked turn), `descend`, `slow` (below a speed without a stall), `clearance` (a radio flag main.js feeds through `setContext`). |
| `src/flight-school.js` | Lesson status (passed, locked, next), the school summary and graduation, the Missions-screen card and the school screen. |
| `src/career.js` | The *Flight school graduate* rating; lessons pay a little (₣ 3,000 base). |
| `tests/flight-school.test.js` | The ladder, the locks, the graduation rating, the screens, and each new objective kind judged from the flight state. |

## The lessons

1. **Taxi and take-off** (from the stand): call Ground for taxi, taxi to the holding point along the drawn route, get
   take-off clearance from Tower, take off, climb to 600 m. The clearance objectives read the radio's state.
2. **Straight and level**: hold height within 30 m and heading within 10° of where you begin for 40 seconds, twice.
   Drifting out of the band restarts the spell (the card says so).
3. **Turns**: a full turn left, a full turn right, banked between 15° and 45° (two seconds outside the band starts the
   turn again), then straight and level.
4. **Climb and descend**: climb to 1,200 m, hold it, descend to 800 m, hold it.
5. **The circuit**: take off from runway 36 and fly crosswind, downwind and base beacons west of the field, then land.
6. **The radio arrival**: from 8 km south, call inbound, report final and land with the clearance.
7. **Slow flight**: below 55 kt for 30 seconds without a stall, then recover to straight and level; a 250 m floor.
8. **Navigation flight**: runway 18 to Serein Lakeside through the Narrows, and a landing there.

Each lesson is scored as a mission (1,500 points, stars) and recorded with the mission bests; any score passes and
unlocks the next lesson. Starting a lesson switches to the Mira T2. `?lesson=n` starts lesson n.

## Where to find it

The card at the top of the Missions screen (*Flight school · n of 8 lessons passed*, the next lesson named), the
Flight school screen it opens (the ladder: passed with grade, next, locked with what unlocks it), *Flight school*
on the main menu and in the phone menu. `window.aeronaut.getSchool()` returns the summary.
