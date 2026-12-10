# Take off sooner: the woods grow in a worker

![Main-thread freeze after "Free flight", before and after](takeoff-freeze.png)

The forest's streamed stands are the outer forest's cells and the hedgerows, groves and orchards
near the camera. They used to be planted on the main thread, within a 4 ms budget each frame. When
a flight started, `world.finish()` planted whatever was still waiting all at once; around Alpine
Field that was the largest single part of the start. A new worker, `src/stand-worker.js`, now
plants them. It calls the same exported functions the main thread uses (`outerTrees`,
`hedgerowTrees`, `groveTrees`, `orchardTrees`), so a cell gets the same trees either way. The
main thread only places the stands as they arrive.

- `standWorker()` in `world.js` tracks the stands that are out. `grow()` sends new stands to the
  worker, unless it is called without a budget.
- `finish()` takes back the stands still out and plants them at once, so a flight still starts
  with every stand around it. A late answer for a stand already planted is dropped.
- If the worker fails, or there are no workers (Node), planting goes back to the main thread.

## Measurements

Production build, headless Chromium with software WebGL, 1280×720, `?welcome=off`. I clicked
"Free flight" one second after the menu appeared and timed the click's main-thread work. Two
loads of each build, alternating.

| | Main | This change |
| --- | ---: | ---: |
| "Free flight" click | 3,298 / 3,151 ms | 2,445 / 2,355 ms |
| Stands / trees / trees drawn after it | 208 / 104,501 / 67,109 | 208 / 104,501 / 67,109 |

`tests/stand-worker.test.js` checks the bookkeeping: one request per stand, answers matched to
their stands, reclaiming, dropped late answers and failure. It also checks that a cell's trees
come out the same when planted again and when cloned, as they are on the way from the worker.
