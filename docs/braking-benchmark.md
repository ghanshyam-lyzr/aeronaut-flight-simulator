# Repeatable ground-braking diagnostic

`scripts/benchmark-brakes.js` adds recorded idle ground rolls to the handling
measurements. The historical `measure-brakes.js` reports useful stopping and
landing results, but its rollout uses one cadence and whichever engine is
available. This diagnostic explicitly selects both engines, repeats the input
recordings, retains provenance, and compares matching reports. It changes no
flight model, brake tuning, controls or aircraft content.

## Reproduce and compare

With Node 22 and the existing dependencies installed:

```sh
node scripts/benchmark-brakes.js --output /tmp/braking-candidate.json
# The same executing script can measure another checkout:
node scripts/benchmark-brakes.js --root /tmp/aeronaut-baseline --output /tmp/braking-baseline.json
node scripts/benchmark-brakes.js --baseline /tmp/braking-baseline.json --output /tmp/braking-candidate.json
```

Use a baseline containing the same selected aircraft and dependency lock.
`--aircraft trainer,widebody` selects a smaller experiment; the default is every
fixed-wing aircraft in sorted order. Rotorcraft are rejected because their ground
translation is frozen, rather than using the wheel-brake model. `--repeats 2`
changes the default three trials; only integers from 2 through 20 are accepted.
Keep selection, repeat count and executing script identical when comparing.

The default is `--power idle`. An explicit `--power taxi` selects separate
[taxi-power hold/release recordings](taxi-braking-benchmark.md), starting at
5 m/s with throttle and spool fixed at 0.3. Power is recorded in conditions;
idle and taxi reports cannot share a baseline. Use the same current executing
harness for both reports; older harness versions require new matching reports.

Each report records the measured commit and dirty status, tracked simulation
source hash, executing harness and comparator hashes, WASM hash, dependency-lock
hash, Node, platform, architecture, OS and CPU. It embeds the exact event times,
initial speeds/positions, brake strengths, units and limits. A commit alone does
not describe dirty work. `--root` changes the measured simulation; both reports
use the current executing harness and comparator.

## Ground-roll recordings

The default idle workload begins heading north, gear down, clean flaps, neutral trim, assist
off and engines at idle with zero spool. Speed is 85% of the type's approach
speed, matching the established brake tests. `runwayStart` supplies the other
reset defaults. Initial velocity is `(0, 0, -speed)`, and airspeed is synchronized
before the first observation. Position is `(0, 78 + groundClearance, 0)` m over
flat 78 m terrain. Calm wind uses seed zero. No state is written after setup.

Each recording lasts 16 flight seconds, including time after braking stops the
aircraft. The three recordings are an unbraked coast, held full brakes beginning
at 0.013 s, and the same brake press released at 1.013 s. Events pass through the
real timestamped `FlightInputs` ramp; they do not assign brake pressure directly.
The four response settings remain at 100%; wheel-brake travel is independent.

Each case runs on explicit JavaScript and WebAssembly backends, with 120 Hz,
30 Hz and irregular render intervals of 0.011/0.023/0.083/0.017/0.13/0.003 s.
Silent engine fallback fails. Physics slices remain at most 1/120 s and split at
actual press/release and frame boundaries. This measures numerical consistency,
not hardware frame rate or subjective feel.

The raw JSON retains sparse snapshots at the first render endpoint after each
0.25 s sampling boundary, plus the initial and final states. Sampling does not
repartition render frames. Every integrated slice's duration, shaped controls,
numeric state and flags contribute to a SHA-256 replay hash, repeated exactly
within each case. The first trial additionally compares every physics slice
between engines before discarding the temporary dense traces. Thus the report
retains sampled raw observations and full replay hashes, not all dense traces.

## Checks and interpretation

Checks retain the existing contracts from `tests/brakes.test.js` and the handling
numerical tolerances. They require finite state, grounded flight without crashes,
nonnegative nonincreasing idle speed, bounded continuous deceleration, pressure
within 0–1, no lingering brake after release, complete clocks, normalized
quaternions, repeatable hashes and per-slice engine agreement within 1e-7.

