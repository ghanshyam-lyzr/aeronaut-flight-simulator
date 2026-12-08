# Repeatable handling benchmark

`npm run benchmark:handling` measures the flight model through the same timestamped
`FlightInputs` pipeline used by the app. It complements the historical
`scripts/measure-handling.js` and the handling, stall, trim and landing tests.
It changes no flight tuning, aircraft definitions or rendering.

## Run and compare

With Node 22 and dependencies installed by `npm ci`:

```sh
npm run benchmark:handling -- --output /tmp/handling-baseline.json
# After a flight-code change, on the same Node/platform/architecture and lockfile:
npm run benchmark:handling -- --baseline /tmp/handling-baseline.json --output /tmp/handling-candidate.json
```

The JSON file contains the full report. With `--output`, stdout contains a small
JSON summary. Without it, stdout contains the report (invoke `node` directly if
redirecting stdout, to avoid npm's command banner).

To measure another checkout using this exact harness, use `--root`:

```sh
git worktree add --detach /tmp/aeronaut-baseline BASE_COMMIT
(cd /tmp/aeronaut-baseline && npm ci)
node scripts/benchmark-handling.js --root /tmp/aeronaut-baseline --output /tmp/handling-baseline.json
node scripts/benchmark-handling.js --baseline /tmp/handling-baseline.json --output /tmp/handling-candidate.json
```

`--aircraft trainer,fighter,widebody,tandem` selects a smaller experiment; the
default includes every fleet id in sorted order. `--repeats 2` changes the default
three trials (allowed range 2–20). Keep these options identical when comparing.
`--response 0.5` selects 50% response for all four stick/power axes; `--response 2`
selects 200%. Any finite value from 0.5 to 2 is accepted, defaulting to 1 (100%).
The exact per-axis values are recorded in `conditions.response` and must match
the baseline. Out-of-range values fail instead of silently clamping. Brakes and
the trim wheel retain their existing independent rates.

To rotate response workloads, generate a separate matching baseline for each:

```sh
node scripts/benchmark-handling.js --root /tmp/aeronaut-baseline --response 0.5 --output /tmp/slow-baseline.json
node scripts/benchmark-handling.js --response 0.5 --baseline /tmp/slow-baseline.json --output /tmp/slow-candidate.json
# Repeat both commands with --response 2 and separate fast report paths.
```

Individual `--pitch-response`, `--roll-response`, `--yaw-response` and
`--throttle-response` options override `--response` for that axis, regardless of
argument order. Omitted axes keep the uniform value (or the default 1). Each
override must be a finite number from 0.5 to 2; unknown or duplicate options fail.
This reproduces the app's independent response preferences, including a slow
pitch input alongside a fast roll input:

```sh
node scripts/benchmark-handling.js --root /tmp/aeronaut-baseline --response 0.75 --pitch-response 0.5 --roll-response 2 --throttle-response 1.5 --output /tmp/asymmetric-baseline.json
node scripts/benchmark-handling.js --response 0.75 --pitch-response 0.5 --roll-response 2 --throttle-response 1.5 --baseline /tmp/asymmetric-baseline.json --output /tmp/asymmetric-candidate.json
```

The API equivalent is `runBenchmark({ response: 0.75, axisResponse:
{ pitch: 0.5, roll: 2, throttle: 1.5 } })`. Only known axes and numeric values
are accepted; caller settings are not mutated. Reports store the four resolved
values in `conditions.response`, so equivalent configurations share a baseline
and a difference in any axis makes the baseline incompatible. Input events,
trim/brake rates and flight tuning are unchanged.

`--wind-seed 1` selects the mixed-gust recording's deterministic wind phase;
the default remains 42. Only integers from 0 to 1,000,000 are accepted, matching
the wind model's seed range without silent rounding or clamping. Calm recordings
and input timestamps stay unchanged. The exact seed is recorded with the wind
conditions; a different seed requires its own matching baseline:

```sh
node scripts/benchmark-handling.js --root /tmp/aeronaut-baseline --wind-seed 1 --output /tmp/seed1-baseline.json
node scripts/benchmark-handling.js --wind-seed 1 --baseline /tmp/seed1-baseline.json --output /tmp/seed1-candidate.json
```

Choose a baseline checkout containing the same selected aircraft. Use
`--aircraft` on both commands when comparing a fleet subset across revisions.

Reports include the measured checkout's commit and dirty status, a SHA-256 of
tracked `src/`, `native/`, package and lockfile contents, the executing harness's
hash, the WASM binary hash, Node, OS, CPU, architecture and dependency-lock hash.
A dirty checkout is identified explicitly; a commit alone does not describe it.

Exit status is 0 for passing checks with no baseline change, 1 for failed checks
or changed baseline measurements, and 2 for invalid configuration, nonfinite
flight data, unavailable engine, or an incompatible baseline. A changed baseline
is a request to review the motion, **not** a claim that handling became worse.
An incompatible baseline is never treated as a pass. A failing comparison is
still written to `--output`; a configuration/incompatibility error leaves that
path untouched.

## Experiment

Each trial creates a fresh controller over flat terrain at 78 m. Aircraft start
at `(0, 5000, 1900)` m, level, heading north, with assist off, clean flaps and their
default gear and cruise/hover power. Exact initial speeds, power, rotor state and
velocity are embedded in `conditions.initials`; the other controller reset
defaults are supplied by the recorded source revision. There is no wall clock,
random input or adaptive pilot.

Each aircraft flies six four-second recordings: neutral, separate positive to
negative pitch/roll/yaw steps followed by release, a trim reversal and release,
and combined small inputs with gusts seeded at 42. The trim wheel is held at +0.5
from 0.013–1.013 s, then −0.25 until 2.013 s, then released. At the documented
2°/s full-input wheel rate, supported fixed-wing aircraft retain +0.5° trim;
rotorcraft and free-attitude aircraft ignore the wheel. This uses the existing
trim contract in `tests/trim.test.js`, not a new handling preference. Every
timestamp, axis value, response preference and wind
parameter is stored in `conditions`. Commands reach `FlightInputs`, rather than
bypassing its input shaping. Throttle/collective is exercised in the mixed run.
Each recording is replayed on explicit JavaScript and initialized WebAssembly
backends: silent fallback is an error.

The reference cadence is 120 Hz. Additional 30 Hz and recorded irregular render
intervals feed the same events. `FlightInputs` supplies physics slices at most
1/120 s, splitting at input and frame boundaries, including floating-point
remainders. This is a cadence-consistency experiment, not a hardware-FPS test.
The report records actual slice counts and minimum/maximum intervals. Traces are
sampled at the first frame at or after each quarter second, retaining actual
sample times and the final endpoint; sampling never repartitions a frame.

Raw traces retain position, orientation, velocity, airspeed, angular rates, load,
power, trim, flight/wind clocks and state flags, with units. Per-slice extrema
retain angular-rate peaks and load bounds. Each trial hashes **every** integrated
slice, including its duration, shaped controls and measured state. Matching
repeat hashes demonstrate exact replay within this environment, even for motion
between saved trace samples. Full sparse traces are saved once per case; all
trial hashes are retained.

## Checks and limits

All integrated slices must remain finite, quaternions normalized within 1e-12,
clocks within 1e-10 s of the recording duration, and flights free of crashes.
Same-case repeats must hash identically. Engine parity compares raw samples at
1e-7 absolute tolerance, as in `tests/wasm.test.js`. Cadence endpoints must remain
within 1 cm position, 0.0001 rad attitude and 1e-12 throttle, with matching flags,
following the combined-input bounds in `tests/handling.test.js`.

Saved-baseline comparison checks every retained sample, flag and per-slice peak
with the same 1e-7 numerical comparison tolerance. It rejects different scenario
conditions (including initial state, repeats, cadences and aircraft selection),
harness versions, units, limits, Node versions, platforms, architectures or
dependency lockfiles, and rejects incomplete or failing baselines. CPU and OS
release remain recorded context; no execution timings are compared.
Both reports must contain unique run IDs and cover the same run set. Reordering
runs is allowed; duplicating a candidate run cannot replace another recording.

The comparison's `worst` summary includes both samples and per-slice peaks. A
sample identifies its run, sample index and field; a peak identifies its run and
a `peaks.`-prefixed field. It reports the largest absolute numerical difference
across these fields, whose units differ; consult `units` for the field's meaning.
It is not a normalized severity score. `changes` retains the individual changes.

These numerical limits identify reproducibility and changes in simulation
behavior. They are not aircraft operating limits or a rating of pilot preference.
Sparse baseline traces and extrema can miss changes between samples that preserve
both; per-slice repeat hashes are not compared across revisions, because even
sub-tolerance numerical drift changes a hash. This short airborne experiment does
not assess takeoff, touchdown, stall recovery, assist capture, maximum envelope,
DOM-to-simulation latency or physical accuracy. Existing focused suites cover many
of those behaviors; hardware and subjective flight testing remain separate.

The separate [stall-crossing diagnostic](stall-crossing.md) measures an artificial
low-speed power-up state, including known residual cadence differences. Its
observations do not expand this cruise/hover benchmark's acceptance contract.

`tests/handling-benchmark.test.js` exercises actual fixed-wing and rotorcraft runs
on both engines, exact repeats, intermediate-motion/flag/peak detection,
incompatible and corrupt baselines, CLI output and nonzero exit statuses. The
trim recording is checked against its exact held-time integral (within the
existing trim suite's 1e-9 rad tolerance), including the released hold and the
absence of trim on rotorcraft. Existing reports without this recording are
incompatible; regenerate both reports with the same current harness.

## Initial measurement

[Recorded evidence](handling-benchmark-evidence.json) compares `main`
`39b3e91d62d3d44acc95a54fc30492817d381c93` with the benchmark implementation at
`fa62664784ae8c55631bbbe0320d0a6a6b80080f`, using the identical executing harness
on Node v22.23.4, Linux x64. Each report includes all 21 aircraft, five recordings,
both engines, three cadences and three trials: 630 distinct cases and 1,890 trials.
All repeated trials matched exactly, all checks passed, and the baseline comparison
found zero changed sample or peak values. Flight physics are unchanged by this PR.

The largest cadence endpoint displacement was 0.003371 m; the largest attitude
difference was 4.9001e-6 rad. Maximum JavaScript/WASM sample difference was
3.411e-12 m in `position.z` (J8 neutral at 120 Hz). Both full regression suites
passed all 789 tests, and the production build passed with Vite's chunk-size
advisory. The evidence JSON records exact values, provenance and raw-report
hashes. The roughly 9 MB raw report files remain in the persistent routine session
instead of enlarging the repository; the commands above reproduce them.
The baseline's tracked files were clean; its recorded dirty status is the
untracked `node_modules` symlink used to share the same installed dependencies.
The candidate report was measured from a clean checkout of the implementation.

## Trim recording expansion

[Trim expansion evidence](handling-trim-benchmark-evidence.json) compares the same
baseline `39b3e91` with implementation `7a9c13c`, using the expanded harness for
both checkouts. Across all 21 aircraft, six recordings, both engines, three
cadences and three trials, each report contains 756 cases and 2,268 trials.
All replay, engine and cadence checks passed with no changed baseline sample or
peak values. The 126 trim cases also matched the held-time integral at every
saved sample: worst absolute error was 5.725e-17 rad against the existing
1e-9 rad tolerance. Unsupported aircraft retained zero trim. Focused benchmark
and trim suites passed; raw reports and logs remain in the persistent routine
session at the path recorded in the evidence JSON.

This short recording adds a saved-baseline check for trim reversal and release.
Long-term hold, saturation, runway behavior and assist handover remain covered
by `tests/trim.test.js`; they are not measured by this recording.

## Response workload coverage

[Response evidence](handling-response-benchmark-evidence.json) rotates the same
experiment through the supported 50% and 200% stick/power response limits. Both
settings cover all 21 aircraft, six recordings, both engines, three cadences and
three exact repeats: 756 cases and 2,268 trials per report. Each uses its own
matching baseline at `39b3e91` and the same executing harness as the candidate
implementation at `23c813c`.

All replay, engine-parity and cadence checks passed, and both baseline comparisons
found no changed saved samples or peaks. The focused benchmark, controls and trim
suites passed all 35 tests, including response-dependent early motion, unchanged
trim, invalid arguments and rejection of mismatched-response baselines. Exact
checks, response values, environment, provenance and raw-report hashes are in the
evidence JSON. Raw reports remain in the persistent routine session.

These workloads set the four axes uniformly. Asymmetric response settings and
intermediate values are not exhaustively measured; the existing short-airborne
coverage limitations still apply. Changing response intentionally changes early
control motion, so only reports with the same response are comparable.

## Wind-seed workload coverage

[Wind-seed evidence](handling-wind-benchmark-evidence.json) measures seed 1 against
baseline `6dce7e5` with the same executing harness on both checkouts. All 22
current aircraft, including the Sova U1 ultralight, cover six recordings, both
engines, three cadences and three exact repeats: 792 cases and 2,376 trials per
report. All numerical checks passed, all repeats matched exactly, and the
baseline comparison found no changed saved samples or peaks. The tracked flight
source, dependency lockfile and WASM binary match between the measured checkouts.

The focused benchmark and wind suites passed all 28 tests. These exercise another
seed's effect on fixed-wing and rotorcraft flight, unchanged calm recordings,
matching/mismatched seed baselines, default and boundary seeds, invalid arguments
and CLI output. Full exact initial states and per-slice repeat digests remain in
the raw reports at the evidence JSON's session-local path.

Only seed 1 receives full-fleet measurement here; the integer range is not
exhaustively tested. Default seed 42 is retained and covered by the focused
suite. These short airborne recordings retain the numerical and scope limits
above; they do not establish weather realism or preferred aircraft handling.

## Asymmetric response measurement

[Recorded evidence](handling-asymmetric-response-evidence.json) compares `main`
`3d4494d3e0c2e738abc7e5db936cd511840bd38a` with implementation `854277ca48f09aa87d702f42de9a8d5f2ff12300`, using the same executing harness with pitch
response 0.5, roll 2, yaw 0.75 and throttle 1.5. Both reports cover all 22 aircraft,
six recordings, two engines, three cadences and three trials: 792 cases and 2,376
trials per report. All checks and exact repeated trials passed; the matching
baseline comparison found no changed sample or peak values. The largest cadence
endpoint displacement was 0.003321 m, attitude difference 0.000016379 rad, and
JavaScript/WASM sample difference 4.548e-12 m. The existing limits are unchanged.

The focused benchmark/control suite passed 26 tests, covering pitch-override
isolation on fixed-wing and rotorcraft, partial overrides, argument order,
equivalent resolved configurations, changed-axis baseline rejection and invalid
settings. Exact commits, raw-report hashes, environment, units, repeats and
limitations are in the evidence JSON. This one asymmetric combination adds
coverage of mixed preferences; it does not exhaust the four-dimensional response
space or assess low-speed recovery, physical accuracy or subjective handling.

[Ground-braking diagnostic](braking-benchmark.md) adds separate recorded coast,
held-brake and press/release rolls with explicit engines and matching baselines.
Its ground cadence observations do not expand the airborne acceptance contract.
