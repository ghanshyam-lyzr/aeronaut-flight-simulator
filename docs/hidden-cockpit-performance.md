# Defer the hidden Vela cockpit display

The render loop calls the cockpit's update hook in every camera mode. The Vela
J8 deck previously converted its readout and repainted its canvas textures while
its root was invisible in chase/orbit view. A manual-flight CPU profile found
Canvas2D text drawing dominated this hidden display work. The deck now keeps the
latest state reference and returns before readout conversion or drawing when
`root.visible` is false. Its first visible update paints the latest values before
the frame renders. Visible display resolution, fonts, readout math, effects and
update behavior are unchanged.

This change is confined to the Vela deck. Other cockpit hooks can maintain
animation history and are outside this optimization's scope.

## Measured workload

Baseline: `951e685db5b5b19650fa6e39204a0be90657e3a9`. Linux x86-64 sandbox, two
CPUs, approximately 2 GB RAM, headless Chromium 152.0.7977.8, 1600 × 900, DPR 1.
The harness loads the app's DM Sans and Barlow Condensed 500-weight WOFF2 fonts.
No CPU throttling. Compare warmed modules and fonts on the same browser/hardware.

Each trial calls the actual Vela update hook with 1,200 precomputed states from
20 seconds of flight at 60 updates/second, with the deck hidden. States come from
the JavaScript `FlightController` over the real `groundHeight` function, in either
assisted cruise or gentle manual pitch/roll/yaw/throttle inputs. Both variants
receive exactly the same states and remain airborne without crashing. Flight
simulation and font/module loading are outside the measured region. There are
three warmup pairs and 21 measured pairs per mode, with alternating order.

| Hidden-hook CPU per 1,200 updates | Baseline median / p95 | Candidate median / p95 |
| --- | ---: | ---: |
| Manual trace | 351.2 / 433.7 ms | 0.1 / 0.2 ms |
| Assisted cruise | 1.5 / 2.2 ms | 0.1 / 0.1 ms |

Every measured pair was faster. Manual baseline totals ranged from 309.9 to
473.5 ms; candidate totals from 0 to 0.4 ms. The candidate approaches the browser
timer's resolution, so its tiny timings are not a precise per-call estimate.
Cruise was already cheap because the existing display cache suppresses most
paints. The manual trace produced 702 baseline texture-version increments per
trial and zero hidden candidate increments. The raw field called `uploads`
counts `CanvasTexture.needsUpdate` notifications, **not actual GPU uploads**.

This is isolated cockpit-hook CPU, not complete animation-frame time, renderer
performance, FPS, total application CPU, memory usage or a measured GC reduction.
Calls are batched without animation-frame pauses. No WebGL renderer runs in the
harness; canvas commands, deferred browser work and GC can vary between trials.
The CPU profile is diagnostic and is not used as a speedup measurement. Its text
drawing samples confirm the target; the paired runs above measure the change.

## Correctness and reproduction

Prepare the baseline beside the current module and use the existing Vite server
at localhost:5173:

```sh
git show 951e685db5b5b19650fa6e39204a0be90657e3a9:src/vela-cockpit.js > src/.vela-baseline.js
```

Run `scripts/benchmark-hidden-cockpit.browser.js` through the browser MCP's
`browser_run_code_unsafe` filename argument, then remove the temporary
`src/.vela-baseline.js` module. The harness saves an actual canvas gallery to
`/tmp/forge-browser/hidden-cockpit-panels.png` for inspection. Its two canvases
show their last tested values; the application displays one layout at a time.

Before timing, the harness compares active-panel pixel buffers between baseline
and candidate for ordinary visible updates, first reveal after hidden flight,
paused selectors plus hidden layout changes, and resets. All 14 checks matched
exactly, covering both wide and compact panels and 13,507,200 compared RGBA bytes.
Hidden candidate updates leave texture versions unchanged; revealing the deck
refreshes the current state. The display hook leaves the supplied flight states
unchanged. The canvas gallery was also visually inspected.

The new regression checks a hidden deck's initial update, selectors and layout
change at a frozen flight clock, then the first visible refresh and unchanged-value
cache. Existing readout/reset/layout/disposal regressions pass in both JavaScript
and native-engine test runs. The production build passes with its existing
large-chunk advisory. CI runs the full regression suites in both engine modes.

[Raw measurements](measurements/hidden-cockpit-browser.json) contain every trial,
pixel checks, environment, source hashes and distributions. Quantiles use the
sorted sample at `ceil((n − 1) × p)`. Baseline CPU profiles, profile harnesses,
validation logs and the inspected gallery are kept locally in this routine at
`/workspace/automation/hourly/performance/evidence/hidden-cockpit/`.
