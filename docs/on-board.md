# On board

Every tour, rescue, instrument flight and cargo run now carries someone or something, and the flight is judged by
how it treats them. Tours carry two to four named passengers with a reason to fly and a temperament (wants a
smooth ride, happy either way, here for the thrills); a rescue carries a patient and a paramedic; an instrument
flight a cabin of commuters; a cargo flight a load that may be fragile. While the mission runs, hard pulls, drops,
steep banks, stalls, low passes and a hard landing cost comfort (or the load's condition); calm stretches and, on
a tour, the sights win it back. Faces on the in-flight card show the mood as it happens, with the cabin's reaction
in italics; the result carries their rating and a review from each passenger; the pay carries a 10% tip from a
cabin that loved the flight, or a deduction for a shaken load or a miserable cabin. The same people fly the same
mission every time: the payload is drawn from the mission's id.

| Before: a tour alone | After: three passengers on the card |
| --- | --- |
| ![before](on-board/before-tour-1280.png) | ![after](on-board/after-tour-1280.png) |

| Before: the result | After: the reviews on the result |
| --- | --- |
| ![before](on-board/before-result-1280.png) | ![after](on-board/after-result-1280.png) |

![The brief lists who is on board](on-board/after-brief-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/payload.js` | `payloadFor(mission)` (deterministic from the id), `PayloadMonitor` (`start`, `update(state, run)` each frame, `moods()`, `comfort`, `condition`, `rating`, `snapshot()`), `payloadPayFactor(result)` and `payloadPayLine`, and the markup/views: `payloadBriefMarkup`, `payloadRowView`, `payloadResultView`. Pure. |
| `src/career.js` | `payFor` multiplies by the payload's factor (1.1 tip at comfort ≥ 90 or an intact load; 0.8 for a cabin under 40; 0.9 / 0.7 for a shaken / damaged load). |
| `src/main.js` | Starts the monitor with the mission, feeds it in `updateMissionUI`, renders `#mission-payload` (faces, label, reaction), writes `result.payload` before the settlement, renders `#landing-result-reviews`, adds *On board* to the brief. The radio panel now sits under the mission card whatever the card's height (`placeRadio`). `window.aeronaut.getPayload()`. |
| `src/result-card.js` | A *Passengers ★★★★☆* or *Cargo 100% intact* reading on the result card. |
| `tests/payload.test.js` | Every mission's payload, the events and their costs by temperament, the low pass rule, cargo and fragility, the pay factor, the brief, the row and the reviews. |

## The events

| Event | Trigger | Passengers | Cargo |
| --- | --- | --- | --- |
| Hard pull / drop | g above 2.2 or below 0.25 in the air (2 s cooldown) | −8 | −12 |
| Steep bank | more than 50° for 2 s | −3 | — |
| Stall | entering a stall in the air | −15 | −10 |
| Low pass | under 40 m over the ground above 30 kt, away from take-off, landing or hover objectives (10 s cooldown) | −5 | — |
| Firm / hard landing | touchdown over 300 / 600 fpm | −8 / −25 | −6 / −30 |
| Calm stretch | 20 s level, within 0.3 g | +2 | — |
| A sight | a tour's beacon or gate reached | +3 | — |

Fragile loads take 1.5× the cost. A passenger who wants a smooth ride feels 1.5× the cost; a thrill-seeker enjoys
pulls, drops, banks and low passes (they add a little comfort) and minds only stalls and landings. Mood: happy at
75 and above, so-so from 45, unhappy below. The rating is comfort in fifths, out of five stars.
