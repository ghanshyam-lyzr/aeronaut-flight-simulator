# Stall threshold crossing and frame cadence

The controller used the stall flag at the **end** of each physics slice to apply
its automatic nose drop for either the entire slice or none of it. A slice that
accelerated out of stall therefore lost its earlier stalled contribution. A
slice that entered stall applied the contribution before the crossing as well.
Different render-frame boundaries repartition the 1/120 s maximum physics slices,
so this binary choice changed attitude and the subsequent flight path.

Both engines now estimate the fraction below the threshold by linearly
interpolating the speed-minus-effective-stall-speed margin at the start and end
of a slice. That fraction scales only the duration of the existing nose-drop
response. The start margin includes the initial bank; the end margin includes
the updated bank and speed. Stall flags still use the existing endpoint threshold,
and assist disengagement still follows that flag. The stall speed, nose-drop
rate/target, input shaping and aircraft tuning are unchanged.

This is a numerical correction to an arcade model, not a physical stall/AoA model
or real-world recovery guidance. Linear interpolation is an approximation to the
coupled motion. Engine spool, speed, sink and position still use their existing
integration, so the correction does not make the whole model independent of step
partition or guarantee the cruise benchmark's bounds throughout the envelope.

## Reproduce the diagnostic

With Node 22 and the repository dependencies installed:

```sh
node scripts/measure-stall-crossing.js --output /tmp/stall-candidate.json
# Execute the same current measurement script against a baseline checkout:
node scripts/measure-stall-crossing.js --root /tmp/aeronaut-baseline --output /tmp/stall-baseline.json
```

Use the same current script for both commands and a baseline containing the same
fleet and dependency lock. `--root` changes the measured simulation, not the
executing script. The report identifies the commit, dirty status, tracked source,
WASM binary and executing-script hashes, Node/platform/CPU and lockfile hash.
Raw per-slice traces include actual step durations, position, quaternion, speed,
spool, attitude, sink, load, clocks and flags. All units and exact initial states
are embedded in the report.

Every fixed-wing aircraft starts level at `(0, 5000, 1900)` m over flat terrain at
78 m, at 95% of its clean wings-level stall speed, full throttle and **zero spool**,
manual control, neutral trim, clean flaps and default gear. This artificial
initial condition isolates a short speed crossing as the engine powers up; it is
not an induced stall entry or the scored recovery exercise. A pitch command of
−0.2 begins at 0.013 s and releases at 1.013 s through ordinary `FlightInputs`.
No state is written after initialization. Calm wind uses seed zero.

Four flight seconds run on explicit JavaScript and WebAssembly engines at 120 Hz,
30 Hz and the same irregular frame intervals as the handling benchmark. Each case
repeats three times, hashing every shaped control and per-slice observation;
one full trace and all repeat hashes are retained. Rotorcraft are excluded because
they do not use this stall contract. The first observed stall and first subsequent
exit are recorded at slice endpoints; exit does not imply a stable recovery.

The script checks finite state, airborne flight without a crash, normalized
quaternions, complete clocks, observed stall/exit, exact repeats and per-slice
engine parity using the existing handling/WASM tolerances. Exit status is 0 for
those checks, 1 for their failure and 2 for invalid configuration or unavailable
engines. **Cadence differences are diagnostic observations, not a fleet-wide pass.**
The existing cruise limits are recorded for context; no low-speed limits were
invented or widened. The trainer regression separately requires the existing
1 cm / 0.0001 rad endpoint bounds. Other types may still exceed them.

The separate [timestep-refinement diagnostic](stall-refinement.md) compares
120 through 1920 Hz trajectories with the same implementation's finest
recorded step. It also records 30 Hz and irregular frames. This distinguishes
render-cadence agreement from convergence without changing the experiment or
claiming that a finite-step reference is an exact physical solution.

`tests/stall-crossing.test.js` checks the exact exposure integral for a linear
margin across several partitions and scales, threshold equality, a real exiting
slice on both engines for every fixed wing, and repeated trainer flight through
both backends and all three cadences. Existing banked-stall, stall-recovery,
handling and WASM suites retain their own contracts.

## Matched measurements

[Evidence](stall-crossing-evidence.json) compares `main`
`89d2a2ef40e27497bc6c6e6c5a37b15d3a2fa06f` with implementation
`be0e53f8c3dac4b2ef9f8a787b39f14142545c91`, using the identical executing diagnostic.
Each report contains all 19 fixed-wing aircraft, both engines, three cadences and
three trials: 114 cases and 342 trials. Measurement-integrity checks passed,
including exact repeated hashes and per-slice engine parity within 1e-7.

The trainer's worst cadence endpoint displacement decreased from 0.101247 m to
0.003986 m, and its attitude difference from 0.000961026 rad to 0.000018014 rad.
Every measured fixed-wing type has lower worst displacement and attitude error.
The **airliner, fighter and jet still exceed 1 cm position difference** in this
artificial low-speed workload; the largest remaining displacement is 0.018411 m
for the J8. All candidate attitude differences are below 0.0001 rad. These are
numerical comparisons, not flight-quality scores, and no limit was relaxed.

A separate full-fleet cruise/hover comparison reuses the passing asymmetric
reference at `854277ca48f09aa87d702f42de9a8d5f2ff12300`: its tracked simulation-source
hash exactly matches the fresh `main` baseline above, and the executing cruise
harness, conditions and environment match. All 792 cases / 2,376 trials pass,
with no changed saved sample or peak values. This reuses validated unchanged
code while checking that the correction stays confined to stall crossings.

The focused stall/banked-stall/recovery/WASM suite passed 55 tests; after tightening
the diagnostic's missing-value check, its three focused tests passed again.
The native engine was rebuilt with Emscripten 3.1.64 and its source/binary manifest
check passed. Raw JSON, compressed losslessly, and test logs remain in the
persistent handling session; the evidence records both raw and gzip hashes,
exact provenance, environment, units, repeats and the remaining limitations.
