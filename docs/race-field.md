# The race field

Every race now has a field: three AI rivals who fly the gates beside you, each in the race's aircraft in a livery
of their own. A rival is a pre-flown line through the gates (a spline aligned through each gate, sampled twice a
second with the heading and the bank the turn needs) at a pace set by rank: the leader inside par, the last just
outside it, so a three-star time beats the field. The mission card carries the standings as you fly (*P2 · Iris
Vane ahead by 3.1 s*, the four positions as dots with yours in green), the brief names the field and their times,
and the result names your finish (*Finish 2nd of 4*, *won* in the status) and pays it: a win +25%, second +10%,
off the podium −10%. The daily challenge's races have the field too. The same rivals fly the same race every time.

| Before: a race alone | After: the field around you, and the standings on the card |
| --- | --- |
| ![before](race-field/before-race-1280.png) | ![after](race-field/after-race-1280.png) |

![The result names the finish](race-field/after-result-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/race-field.js` | `raceLine(mission)` (control points through the gates), `sampleLine` (the spline, with distance and heading), `flyLine(line, seconds)` (ghost-shaped samples with bank and pitch, and the gate times), `raceField(mission)` (three rivals, paced by rank, offset at the start), `standings(field, run, distance)`, `standingsView`, `ordinal`, `racePayFactor`/`racePayLine`, `raceFieldBriefMarkup`. Pure. |
| `src/main.js` | `setRaceField` builds the rivals' aircraft (the race's type, painted in their liveries) when a race starts; `updateRaceField` places them at the mission clock each frame (the ghost's interpolation) and fills `#mission-race`; the settlement records `result.race` and the result shows the finish. `window.aeronaut.getRace()`. |
| `src/career.js`, `src/result-card.js` | The finishing position's pay factor; *Finish* on the result card. |
| `tests/race-field.test.js` | Every race's field through every gate in order and paced around par, the line's smoothness and alignment, the standings and their words, the pay and the brief. |

## Standings

Gates passed first; level on gates, whoever passed the last gate earlier (or, before the first gate, whoever is
nearer the next). A finished run ranks by its time against the rivals' times. The rivals never crash, cut a gate
or stall: they are the clock with a face.
