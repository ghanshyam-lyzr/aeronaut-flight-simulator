# Map raster allocation reduction

Map tiles now write each pixel's RGB channels directly into the owned RGBA
buffer. The previous path allocated an interpolated RGB array and a second
shaded RGB array for every land pixel. A 32 × 32 all-land tile created 2,048
short-lived colour arrays. Water, colour ramps, slope lighting, contour
thresholds, floating-point operation order and byte rounding are preserved.
The public `terrainColour` helper still returns ordinary, unrounded RGB values
when no output target is supplied.

## Why this workload

The simulator generates 32 × 32 terrain tiles for its minimap and navigation
chart. Terrain heights already use the native batched grid sampler. A Node CPU
profile on base `39b3e91d62d3d44acc95a54fc30492817d381c93`, before choosing the
optimization, rasterized 8,000 real-world tiles at level 4 (16 columns, four
evenly spaced rows). Colour helpers and their callbacks accounted for 16.3% of
sampled self time and garbage collection for 4.2%; native height generation
remained the largest cost. The profile summary is in
[measurements/map-raster-profile.json](measurements/map-raster-profile.json).
The full original `.cpuprofile` is retained in the hourly performance session.

## Reproduction

From the candidate checkout, preserve the baseline module temporarily beside
the candidate so its relative imports resolve to the same unchanged terrain,
regions and WASM module:

```sh
git show 39b3e91d62d3d44acc95a54fc30492817d381c93:src/navigation.js > src/navigation-baseline.js
node scripts/benchmark-map-raster.js --baseline > /tmp/map-raster-node.json
```

For the browser run, start Vite on port 5173. Run
`scripts/benchmark-map-raster.browser.js` with the browser MCP's
`browser_run_code_unsafe` filename argument. Save `() => window.__mapRasterBench`
with `browser_evaluate` and its filename argument. Remove the temporary
`src/navigation-baseline.js` after the comparison; do not commit it.

The benchmark alternates implementation order across 21 trials after 960
warmup tiles per implementation. Each trial visits the same 96 tiles: 64
world-spanning level-4 tiles, 16 central-valley level-6 tiles and 16 close
Alpine-field level-7 tiles. Both implementations use the same checked-in WASM
terrain kernel, surface-water rule and 32 × 32 pixel dimensions. Every tile is
newly rasterized; the `NavigationMap` tile cache is bypassed. Individual tile
CPU durations and summed batch durations are retained, including outliers.
No forced GC or timing pass/fail threshold is used. Browser timer precision
limits individual tile measurements; paired batch timings are also reported.

The isolated browser harness runs neither simulation nor WebGL, so aircraft,
camera, flight controls, graphics quality and scene resolution cannot affect
these CPU samples. The same hardware and runtime compare both implementations
in one process. This is a tile-generation benchmark, not a frame-time, GPU,
startup or overall FPS claim. A warm tile cache avoids this work entirely.

## Measurements

Measured on the same two-vCPU Intel Xeon 2.80 GHz Alpha VM, Linux x64,
with Node 22.23.4 / V8 12.4 and headless Chromium 152. Candidate source commit:
`95ffd71` (full commit and source/WASM hashes are in each raw result).
The browser harness used a 1600 × 900 viewport and device pixel ratio 1.

| Runtime | Tile p50, base → candidate | Tile p95 | Tile p99 | Batch p50 (96 tiles) |
| --- | --- | --- | --- | --- |
| Node | 1.127 → 0.830 ms | 2.030 → 1.536 ms | 3.136 → 2.060 ms | 109.541 → 80.063 ms |
| Chromium | 1.1 → 0.9 ms | 1.9 → 1.5 ms | 2.4 → 1.8 ms | 105.9 → 78.9 ms |

The median paired batch reduction was 26.2% in Node and 24.3% in Chromium.
Node favoured the candidate in all 21 trials (paired reductions 0.9–54.4%).
Chromium favoured it in 20 of 21 trials (−3.5–37.5%): one trial regressed
slightly, so this is not a guarantee for every batch or device. Batch ranges
were 97.7–162.4 ms versus 74.1–114.8 ms in Node and 97.0–142.6 ms versus
75.4–109.5 ms in Chromium. Keep the outliers; the shared VM and GC introduce
noise. Earlier exploratory runs with shorter warmups also favoured the
candidate, and are retained in the routine session, not mixed into this sample.

Raw per-tile samples, complete tile coordinates and runtime metadata:
[Node](measurements/map-raster-node.json),
[Chromium](measurements/map-raster-browser.json). Both checksums are 932084.

## Correctness and limits

The browser compares every byte of the same 96 real terrain tiles before
timing either implementation. Golden SHA-256 fixtures captured on the base
also cover a synthetic height field at 1, 3, 7 and 32 pixels across water,
height ramps, lit slopes and contour boundaries. Output-offset tests retain
floating-point precision for standalone callers and preserve neighboring
bytes. Existing navigation and WASM parity tests cover custom height callbacks
and native versus reference terrain sampling.

Validation on the candidate source:

- `node --test --test-concurrency=1 tests/*.test.js`: 785 passed.
- `node --import ./tests/init-wasm.js --test --test-concurrency=1 tests/*.test.js`: 785 passed.
- `npm run build`: passed, including the WASM fingerprint check; existing large-chunk warning remains.
- Chromium: all 393,216 real-terrain RGBA bytes equal the baseline; tile mosaic visually inspected.
- `git diff --check`: passed. No legacy Alpha environment-variable references found.

The browser tile mosaic was rendered and visually inspected. Full simulator
loads at the default setting and an attempted Performance-setting load timed
out in this headless SwiftShader environment. The unresponsive browser was
closed before isolated timing; no simulator rendering ran during the final
benchmarks. Full-scene minimap/chart integration and hardware-browser flight
frame times remain unverified. The PR is a draft for that reason.
