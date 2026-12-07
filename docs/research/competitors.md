# Competitor research

Cumulative evidence and scoped opportunities for Aeronaut. Add substantive findings here; a new access date alone is not a research update. Source descriptions are documentation observations, not hands-on product tests. Recommendations are proposals, not shipped behavior or measured improvements.

## 2026-12-07 — Reviewing the last approach

### Audience and baseline

Compared against Aeronaut `main` at [`39b3e91d62d3d44acc95a54fc30492817d381c93`](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/commit/39b3e91d62d3d44acc95a54fc30492817d381c93).

The [README](../../README.md) describes an accessible browser simulator with procedural alpine scenery, keyboard/mouse/touch controls, flight assist, landing missions, crosswind practice and checkpoint flying. It explicitly describes its flight model as an approximation, not certified training. **Interpretation:** prioritize short practice and exploration sessions; the repository does not establish audience demographics or willingness to pay.

Repository observations at that commit:

- [Landing results in `src/main.js`](../../src/main.js) (`updateLandingUI`) show touchdown sink, alignment, speed and centreline offset, or explain that no touchdown was recorded. Retry starts a fresh attempt. These are useful outcomes but do not show the approach unfolding over time.
- The same file's `flightTrail`, `navScene` and `tick` retain a bounded horizontal map trail. Samples contain `x` and `z`, with no attitude, height or per-sample flight timestamp. This existing navigation trail is not a flight replay.
- [Ranked runs](../ranked-runs.md), [`RunRecorder`](../../src/run-recorder.js) and [`verifyReplay`](../../src/run-verifier.js) already record/reconstruct bounded control slices for authoritative score verification. `RunRecorder.observe` invalidates crashes/failed attempts and `finish` requires success. They are not a general recorder for reviewing failed approaches. The current `main.js` imports and result UI expose no flight playback controls.

These conclusions come from code/document inspection, not a rendered browser session. No Aeronaut or competitor performance, usability or learning benefit was measured.

### Sources and observed capabilities

**S1 — GeoFS, [Instructions](https://www.geo-fs.com/pages/instructions.php)**

- Publisher: GeoFS; accessed 2026-12-07 UTC. No publication/release date is stated for this page. It describes the live site's instructions, not a pinned application build.
- “Requirements” documents a WebGL 2 browser; “Option bar” documents a flight-record player with camera changes and local save/load; “Keyboard” assigns V to replay.
- Supports: replay is a documented, discoverable browser-simulator interaction. Does not establish recording fidelity, device performance, accessibility quality, or whether beginners learn faster.
- Relevance: a close delivery-format comparator for Aeronaut's browser experience. The shared browser format is useful; identical physics or audience is not assumed.

**S2 — FlightGear project wiki, [Instant Replay](https://wiki.flightgear.org/Instant_Replay)**

- Publisher: FlightGear project wiki (editable documentation); accessed 2026-12-07 UTC. Page describes FlightGear 2024.1 and later; that is a version scope, not its publication date. No publication date was established in this review.
- “Normal (memory-based) recordings” describes an automatic in-memory recording that prunes older detail. Playback supports pause, seeking, speed changes and a loop. “Stopping replay” distinguishes returning to the original position from taking over at a historical point.
- Supports: bounded recent-history review and an explicit distinction between observation and resuming flight are documented interaction patterns. Does not establish compatibility across all aircraft or browser suitability.
- Relevance: a broader simulator reference for the debrief interaction, not a like-for-like browser competitor or a target for system fidelity.

Both sources were opened directly during this review. No accounts, installations, purchases, competitor security tests, code or asset reuse were involved. Documentation claims remain unverified in the running competitor products.

### Prioritized opportunity

**First: propose a read-only local approach debrief.**

Observed gap: Aeronaut explains an attempt's final result, while S1 and S2 document ways to inspect the flight leading to that result. **Inference:** reviewing the flare, drift and alignment together may help a pilot decide what to change on retry. This is a hypothesis requiring pilot testing, not a demonstrated retention or training improvement.

Suggested first scope for a separate implementation PR:

1. Offer **Review approach** after completed and failed landing/crosswind attempts when recorded samples exist. Keep Retry and Free flight directly available. Keep pre-touchdown failures reviewable, and say when no history exists.
2. Capture a bounded recent window of simulation-time pose and relevant flight values in memory. A proposed prototype budget is the last 90 simulation seconds at 10 samples/second (at most 900 samples); these are design limits to test, not measured memory or fidelity results. Include endpoints/events, especially touchdown, so sampling does not hide the actual contact. Keep final metrics sourced from the activity result.
3. Let the pilot scrub and pause, view the aircraft from a chosen camera, and inspect airspeed, height above the runway, sink rate and alignment at the selected time. Label values and units. Identify the touchdown event when one exists. Interpolate attitude safely and retain discrete gear/flap changes rather than inventing intermediate configurations.
4. Keep review separate from the live simulation and from authoritative scoring. Freeze the terminal attempt while reviewing; closing returns to that same result. Playback must not advance physics, consume live controls, trigger another touchdown sound, write another flight-log record or submit a score. Do not add takeover, ghost racing, export/import or long-term replay storage in the first scope.
5. Support keyboard seeking and visible time/value text without requiring dragging; check touch use and reduced-motion behavior. Measure bounded allocation and playback on an actual phone before choosing the sampling/window budget. A desktop simulation does not prove phone performance.

A display-only pose buffer is a candidate design, **not an approved implementation architecture**. It avoids depending on successful ranked input replays for failure review. Its data must never be accepted as score proof. The engineering owner should evaluate buffer cost, event fidelity and integration before committing to this approach.

**Later, only after validating the first scope:** consider retained debriefs or comparison to a prior attempt. S1 documents local save/load and S2 documents historical takeover, but neither proves that Aeronaut needs those larger features. Defer them until pilots actually use a short review to identify corrections; browser storage and replay-version compatibility would need separate design.

### Boundaries with work already open

Open PRs were read on 2026-12-07 before selecting this topic:

- [#63: local landing history](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/63) retains result summaries. A future debrief should complement it; this research does not re-propose that history or treat it as merged.
- [#61: leaderboard view](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/61) and [#66: verified leaderboard service](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/66) cover rankings. Local review must remain independent of score verification and server submission.
- [#64: takeoff practice](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/64), [#65: gamepad controls](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/65), [#67: hover challenge](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/67) and [#68: outer-region airports](https://github.com/ghanshyam-lyzr/aeronaut-flight-simulator/pull/68) are separate scopes. Their open status is time-sensitive; recheck before implementation.

No product code changes are part of this research. No new implementation lane, schedule, merge or deployment is requested by this document.

### What would validate an implementation

Engineering checks should prove that success and failure can be reviewed, touchdown values match the frozen result, pause/dialog/hidden-tab time adds no samples, seeking never mutates the live attempt, and retry/aircraft-switch/disposal clear ownership without duplicate effects. Verify bounded memory, keyboard/touch operation, camera behavior and readable layout on laptop and phone. Keep ranked-v1 behavior unchanged and run its regressions if shared paths change.

Then observe pilots reviewing and retrying a fixed approach: can they locate touchdown, explain a specific correction using recorded evidence, and act on it? Record the protocol and actual observations before claiming learning or retention benefits. This review supplies no user-study results.

### Research maintenance

For later runs, rotate to another topic unless fresh replay evidence changes this recommendation. Preserve source access dates, distinguish documentation from hands-on observations, and compare against a new recorded Aeronaut commit. Correct stale findings when code or sources change; do not open a timestamp-only PR.
