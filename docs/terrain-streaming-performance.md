# Yield during terrain vertex assembly

Terrain streaming previously yielded after each eight rows of height sampling,
then assembled every vertex, normal, skirt and bounding sphere in one generator
step. `grow()` gives non-urgent terrain work a 4 ms budget, but cannot interrupt a
step already running. Full-tile assembly was the longer step in the baseline
profile. Vertex assembly now also yields after eight rows. Mesh resolution,
height sampling, arithmetic, indices, skirts, bounds and rendering stay identical.
Urgent tiles and synchronous startup builds still drain the generator to completion.

## Evidence

Compared with `b6c15848874fe0c4c0da3eb911a36aaab1a9f8e1` on 2026-12-07,
using the same native engine, warmed modules, tile coordinates and browser:

| CPU measurement | Baseline | Candidate |
| --- | ---: | ---: |
| Terrain deadline slice, median | 4.4 ms | 4.3 ms |
| Terrain deadline slice, p95 / p99 | 5.5 / 6.0 ms | 4.8 / 5.0 ms |
| Overrun beyond 4 ms, p95 / p99 | 1.5 / 2.0 ms | 0.8 / 1.0 ms |
| Individual generator step, p99 / maximum | 1.5 / 3.1 ms | 1.0 / 1.5 ms |
| Full-detail workload total, median | 606.4 ms | 604.6 ms |
| Coarse startup workload total, median | 184.8 ms | 188.7 ms |

The p95 deadline slice was smaller in every measured pair. The median **paired**
change in total full-detail work was +2.7 ms (range −19.9 to +34.1 ms), and coarse
startup was −0.1 ms (range −10.0 to +8.0 ms). Those totals are noisy and support no
throughput or startup-speed claim. The improvement is less time spent past the
terrain scheduler's deadline. These are CPU work slices, **not rendered frame
times**, and no FPS gain is claimed. Slow height sampling, GC or preemption can
still overrun the budget; the deadline is cooperative, not a hard guarantee.

The initial Node CPU profile covered all 256 coarse tiles and 64 full tiles per
batch, one warmup and five measured batches. Native height computation dominated;
`buildTile` vertex assembly and `computeBoundingSphere` were the largest remaining
JavaScript work. A separate baseline iterator profile across 64 full tiles, two
warmups and five measured batches, found median/p95 steps of 0.545/0.821 ms for
height sampling and 1.381/1.858 ms for the final geometry step. This motivated
splitting that step rather than changing terrain math or graphical quality.

## Reproduction

Environment: Linux x86-64, two CPUs, approximately 2 GB RAM, Node 22.23.4,
headless Chromium 152.0.7977.8, viewport 1600 × 900, DPR 1. No CPU throttling.
Run one heavy task at a time. Use the repository's installed Vite development
server at localhost:5173. Prepare the baseline module:

```sh
git show b6c15848874fe0c4c0da3eb911a36aaab1a9f8e1:src/world.js > src/.terrain-baseline.js
printf '\nexport { buildTile };\n' >> src/.terrain-baseline.js
```

Run `scripts/benchmark-terrain.browser.js` through the browser MCP's
`browser_run_code_unsafe` filename argument. Afterwards remove the temporary
`src/.terrain-baseline.js` module. It is not a production dependency.

The harness uses a blank document and imports both world modules, sharing their
unchanged terrain dependencies and initialized native engine. It first compares
all 256 tiles at both full and coarse resolution: position and normal bytes,
indices and bounding spheres must match exactly. All 512 comparisons passed.
Then it runs three warmup pairs and fifteen measured pairs, alternating order.
Each workload builds full-detail tiles at the 64 even-indexed world coordinates
and all 256 coarse startup tiles. The streaming loop follows the same generator
deadline boundary as `grow()`/`sharpenTile()` for non-urgent tiles, retaining an
unfinished tile across 4 ms slices. The last, incomplete slice is excluded from
overrun statistics. Quantiles use the sorted sample at `ceil((n − 1) × p)`.

There is no aircraft, scene generation, rendering, GPU work, network transfer or
`requestAnimationFrame` pause in the timed region. Per-step timing and recording
add overhead to both variants, particularly the candidate's additional steps.
Tile completion's renderer upload, LOD changes and block visibility work are also
outside this benchmark. The measured schedule is a repeatable CPU stress workload,
not a flight trace. Results apply to this browser and hardware only.

[Measurements](measurements/terrain-streaming-browser.json) retain each workload
total and deadline slice, per-trial step distributions, environment and source
hashes. Full per-step timing, CPU profile, baseline source, output digests and
validation logs are kept in this routine session under
`/workspace/automation/hourly/performance/evidence/terrain-mesh/`.

## Correctness and validation

- Browser comparison: all 512 native full/coarse meshes match the base exactly.
- Independent Node comparison: ten representative full/coarse meshes match the
  base in both JavaScript fallback and native mode, including adjacent tile seams.
- Streaming regressions exercise pausing after sampling, abandoning a build and
  interleaving builders. Pre-change geometry digests cover positions, normals,
  indices and bounds in both engine modes.
- Focused JavaScript streaming tests, native streaming/WASM regressions and world
  grid/scenery tests passed. `npm run build` passed with the existing large-chunk
  advisory. CI runs all JavaScript and native-engine regressions and the build.
