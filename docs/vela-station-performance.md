# Reuse each Vela loft station within its ring

Vela construction sampled the same longitudinal station for every side of an
elliptical loft ring. The station depends only on the ring's longitudinal
coordinate; only the angular coordinate changes between those vertices. A fresh
Node CPU profile after the earlier grid-buffer change still showed station
interpolation and its three-value callback among the constructor's costs.

The loft callback now remembers its last longitudinal coordinate and reuses that
station until the grid advances to the next ring. The cache belongs to one loft
construction. The internal grid visits each ring contiguously. Vertex order,
interpolation arithmetic, angular calculations, detail, normals and materials
remain the same. Hull/windshield interpolation and other aircraft are unchanged.

## Local measurement

Baseline: `3d4494d3e0c2e738abc7e5db936cd511840bd38a`. Linux x86-64, two CPUs,
approximately 2 GB RAM, Node 22.23.4; CPU and V8 versions are in the raw artifact.
Time the actual complete `createAircraft('jet')` in Node, with warm code/imports
and disposal outside each construction's timed region. Browser canvas decals are
absent in Node. No renderer or graphics context is created.

Each round uses five warmup pairs, then 25 measured pairs, with five constructions
per variant in each pair. Alternate variant order, then repeat in a fresh Node
process with the starting order reversed.

| Mean construction time per batch, ms | Baseline median / p95 | Candidate median / p95 |
| --- | ---: | ---: |
| Baseline starts first | 36.76 / 43.53 | 33.48 / 39.17 |
| Candidate starts first | 36.81 / 43.89 | 31.81 / 40.11 |

The local medians are lower in both rounds; 35 of 50 paired batches are faster.
The distributions overlap, and individual pairs sometimes regress. These are
single-environment Node construction measurements, with shared-process GC and
code-layout effects. They establish neither browser construction latency nor
complete startup, animation-frame/FPS, GPU, memory-size or measured GC reduction.
The sampling profile selected the target; the table uses separate unprofiled runs.

[Raw durations, summaries, checks and exact source/harness hashes](measurements/vela-stations-node.json)
identify the measured inputs. Quantiles select the sorted sample at
`ceil((n - 1) * p)`. Two earlier exploratory rounds with the same workload also
showed lower medians; their exact harness and raw data remain in this routine's
local evidence directory.

## Correctness and remaining validation

The benchmark compares every geometry attribute and index, graph transforms,
visibility, resource sharing, geometry metadata and material data. Comparisons
pass for Factory, all paint presets and selected gear/flap/control animation
frames. The existing complete-model geometry digest, jet behavior and fleet-paint
regressions pass in JavaScript and native-engine runs. The production build passes
with its existing large-chunk advisory.

**This candidate remains draft pending browser evidence.** Node omits canvas
decals and cannot establish actual rendered-pixel parity or browser construction
performance. Re-run matched complete-construction browser measurements and
front/rear paint renders before considering a merge. The required preview skill
file was unavailable in this run; no browser check is claimed. Passing CI alone
does not satisfy that remaining validation.

## Reproduce

With the lockfile dependencies installed, prepare the exact baseline beside the
candidate module so its relative imports resolve to the same dependencies:

```sh
git show 3d4494d3e0c2e738abc7e5db936cd511840bd38a:src/aircraft.js > src/.vela-stations-baseline.js
node scripts/benchmark-vela-stations.js > /tmp/vela-stations-first.json
node scripts/benchmark-vela-stations.js --reverse > /tmp/vela-stations-reverse.json
rm src/.vela-stations-baseline.js
```

Run one heavy job at a time. The source comment documents the grid traversal
assumption. The unchanged geometry digest regression guards the complete model;
the benchmark checks animated output and paints separately from timing.

Local CPU profiles, exploratory and canonical raw rounds, validation logs and
loading-composition investigation are retained in this routine session under
`/workspace/automation/hourly/performance/evidence/loading-20261207T21/`.
