# Ghost runs

Your best run of every mission flies beside you. While a mission runs, the run records a trace (time, position,
attitude, on the ground) twice a second; when the run sets a new best, the trace is kept on this browser as the
mission's ghost. The next attempt flies against it: a translucent chartreuse aircraft of the ghost's type with a
short trail, a *Your best* reading on the in-flight card (*70 m ahead*, *level*, *+2.0 s* at the last objective,
*finished*), the split against the ghost in the toast at every objective, a line on the brief, and *Vs ghost* on
the result with whether this flight became the ghost.

| Before: a race alone | After: the ghost ahead, and the reading on the card |
| --- | --- |
| ![before](ghost-runs/before-race-1280.png) | ![after](ghost-runs/after-race-1280.png) |

![The brief names the ghost](ghost-runs/after-brief-1280.png)
![The result against the ghost](ghost-runs/after-result-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/ghost.js` | `GhostTrace` (samples `[t, x, y, z, qx, qy, qz, qw, grounded]` every 0.5 s, thinned past 2,400), `ghostAt(samples, t)` (position and attitude between samples, normalised lerp), `makeGhost(run, typeId)`, the storage (`aeronaut-ghosts`: `loadGhosts`, `saveGhosts`, `normalizeGhosts`, `recordGhost` keeps the higher score, ties to the faster time, and the 12 newest missions), `ghostStatus(ghost, run, target)` (where it is, which objective it is on, ahead or behind by objective or by distance to the same objective, the split at the last one), `ghostReading`, `ghostLine`, `ghostBriefLine`, `splitText`. Pure. |
| `src/mission.js` | The run records `trace` while it updates and carries `ghost` (the one it flies against); `snapshot()` reports both. |
| `src/main.js` | `setGhostMesh(typeId)` clones the aircraft model with one translucent material and a 48-point trail; `updateGhost()` places it at `run.elapsed` every frame and fills the reading; the objective toast carries the split; the settlement records the ghost after a new best (`result.vsBest`, `result.ghostSaved`). `window.aeronaut.getGhosts()`, `setGhosts(v)`, `getGhostStatus()`. |
| `src/mission-screens.js`, `src/result-card.js` | *Vs ghost* on the result and the card; the brief's ghost line. |
| `tests/ghost.test.js` | The trace, interpolation, the ghost from a run, replacement rules, storage round trip and validation, the status and its words. |

## Rules

- A ghost is the run that set the mission's best score (a tie goes to the faster time), so the ghost and the
  record on the Missions screen agree. Any aircraft: the ghost flies the type it was flown in.
- Ghosts are kept for the 12 most recently bested missions (about 10 to 130 kB each).
- The ghost's clock is the mission clock: pausing freezes both; a restart starts both again.
- The daily challenge and the lessons have ghosts too, since they are missions.
