# Changing idle-sink reference

`scripts/measure-powered-sink.js` isolates a changing vertical-speed target
without stalls, attitude changes or arbitrary fine-step truth. The target
changes because engine spool changes at a fixed throttle lever. This provides
an independent analytic reference for the integration gap left open by the
[constant-target displacement correction](vertical-displacement.md).
No simulation, aircraft or input code changes are included in this diagnostic.

## Reference and domain

Let spool be $q$, held throttle $L$, spool response $a$, vertical response $r$
and idle-sink coefficient $b$. With level attitude, no low-speed sink and spool
below the clipping and response thresholds, the current model's continuous
equations are

$$q'=a(L-q),\qquad v'=r[-b(0.32-q)-v],\qquad y'=v.$$

Set $C=-b(0.32-L)$ and $D=b(q_0-L)$. With

$$K(t)=\begin{cases}\dfrac{e^{-at}-e^{-rt}}{r-a}&r\ne a,\\te^{-rt}&r=a,\end{cases}$$

the independent reference is

$$q(t)=L+(q_0-L)e^{-at},$$
$$v(t)=C+(v_0-C)e^{-rt}+DrK(t),$$
$$y(t)-y_0=Ct+(v_0-C)\frac{1-e^{-rt}}{r}
+D\left[\frac{1-e^{-at}}{a}-K(t)\right].$$

The implementation uses `expm1` and a symmetric exponential difference to
retain precision for equal and nearby response rates. Tests independently
integrate the defining three equations with RK4, including equal/nearby rates,
zero sink and constant targets. The oracle does not call the flight model's
mixing or displacement helpers.

This is an exact solution of a restricted **arcade-model equation**, not a
physical flight reference. It applies only while attitude stays level, the
low-speed-sink term is zero, and spool stays below 0.32. Both spool endpoints
are below that limit and below the model's 0.35 response switch. The model uses
`spoolUp` throughout this domain even for decreasing spool; scenario labels
describe spool direction, not a separate response coefficient.

## Experiment

Trainer and aerobatic aircraft start in manual flight at `(0, 5000, 1900)` m
over flat 78 m terrain, at their defined cruise speeds, default gear, zero
flaps/trim/attitude, calm wind and seed zero. Initial vertical speed equals
the initial idle-sink target. Spool-up uses initial spool 0.1 and held throttle
0.3; spool-down uses initial spool 0.3 and held throttle 0.1. No state is written
after initialization. There are no control events; neutral controls still pass
through unmodified `FlightInputs` and its ordinary 1/120 s maximum slice.

Each two-second trial runs with explicit JavaScript and WASM engines at
120/240/480/960/1920 Hz frames, 30 Hz and repeating irregular intervals
`[0.011, 0.023, 0.083, 0.017, 0.13, 0.003]` s. Defaults give 56 cases and
three exact-hash repeats per case. Quarter-second observations occur at actual
render boundaries; the reference is evaluated at the actual flight clock,
and observation never changes the physics partition.

Every slice checks finite airborne non-stalled state, neutral level attitude,
unchanged throttle, spool domain, positive margin above the low-speed-sink range, quaternion norm,
and analytic spool agreement. Final clocks and slice limits are checked.
Every state/control/duration contributes to the repeat hash. First trials
compare every recorded field and flag on every slice between engines; memory
retains only one dense pair at a time. Raw reports retain sparse observations,
all-slice hashes and peak absolute analytic errors over the whole trial.
Spool, vertical-speed and altitude errors are separate, signed observations.
Existing backend, quaternion, clock and baseline tolerances are reused. **No
altitude or vertical-speed error acceptance bound is introduced.** A future
model correction can therefore reduce the observed error without changing
this diagnostic's pass criteria.

## Reproduce and compare

Use Node 22 and repository dependencies. The baseline checkout needs its
matching WASM and dependency lock; execute the same current harness for both.

```sh
node scripts/measure-powered-sink.js --root /tmp/aeronaut-baseline --output /tmp/sink-baseline.json
node scripts/measure-powered-sink.js --baseline /tmp/sink-baseline.json --output /tmp/sink-candidate.json
node --test --test-concurrency=2 tests/powered-sink.test.js tests/vertical-displacement.test.js
node scripts/build-wasm.js --check
```

`--repeats 2` is available for a faster matched experiment. Reports include
conditions, reference parameters, units, commits, dirty status, source/WASM/
harness/comparator/lockfile hashes and execution environment. Comparisons
require compatible conditions and execution versions, a complete matrix,
complete observation windows, consistent analytic values/errors and exact
repeat hashes. Each report must retain complete, finite per-slice error,
speed-margin and slice summaries. Matching omissions in both reports are invalid.
Sampled changes use the existing baseline tolerance; unsampled
replay changes are also detected. Exit status is 0 for passing unchanged
evidence, 1 for failed checks or changed observations/replays, and 2 for
invalid configuration or incompatible evidence.

## Evidence and limits

The [committed summary](powered-sink-reference-evidence.json) records matched
clean baseline/candidate provenance, component curves and raw/compressed
digests. Full raw JSON and focused TAP remain compressed in the routine's
local evidence directory. The candidate adds the diagnostic only; its product
source and checked-in WASM must match the baseline exactly.

The matched reports each contain 56 cases and 168 trials. All integrity checks
pass, and sampled observations, peaks and every full-slice replay hash are
identical between baseline and candidate. Worst per-slice backend difference
is 9.09e-13 in the recorded fields' respective units. At 120 Hz, the largest
two-second altitude error is 0.00496828 m, while the largest endpoint
vertical-speed error is 0.000471291 m/s. The largest vertical-speed error
anywhere in those trajectories is 0.00921584 m/s, showing why endpoints alone
are insufficient. At 1920 Hz, the largest altitude error is still 0.000311978 m:
even that finite trajectory retains error against the analytic solution.
Spool follows its analytic solution to floating-point precision; vertical
motion freezes the changing sink target at each slice's endpoint. The summary
retains separate curves, signed endpoint errors and full-trajectory peaks.

This workload excludes spool threshold crossings, stalls, banking, wind,
autopilot, touchdown and helicopter motion. It does not solve or measure all
the coupled low-speed errors in the stall experiment. The analytic values
are accuracy references for these restricted equations; the observed errors
do not establish physical accuracy, handling preference or certified performance.
