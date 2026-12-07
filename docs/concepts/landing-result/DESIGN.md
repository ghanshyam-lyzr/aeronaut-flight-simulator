# Landing result: readings in context

An isolated proposal at `/docs/concepts/landing-result/`. It does not replace the live result, start/retry a flight, retain a history, replay an approach or change mission rules.

## Observed opportunity

At main `5515946`, `updateLandingUI` shows the recorded outcome/reason plus touchdown sink, alignment, speed and centreline offset. The reason `Unsafe touchdown speed or sink rate` covers two conditions; the result does not put either measurement beside its limit. The brief contains requirements, so someone interpreting a result has to recall those values. This is an inspection finding, not evidence that pilots are confused or that the proposal improves learning.

The [rendered baseline](screenshots/baseline-laptop.png) uses the real result formatter with an injected Mira T2 hard-touchdown snapshot and suppressed scenery rendering in a browser response override. This shows the current DOM/layout, not a flown attempt. Repository source is unchanged by the override.

## Alternatives and choice

- **Outcome plus requirement comparisons — prototyped.** Keep the recorded reason and phase, then place each reading beside its requirement and a text comparison. This explains a frozen snapshot without retaining a replay. Tradeoff: more result content, rounded-value edge cases, and a need to preserve the distinction between a comparison and the controller's final outcome.
- **A single next-attempt hint.** Add one short sentence under the existing reason. It is compact, but hides the evidence and risks presenting an inferred cause or generic coaching as something measured. It could complement the table after user testing.
- **Review the approach.** A scrubber could explain events before touchdown, as proposed in the existing competitor research. It needs new samples, timing/ownership and playback validation. Defer that separate feature; final readings cannot reconstruct the approach.

The strongest small experiment is the comparison view. Ask pilots to identify which displayed requirement was outside its limit and distinguish a valid touchdown snapshot from a completed rollout. No pilot study has been run.

## Visual derivation

1. Domain/user: a casual simulator pilot finishing an attempt should understand the result without reopening the brief.
2. Tone: precise aviation review; reject celebration and a dense analytics dashboard because the immediate task is interpreting one attempt.
3. Palette: retain Alpine Flight's graphite/ivory/chartreuse, borrowing only Charcoal & Ember's restrained surface separation. Chartreuse marks the primary action and phase; comparison states use words and outlines, with no new success/failure palette.
4. Type: retain DM Sans 400/500/600 for labels and explanation, Barlow Condensed 500 for readings. The compact display emphasis of the Barlow library pairing is restricted to numbers.
5. Layout: asymmetric review sheet with a 220px phase/action rail and flexible evidence column, capped at 1080px; below 760px the rail becomes a compact horizontal phase list, content stacks and actions follow the evidence. The DOM keeps disclosure before actions at every width.
6. Details: 10px outer panel, 6px controls, one-pixel rules, 44px buttons/select/summary, visible focus, no animation or gradient; desktop whitespace separates the outcome from the evidence rather than adding metric cards.
7. Name: Clear Result. This is a concept; the approved root styleguide stays unchanged.

## Rules and content boundary

Fixtures are explicitly labelled samples: a hard touchdown, a rollout failure, no touchdown, a completed landing and a sink exactly at its limit. They use Mira T2 / Alpine Field only. `samples.js` reads the current pure `landingProfile`, `TOUCHDOWN_ATTITUDE`, aircraft type and field definitions for its four comparisons. It never constructs or updates the live simulator.

Sink and speed must be strictly below their profile limits. Alignment and centreline offset allow equality. Offset uses the runway's half-width minus the existing 3m margin. Values are rounded for display; comparisons use their unrounded values, and the UI explains that a rounded value can look equal to a strict limit. Missing readings stay unrecorded rather than becoming zero. The narrow-width table retains labels, units, requirements and comparison words.

These four readings are a subset of the mission requirements, not a score or a new verdict. Position/zone, gear, stall state, bank/pitch, flaps and controlled rollout also matter. An expandable explanation names those boundaries. The recorded result/reason always wins; a rollout failure remains failed when every displayed touchdown value is within its limit. No approach trajectory or causal diagnosis is inferred from final measurements.

Reviewer actions only announce which sample action was selected. They do not simulate a successful retry or exit. Integration would consume the frozen terminal result and its field/profile, preserve the retry/exit ownership in `main.js`, and expose only data actually recorded. No new telemetry, flight history, ranking, storage or server is proposed.

## Accessibility, responsiveness and overlap

Use one heading, a native captioned table with row/column headers, a labelled scenario select, ordered non-interactive phase text, native details/summary, text comparison states and a polite reviewer status. No meaning depends on color. Keyboard users can change samples, open the requirements disclosure and activate actions without shortcuts intercepting their keys. Phone retains one reading order and scrolls the document rather than a nested panel.

This extends the result interpretation, not the aircraft finder (#70), display preview (#78) or pause/restart confirmation (#82). Open local landing-history #63 owns retention and the leaderboard PRs own ranking. Existing competitor debrief research motivates a larger future investigation but supplies no implemented replay here.

## Validation

All 8 [fixture checks](fixture-validation.json) pass, including agreement with the actual `LandingMission` controller for each sample and strict/inclusive/missing-reading boundaries. Run `node docs/concepts/landing-result/verify-fixtures.mjs` from the repository root.

All 38 [browser checks](validation.json) pass: caption/row/column semantics, keyboard selection/disclosure/actions, preserved recorded outcomes, missing readings, exact-limit rounding, 44px targets, desktop/laptop viewport fit, phone scrolling/overflow, reduced motion, sampled text contrast and absence of live-runtime/storage effects. The results include Chromium's accessibility tree and tested source hashes. Run `verify-browser.mjs` with a Playwright Page. These checks do not establish screen-reader usability.

The production build and WASM checksum check pass, retaining the existing large-chunk warning. The isolated page is served by Vite during review; the production application's entry point does not import it. Visual review covered the [baseline](screenshots/baseline-laptop.png), [desktop](screenshots/result-desktop.png), [laptop](screenshots/result-laptop.png), [phone first screen](screenshots/result-phone.png), [requirements disclosure](screenshots/requirements-phone.png), [rollout failure](screenshots/rollout-phone.png) and [no touchdown](screenshots/no-touchdown-phone.png). Phone actions follow the evidence through document scrolling; the result and actions fit one default viewport on both tested laptop widths.

Physical touch, screen-reader use and pilot testing remain outside this run. This is a simplified arcade interface, not real flight training or real aircraft limits. No flight trajectory, trained behavior or performance benefit was measured.
