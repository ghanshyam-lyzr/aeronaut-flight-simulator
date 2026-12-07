# Preallocate the Vela's procedural grid buffers

The default Vela J8 builds its body, engine nacelles, accent rings and windshield
with an internal grid helper. That helper grew ordinary JavaScript position and
index arrays, then copied them into GPU attribute buffers. A browser CPU profile
of complete Vela construction showed grid assembly, attribute conversion and
normal generation among its costs, with substantial garbage collection across
repeated model creation.

The helper now allocates the final position and index arrays at their known
sizes and fills them directly. It uses the same vertex callback, triangle order,
index element width and normal calculation. Small arrays returned by each vertex
callback still exist. This is confined to the Vela's internal grid helper; no
geometry detail, effects, resolution, physics or other aircraft changes.

## Matched browser measurements

Baseline: `55159461df6920790aedee3c0ad2302a76b12c17`.
Linux x86-64 sandbox, two CPUs, approximately 2 GB RAM, headless Chromium
152.0.7977.8, 1600 × 900 CSS pixels, DPR 1, no CPU throttling.

Time the actual complete `createAircraft('jet')`, including browser canvas
decals, with warm imports/code. Disposal is outside each measured region.
Five warmup pairs precede 25 measured pairs, each containing five constructions
per variant. Alternate baseline/candidate order; repeat on a fresh page with the
starting order reversed. Both variants run in the same browser and environment.

| Construction mean per batch, ms | Baseline median / p95 | Candidate median / p95 |
| --- | ---: | ---: |
| Baseline starts first | 40.16 / 43.80 | 37.64 / 44.84 |
| Candidate starts first | 40.40 / 48.54 | 39.12 / 42.60 |

The local medians improve by approximately 3–6%. The median paired reduction
across both rounds is 2.53 ms; 35 of 50 pairs are faster. Individual samples are
noisy and the distributions overlap. The first round's candidate p95 is worse,
so these results **do not establish a consistent tail-latency improvement**.
Raw individual construction durations, batch means and distributions are in
[the measurement artifact](measurements/vela-construction-browser.json).
Quantiles select the sorted sample at `ceil((n - 1) × p)`.

This measures warmed procedural model construction CPU, relevant to creating the
default aircraft and switching back to it. It excludes world creation, rendering,
network/module loading and animation-frame pauses. It is **not** complete startup
latency, steady-flight frame time, FPS, GPU performance, memory size or a measured
GC reduction. The profile selected the target; only the unprofiled paired rounds
above measure the change. One browser/hardware configuration and shared-process
GC/code-layout effects limit generalization.

## Correctness and reproduction

The browser harness compares every geometry attribute and index byte, graph
transforms/visibility/resource sharing, material/texture data, and geometry
metadata. Ten complete-model comparisons pass: Factory, the paint presets and
selected frames during gear/flap/control-surface animation. Each compares
1,473,288 geometry bytes, including browser-only canvas decal geometry.

An isolated actual WebGL render also matches every RGBA byte in front and rear
views with Factory and Glacier paint. This check uses Chromium's **SwiftShader**
software renderer and establishes pixel correctness only. The rendered gallery
was visually inspected. It does not substitute for hardware GPU measurements.

The Node regression records the original model's complete geometry and initial
transform digest, including normals, UVs and topology. Existing jet behavior and
fleet paint regressions also pass. The production build passes with its existing
large-chunk advisory; CI runs the full JavaScript and native-engine suites.

With the project dependencies installed and Vite on localhost:5173, prepare the
baseline next to the current module:

```sh
git show 55159461df6920790aedee3c0ad2302a76b12c17:src/aircraft.js > src/.vela-construction-baseline.js
```

Run `scripts/benchmark-vela-construction.browser.js` via the browser MCP's
`browser_run_code_unsafe` filename argument. For the reversed round, exchange the
two label arrays in the alternating-order expression. Remove the temporary
`src/.vela-construction-baseline.js` afterwards. Source and harness hashes in the
measurement artifact identify the measured inputs.

Profile harnesses, the CPU profile, both exact benchmark harnesses, validation
logs and the inspected gallery are retained locally in this performance routine
under `/workspace/automation/hourly/performance/evidence/vela-construction/`.
