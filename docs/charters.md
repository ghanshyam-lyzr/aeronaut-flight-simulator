# The charter board

Six jobs a day between any two of the world's fields, built as missions at run time: freight (three crates of
alpine cheese, a grand piano, medical supplies on ice) or passengers (two anglers, a wedding party, a mayor late
for a meeting) from one airport to another, in an aircraft that fits both runways, paid by the distance with more
for a short or high strip and a fragile load. Every job is a full mission: take off, fly the halfway beacon on the
longer legs, land at the destination; the brief, the payload on board, the ghost, the result card and the pay all
work as for any mission. The board is drawn from the day's key, so everyone sees the same six jobs, and the first
two leave from your home base. Flown jobs are marked for the day; tomorrow brings six new ones.

| Before: the Missions screen | After: the charter board under the jobs board |
| --- | --- |
| ![before](charters/before-missions-1280.png) | ![after](charters/after-missions-1280.png) |

![A charter's brief](charters/after-brief-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/charters.js` | `charterBoard(day, { home })` (the six jobs: fields, distance, aircraft from the types that suit the distance and both runways, the load, the pay, the par, the mission), the day store on `aeronaut-charters` (`loadCharters`, `saveCharters`, `recordCharter`, `normalizeCharters`), `charterBoardMarkup`. Pure. |
| `src/mission-catalog.js` | Kind `charter`; `buildCharter(spec)` builds the mission from the catalog's own helpers; `registerMissions` and `registeredMissions` keep run-time missions beside the catalog, and `missionById` finds them. |
| `src/career.js` | A mission's own `pay` is its base pay (`payFor`); `PAY_RATES.charter` for the kind. |
| `src/payload.js` | A charter's load is its payload: the crates, or the named passengers. |
| `src/main.js` | Builds and registers today's board at start (briefs, starts and `?mission=charter-…` find the jobs), draws it on the Missions screen under the jobs board, and records a flown job with its pay after the settlement. `window.aeronaut.getCharters()`. |
| `tests/charters.test.js` | The day's board (fields, aircraft fit, waypoint clearance, pay, payload), registration and the brief, the store and the markup. |

Charters never enter the catalog's counts, the daily challenge's rotation or the mission bests: they are the day's
work, kept for the day.
