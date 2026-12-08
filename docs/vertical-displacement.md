# Damped vertical displacement

Fixed-wing vertical speed already uses exponential damping, but altitude used
the new endpoint speed for the entire step. A level aircraft with an initial
climb or sink therefore travelled different vertical distances when the same
interval was partitioned differently, even with a constant target velocity.

Both JavaScript and C++ now integrate the existing damping equation over each
physics slice. For initial velocity $v_0$, fixed target $T$, response $r$ and
slice duration $h$, the displacement is

$$\Delta y = Th + (v_0-T)\frac{1-e^{-rh}}{r}.$$

`expm1` retains the exponential difference at short intervals; zero response
has displacement $v_0h$. The existing endpoint velocity update and responses
(2.1/s conventional, 8/s free attitude) are unchanged. Targets are still
evaluated once per slice. This removes one integration error; it does not
integrate the coupled speed, spool, attitude and target trajectory exactly.

## Velocity contracts

`state.verticalSpeed` remains the endpoint velocity for the variometer, load
measurement and touchdown sink. `state.verticalTravelSpeed` is the integrated
vertical displacement divided by the last physics slice duration. The shared
`groundVelocity`/`flightPathVelocity` helper uses this average, retaining its
displacement contract for the marker, terrain look-ahead and other consumers.
`verticalTravelEndpoint` records the corresponding endpoint, so a direct edit
of `verticalSpeed` invalidates the cached average. Reset and legacy states
fall back to `verticalSpeed`. Both scalars cross the generated WASM boundary.

Horizontal displacement, ground roll, helicopter motion, input shaping and
load-factor equations retain their existing behavior. The existing ground
rotation altitude jump is also unchanged. The loop/roll accelerometer test
now uses endpoint vertical velocity for its independent load calculation;
its tolerance and load/sign requirements are unchanged. Separate displacement
tests retain the travel-velocity contract rather than treating an interval
average as an endpoint sample.

## Reproduce the checks

```sh
node scripts/build-wasm.js --check
node --test tests/vertical-displacement.test.js
node --test --test-concurrency=2 tests/flight.test.js tests/flight-path.test.js tests/handling.test.js tests/wasm.test.js tests/wind-stability.test.js tests/landing-mission.test.js tests/aerobatics.test.js tests/stall-crossing.test.js tests/stall-refinement.test.js
node scripts/measure-stall-refinement.js --root /tmp/aeronaut-baseline --output /tmp/refinement-baseline.json
node scripts/measure-stall-refinement.js --baseline /tmp/refinement-baseline.json --output /tmp/refinement-candidate.json
```

The baseline checkout must have its matching checked-in WASM and dependencies.
Use the same current refinement script for both measurements. A changed replay
returns status 1 even when all numerical integrity checks pass; inspect the
saved `checks` and `comparison` separately.

The independent analytic fixture initializes trainer and aerobatic types in
level manual cruise at `(0, 5000, 1900)` m, zero pitch/bank/trim, calm seed-zero
wind, neutral controls, and initial vertical speed of either -8 or +8 m/s.
It runs for two seconds at 120 Hz, 30 Hz and repeating irregular frame intervals
`[0.011, 0.023, 0.083, 0.017, 0.13, 0.003]` s, on both explicit engines.
The controller retains its normal internal subdivision. The target remains
zero and the analytic solution is known at every observation. The tests allow
1e-9 m world-coordinate accumulation error and 1e-12 m/s endpoint error, purely
numerical limits. They also cover nonzero targets, velocity reversals, partition
additivity, reset, legacy state and direct-edit cache invalidation.

The matched fleet experiment uses the unchanged
[low-speed refinement workload](stall-refinement.md), including all fixed-wing
types, both explicit engines, seven cadences and three exact-hash repeats.
It retains all existing finite-state, clock, engine parity and flight contracts.

## Matched evidence

See [the evidence summary](vertical-displacement-evidence.json) for exact
commits, environment, conditions, units, source/WASM/harness digests, component
curves and hashes of retained compressed raw reports. Raw reports and the
two-repeat analytic probe remain in this routine's local evidence directory.
The baseline reuse proof reconstructs the starting main branch's tracked
source bytes and verifies identical source, WASM, harness and comparator hashes
against the previously measured clean reference. Later documentation changes
do not change the measured implementation.

The two-repeat analytic reports contain 24 cases each. Worst endpoint altitude
error falls from 0.08004168 m to 5.46e-12 m; worst endpoint vertical-speed error
stays 3.33e-16 m/s. The full low-speed candidate has 266 cases/798 trials and
passes every integrity check, with worst per-slice backend difference
1.37e-11 in the recorded fields' respective units. All saved numbers other than
altitude, every flag and every recorded peak are exactly unchanged.

This isolated correction **does not improve most low-speed refinement
differences**. At 120 Hz, 12 aircraft/backend cases have smaller vertical
differences and 26 have larger ones. The largest position difference from the
same engine at 1920 Hz increases from 0.385041 m to 0.399452 m (fighter/WASM).
The largest vertical difference increases from 0.095051 m to 0.125369 m, on
different aircraft. The largest candidate/base altitude shift at four seconds
is 0.093251 m. The retained component curves show the other cadences too.
These observations are consistent with cancellation between the old endpoint
displacement error and errors in the changing target, but do not prove that
explanation. The target evaluation remains a separate integration problem;
the reason for this change is the independent constant-target contract.

The [changing idle-sink diagnostic](powered-sink-reference.md) now isolates
one changing-target case with an independent analytic solution, rather than
using a finite finer-step trajectory as truth. It measures both vertical
velocity and altitude without changing the simulation.

This is numerical consistency of an arcade model, not physical flight accuracy,
certified performance or a subjective handling score. The 1920 Hz trajectories
are finite references, not limiting solutions or physical error bounds. Residual
coupled low-speed errors remain and no existing limit is relaxed.
