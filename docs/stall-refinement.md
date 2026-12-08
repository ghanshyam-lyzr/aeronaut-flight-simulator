# Low-speed timestep refinement

`scripts/measure-stall-refinement.js` turns the earlier local refinement probe
into a reproducible repository command. Render cadences can agree while all
retain integration error. This diagnostic compares each trajectory with the
**same implementation and engine at 1920 Hz**, recording position, attitude,
speed, spool, sink and observed stall-exit differences separately. That finite
trajectory is a numerical reference, not an exact or physical solution.

## Reproduce

Use Node 22 and the repository dependencies:

```sh
node scripts/measure-stall-refinement.js --root /tmp/aeronaut-baseline --output /tmp/refinement-baseline.json
node scripts/measure-stall-refinement.js --baseline /tmp/refinement-baseline.json --output /tmp/refinement-candidate.json
```

Execute the same current script for both reports. `--root` selects the measured
checkout, which must contain the selected fleet and matching dependency lock.
`--aircraft trainer,jet,fighter,airliner` selects the previously probed types;
the default is every fixed-wing aircraft. `--repeats 2` reduces the default three
trials. Selection and repeats must match between reports. Evidence embeds exact
states/events, units, source/WASM/harness/comparator/lockfile hashes, commit and
dirty status, Node, OS, platform, architecture and CPU details.

## Experiment and checks

This uses the established [stall-crossing experiment](stall-crossing.md): four
flight seconds, level at `(0, 5000, 1900)` m over flat 78 m terrain, clean/default
gear, manual control, neutral trim, 95% of clean wings-level stall speed,
full throttle and zero spool. Pitch -0.2 starts at 0.013 s and releases at
1.013 s through unmodified `FlightInputs` at default response. Wind is calm
with seed zero. No state is written after initialization. This is an artificial
power-up crossing, rather than an induced stall entry or scored recovery.

Both explicit engines run constant 120/240/480/960/1920 Hz frame intervals,
plus 30 Hz and the existing irregular intervals. `FlightInputs` still caps
physics slices at 1/120 s and splits at events and frame boundaries. Finer
frames produce finer slices; the diagnostic never changes the production cap
or supplies shaped controls directly to the model. Actual minimum/maximum
slice and count are recorded. Stall/exit observations use slice endpoints.

Every trial checks finite airborne state without crashes, quaternion norm,
clocks, observed stall/exit and permitted slice sizes. Every shaped control,
actual slice duration and recorded state contributes to an exact repeat hash.
The first trial compares every recorded numeric field and flag on every slice
between engines using existing tolerances. Temporary dense traces are discarded
after each paired engine/cadence case. Sparse quarter-second observations,
peaks and full-slice hashes remain; retained memory is bounded by one dense pair.

`differencesToReference` compares each endpoint with its aircraft/backend's
1920 Hz run. Position is Euclidean distance, attitude is the shortest rotation
between normalized quaternions, and other differences are absolute. Attitude
identifies opposite quaternion signs and uses a difference/sum formula that
retains small-angle precision and an exact self zero, avoiding an `acos` floor.

Baseline comparison requires compatible conditions, harness/comparator, units,
limits and execution/dependency versions, complete declared run matrices and
sampling windows, repeated hashes and consistent recomputed reference
differences. It compares saved states/flags/peaks with existing baseline
tolerances and full-slice hashes exactly, catching unsampled changes. Source
and commit hashes may differ because those are what an experiment can compare.
CPU/OS details are retained; compatibility uses Node, platform, architecture
and dependency lock as in the handling benchmark. Exit status is 0 for passing
unchanged evidence, 1 for failed checks or changed observations/hashes, and 2
for invalid or incompatible evidence.

## Interpretation

Differences are diagnostic observations, with no new fleet-wide acceptance
threshold or monotonicity requirement. Error need not decrease monotonically
through discontinuities, thresholds and quantized exit observations. The finest
recorded step is finite; differences relative to it are not bounds on error
relative to an unknown limiting solution. Smaller render-cadence differences
alone do not demonstrate better convergence.

Existing cruise and trainer-specific stall contracts remain in their original
tests. No simulation, input, aircraft or brake code changes. This establishes
no physical stall accuracy, handling preference score, certified performance or
subjective improvement. A future integration change needs its own matched
baseline and reference comparison, with existing checks retained.

## Matched fleet evidence

The [committed summary](stall-refinement-evidence.json) compares baseline
`307994e18fe340b5e3f8d67dd166a24ed9006a84` and implementation
`6cf05b5cf3d861198fc17b129ebbdc8ef63741f5`, using the same executing harness,
source, WASM, environment and conditions. Both reports cover all 19 fixed wings:
266 cases and 798 trials each. Every integrity check passes. Saved observations,
metrics, full-slice replay hashes and derived reference differences match
exactly. Worst per-slice backend numeric difference is 1.368627e-11 across the
recorded fields' respective units. The baseline's only untracked entry is a
shared `node_modules` symlink; the candidate was clean when measured.

The largest position difference from the same engine at 1920 Hz is the fighter
on WASM at 120 Hz: 0.385041 m. The fleet-wide maxima at 240, 480 and 960 Hz are
0.180366, 0.077304 and 0.025767 m, also on that fighter. The largest 120 Hz
attitude difference is instead the aerobatic type on WASM, 0.00116931 rad.
That type was absent from the earlier four-type probe. These are observations
of the current model, not new acceptance thresholds or a demonstrated limit.
The summary retains all aircraft's 120 Hz JavaScript differences, representative
curves and separate component maxima by cadence for both engines.

The retained four-type probe's endpoint position, quaternion, speed and clock
match exactly in 48 shared cases. Its narrower hashed state and older `acos`
attitude calculation differ, so that reuse is explicitly an observation check,
not a compatible baseline. The focused refinement/crossing suite passes all
10 tests; the WASM source/binary manifest check also passes. Tests cross-check
shared render-cadence observations against the established crossing diagnostic.

Compressed raw baseline/candidate reports and focused test output remain locally
under `/workspace/automation/hourly/handling/state/evidence/6cf05b5cf3d8`.
The committed summary records raw/compressed hashes, exact provenance and
limitations. This later documentation/evidence commit leaves the measured
harness and simulation unchanged. The numerical integration issue remains
open; this command supplies reusable evidence for evaluating a future fix.