The unbraked speed is checked against the model's existing exponential rolling
resistance with a decay rate of 0.35 per second. The time integral of brake
pressure is checked against the geometric ramp area: elapsed held time minus
half the ramp duration. These are numerical/input contracts, not physical claims.

All idle recordings must pass below 0.5 m/s, the established stopping threshold for
unbraked rolls that approach zero asymptotically. Held brakes must also reach
exactly zero. Their threshold stopping distance/time must be below 80%/60% of
the matching coast values, following the existing tests. A missing threshold
observation fails the run; its stopping metric is then capped at the final
observation, rather than presented as a successful stop. Each run now records
`peaks.stoppingThresholdObserved` as 1 for an observed crossing or 0 for a
censored final observation. The taxi unbraked roll intentionally never stops;
its stopping-time/distance cadence comparisons are null. Capped values with
indicator 0 are not stopping observations.

The first below-threshold time/distance are observed at physics-slice endpoints,
so they include slice quantization. Cadence differences in stopping observations
and final position are **diagnostics, not a fleet-wide pass against airborne
cruise bounds**. In particular, the ground model still advances position using
end-of-slice speed. This harness exposes that integration difference without
changing the model or relaxing the existing airborne benchmark's limits.

Baseline comparison reuses the handling report comparator for compatible sampled
states, flags and numeric metrics, with its existing 1e-7 tolerance. It also
requires matching full-slice replay hashes, so an unsampled change cannot silently
pass. Node/platform/architecture/lockfile, conditions, units, limits, harness and
comparator must match. Missing samples, failed reports, malformed/incomplete
repeat hashes and unlike experiments are rejected.
Each report must also contain every declared aircraft/scenario/engine/cadence
combination exactly once, with matching run labels. Two reports missing the same
combination cannot serve as complete evidence for each other.
Each run must retain its initial and final timestamps and one observation in
every declared sampling window. Matching reports with the same missing or
duplicated samples are rejected before their recorded values are compared.
Cadence summaries must contain each diagnostic run once and agree with the
stored endpoint and stopping observations. Missing, duplicated or stale derived
diagnostics invalidate either report; row and field ordering do not matter.

Exit status is 0 for passing checks with an unchanged optional baseline, 1 for a
failed check or changed baseline, and 2 for invalid configuration, unavailable
engines or incompatible evidence. Changed evidence is written to `--output` for
review; it is not a claim that an aircraft became better or worse.

The default recordings are artificial straight idle rolls on flat terrain. They do not measure
touchdown, sloped or wet runways, crosswind, powered run-ups, brake
heating or certified stopping distances. The older brake and landing tests keep
their own contracts.

## Matched fleet evidence

[Recorded evidence](braking-benchmark-evidence.json) compares the fresh base
`c1a6b681361ffb08466b5488fdf5dd912db23d54` with harness implementation
`8d550ecf2f6bf442505e39e429b72f91b5d6edf2` using the identical executing script.
Each report contains all 19 fixed-wing types, three recordings, two engines,
three cadences and three trials: 342 cases and 1,026 trials. Every check passed,
with exact repeats. The largest per-slice backend difference was approximately
8.53e-14 across recorded numeric fields. Sampled states, metrics and all full-slice
replay hashes match the baseline. Simulation-source, WASM and lockfile hashes
are identical; the harness does not change the flight model.

The largest endpoint cadence displacement was 0.008882 m in the widebody held
roll; the largest difference in observed stopping distance was 0.009870 m for
the jet held roll. The largest observed stopping-time difference was 0.008 s.
Those observations are under the current conditions only, and retain their slice
quantization; they are not new physical-accuracy claims or universal limits.

The new diagnostic and established brake suite passed 15 tests, including
matched, changed, incomplete and incompatible baseline cases and CLI exit
statuses. The WASM source/binary manifest check also passed. The later
documentation/evidence commit leaves the measured harness and simulation intact.
Raw reports are retained losslessly as gzip files in the persistent handling
session; evidence includes raw JSON and gzip SHA-256 hashes, environment,
conditions, units, repeats and each aircraft's 120 Hz JavaScript observations.
