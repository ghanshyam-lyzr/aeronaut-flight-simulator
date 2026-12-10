# The result card and the replay

Every mission now ends on a card you can keep: a 1200 × 675 picture drawn over the flight's last frame with the
verdict, the mission and where it was, the score with its stars, the readings (time against par, precision,
penalties, pay), the pilot and the aircraft, and a north-up sketch of the track flown with every objective ticked
off. The card is painted on the result panel the moment the mission ends; *Save & share the card* bakes it into a
PNG and opens a share sheet (Download PNG, Copy image, and Share… where the browser offers it), and *Watch the
replay* plays the last five minutes of the flight back under the replay cameras, with the result panel waiting on
return. The same card covers the flight school's lessons (its verdict is the grade) and the daily challenge.

![Before: the result panel as text](result-card/before-result-1280.png)
![After: the card on the result panel](result-card/after-result-1280.png)
![The share sheet](result-card/after-sheet-1280.png)
![A completed mission's card](result-card/after-complete-1280.png)

## Where it lives

| File | What |
| --- | --- |
| `src/result-card.js` | `resultCardInfo(run, type, { settlement, career, progress, date, daily })` turns a finished `MissionRun` into plain data; `drawResultCard(ctx, w, h, info, frame)` paints it on any 2D context; `resultCardFileName` and `resultShareText` name the file and the share text. DOM-free. |
| `src/share-sheet.js` | `createShareSheet(stage)`: the sheet with Download, Copy and Share…, the same actions as photo mode's sheet, for any PNG the game makes. |
| `src/mission.js` | The run keeps its `track`: a point every `TRACK_STEP` (120 m), thinned past `TRACK_POINTS` (800), cleared when the run is cancelled; `snapshot().track` is its length. |
| `src/main.js` | `showResultCard()` keeps the renderer's last frame as the mission ends and paints the panel's canvas; `shareResultCard()` draws the PNG and opens the sheet; *Watch the replay* opens the replay from its end. `window.aeronaut.endMission(reason?)`, `shareResultCard()` and `getResultCard()` drive and read it. |
| `index.html`, `src/style.css` | The canvas and the two buttons on `#landing-result` (`.with-card` widens the panel), the share sheet's styles. |
| `tests/result-card.test.js` | The track sampling, the card's words for a completed and an ended mission, a lesson and the daily challenge, and the drawing on a recording context. |

## How the card is drawn

- The **frame** is the renderer canvas copied the moment the result shows (the renderer keeps its drawing buffer),
  fitted to cover the card under a gradient so the text reads; with no frame the card is the panel colour.
- **Completed**: the verdict in signal green (*Mission complete*, *… · new best*, *Lesson passed · merit*, *Daily
  challenge flown*), the mission name, kind · difficulty · region · destination, the score in the condensed numerals
  with three stars, the par line, then the readings in columns and the pilot line.
- **Ended**: the verdict in ember, the reason wrapped large where the score would be, and *Objectives n of total*,
  the time and the touchdown or the penalties.
- The **track box** is north up: the flown track (start dot in ivory, end dot in green), the objectives as rings,
  filled with a tick when reached (all of them on a completed run), the destination larger; under it,
  *n of m objectives · the track flown*.

The share sheet's Download names the file `aeronaut-<mission>-<score>-<date>.png`; the share text reads
*Lake Azure loop in Aeronaut: 1,449 points ★★★ in the Mira T2. Inside par.*
