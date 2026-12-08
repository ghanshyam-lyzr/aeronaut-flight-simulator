# Taxi-power braking recordings

`node scripts/benchmark-brakes.js --power taxi` complements the default idle
rollouts with a steady taxi-power condition. Existing brake tests held four
representative aircraft against taxi power; this workload records the full
fixed-wing fleet through both explicit engines and all three render cadences.
It changes no flight code, brake tuning, aircraft content or input shaping.

## Reproduce

Use Node 22 and the repository's existing dependencies:

```sh
node scripts/benchmark-brakes.js --power taxi --root /tmp/aeronaut-baseline --output /tmp/taxi-baseline.json
node scripts/benchmark-brakes.js --power taxi --baseline /tmp/taxi-baseline.json --output /tmp/taxi-candidate.json
```

Run the same current executing script for both reports. A baseline checkout must
contain the selected fleet and matching lockfile. `--aircraft trainer,widebody,racer`
selects a subset; the default selects every fixed-wing type. Repeat count defaults
to three, with `--repeats 2` available for a smaller comparison. Keep every option
identical between reports. Only `idle` and `taxi` are accepted power conditions;
misspellings fail. Idle remains the default. Conditions, units, source/binary/
harness/comparator hashes, raw observations and comparison guards follow the
[braking diagnostic](braking-benchmark.md), including its complete run matrix.
Idle and taxi experiments, or different harness versions, are incompatible.

## Recorded condition

All aircraft begin rolling north at 5 m/s over flat 78 m terrain, gear down,
clean flaps, neutral trim and assist off. Both the throttle lever and spool begin
at 0.3 and remain there: the recording contains no throttle commands. This is
steady taxi power, rather than an engine start or powered run-up. Initial
position, speed, power, brake strength, ground target speed and response rate are
recorded per aircraft. Velocity and airspeed are synchronized before observation.
Wind is calm with seed zero; reset supplies other defaults. No state is written
after initialization.

Each recording lasts 16 flight seconds:

- Unbraked rolling uses no brake command and should keep moving under power.
- Held brakes begin at 0.013 s. The aircraft must reach zero and remain there
  against power, without creeping after the first zero-speed slice.
- Hold/release uses the same press, then releases at 12.013 s. The aircraft must
  reach zero while held, release pressure immediately, and roll again under the
  unchanged power. This later release differs from the idle one-second tap.

The real `FlightInputs` pipeline supplies the existing 0.8 s pressure ramp, with
all four independent response settings at 100%. Each case repeats on explicit
JavaScript and WebAssembly engines at 120 Hz, 30 Hz and the existing irregular
frame intervals. The input pipeline splits at frame/event boundaries and at its
1/120 s maximum slice. Every slice contributes to a repeat hash, and the first
trial compares every numeric state/flag between engines before temporary dense
traces are discarded. Sparse sampled observations and all hashes remain in JSON.

## Contracts and limits

Checks preserve finite grounded state without crashes, nonnegative speed,
bounded pressure/deceleration, normalized quaternions, complete clocks, exact
repeat hashes and the existing per-slice backend tolerance. Fixed throttle and
spool are checked every slice. Pressure-time integrals use the exact ramp area,
and no lingering pressure is allowed after release. Held braking must travel
less distance than the matching unbraked taxi roll.

The unbraked speed is checked against the ground model's exponential relaxation
toward the recorded taxi target at the recorded response rate. For the current
fleet and this initial condition, its acceleration cap is inactive. The target
is 10% of ground thrust at spool 0.3; no new drag, thrust or brake coefficients
are introduced. This is an arcade-model consistency check, not a physical
stopping model. The original idle coast law and brake-benefit ratios remain
active for idle recordings.

The idle stopping threshold is still 0.5 m/s, distinct from the exact zero used
for the powered hold. The unbraked taxi roll is expected to stay moving. Its
`peaks.stoppingThresholdObserved` is 0; the corresponding time/distance values
are censored at the final observation, not measured stops. Their cadence
stopping differences are null. Held/released rolls require an observed threshold
crossing and an exact zero. A missing required stop fails the run.

First below-threshold observations remain quantized to slice endpoints. Cadence
position and stopping differences are reported for review, without adding or
widening fleet-wide numerical bounds. The existing airborne and idle contracts,
strict report compatibility, complete run-matrix validation and full replay-hash
comparison remain in force. Exit statuses remain 0 for passing unchanged
measurements, 1 for a failed check/changed baseline and 2 for configuration or
incompatible evidence.

These artificial straight rolls assess one fixed power setting. They do not
measure touchdown, wet/sloped surfaces, crosswind, thermal brake effects, powered
run-ups, full takeoff thrust or certified stopping distances. They provide no
subjective flight-feel score and make no claim that brakes hold all power levels.
