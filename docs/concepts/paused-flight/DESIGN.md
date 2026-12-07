# Paused-flight context proposal

Isolated interaction proposal, not a replacement pause screen. Open `/docs/concepts/paused-flight/` through the normal Vite development server. Reviewer controls choose explicitly labelled sample snapshots; all actions affect this page only.

## Observed problem

At main `85a4ee7`, the pause overlay says “Enjoy the view.” and “Your flight is paused.” with one Resume action. The aircraft and active activity are not named in that overlay. Restart remains on the instrument strip and on R, and `src/main.js` routes it directly to a fresh free flight or a repeat of the active landing, checkpoint, crosswind or recovery attempt. It has no confirmation, including while paused. [Current pause overlay](screenshots/baseline-pause-laptop.png).

A pilot returning from an interruption has to recover context from the surrounding HUD, then infer whether Restart means a new flight or a fresh attempt. In a checkpoint run it discards current gate progress; in a landing attempt it begins the approach again. This is an inspection finding, not evidence that pilots have accidentally restarted or that confirmation improves completion rates.

## Distinct ideas considered

- **Contextual pause card with restart confirmation — prototyped.** Name the activity, aircraft, location, phase and relevant frozen clock; make Resume primary and describe the reset before confirming Restart. This addresses context recovery and the consequence together. Tradeoff: another action for intentional retries, and more pause-card content to keep accurate.
- **Confirmation only at Restart.** Keep the current pause overlay, confirm R and the reset button, and make consequence copy activity-specific. It is smaller and protects against a stray shortcut, but does not help someone returning to an interrupted attempt. Prefer this if pilot tests find the extra context redundant.
- **Undo a restart.** Retain the previous flight so a pilot can return after resetting. It would reduce pre-action friction, but requires restoring physics, activity ownership, clocks, log side effects and scoring consistently. That is a separate engineering feature with greater scope; no restoration or replay system is proposed here.

The contextual pause card is the strongest UI experiment because it presents what is paused before asking the pilot to resume or abandon it. A pilot study should compare it with confirmation alone before product integration.

## Visual derivation

1. Domain and user: a casual simulator pilot returning from a distraction should recognize the paused attempt immediately and feel unhurried.
2. Tone: quiet aviation utility; decorative celebration or a busy dashboard would compete with the decision to continue.
3. Palette: keep Alpine Flight's graphite, ivory and chartreuse; use Charcoal & Ember's restrained surface separation without its warm accent, with neutral contour lines reserved for the inert background.
4. Typography: retain DM Sans 400/500/600 for actions and context, and Barlow Condensed 500 for the frozen clock; the sports/display library pairing informs only the clock's compact numeric emphasis.
5. Layout: a 440px action card on the right of a quiet full-world stage; below 700px it becomes a single full-width card with the decorative backdrop removed, adapting asymmetric to single-column composition.
6. Details: 10px panels, 6px controls, one-pixel token borders, 44px targets and visible focus; no blur, gradient or animation. Restart uses a secondary button rather than a competing warning-color callout.
7. Name: Quiet Pause, an exploratory extension of Alpine Flight. The approved root styleguide is unchanged.

## Prototype boundary and content

The landing fixture uses a Mira T2 at Alpine Field runway 36 on final; the course fixture uses gate 3 of 6 in the Lake Azure course; free flight uses a Vela J8. Times are illustrative snapshots, not measurements, saved flight data or new activity telemetry. No clock advances. Confirmed restarts update only a local fixture to its initial progress and zero time. Resume/Pause demonstrates the UI transition only. Reviewer status outside the card makes that limitation visible.

Free-flight consequence copy follows the current `saveFlight` rule: flights shorter than 10 seconds are not recorded. This prototype itself never saves a flight. Confirmation for activity attempts describes lost attempt progress without promising a new history record. It adds no scoring, ranking, debrief, activity, gamepad or input-remapping feature.

## Interaction, accessibility and responsiveness

Resume is the primary action. Restart or R opens a native modal with activity-specific reset copy and Cancel focused by default. Escape and default Enter cancel, keep the sample paused and return focus to the invoker. Confirming restarts the sample and focuses Pause. P toggles the sample pause state outside the modal; keyboard shortcuts ignore repeats, modifiers and editable controls and never act through the modal. Opening a new confirmation clears any old result so Escape cannot accidentally repeat a prior confirmation.

Labelled native select/buttons, a semantic context list, explicit action names and a polite status region provide text and keyboard access. The native dialog scrolls within a short viewport. Explicit forward/reverse boundary wrapping keeps Tab between its two actions; Chromium checks verify both boundary and interior traversal with the document still focused. Phone layouts retain the same reading/action order without nested stage scrolling or horizontal overflow. The backdrop is inert, hidden from assistive technology and omitted on phones. No motion is needed.

A production implementation would need to move focus into the pause card on pause, restore it on resume, make background flight controls inert, clear held input and route all restart entry points through the same guard. Preserve the existing dialog/pause/terminal-attempt boundaries and confirm whether fast retries after a completed or crashed attempt should remain immediate. This proposal changes none of those live paths and makes no claim that its sample verifies them.

## Scope and overlap

Only `docs/concepts/paused-flight/` is added. It has no production imports, storage, physics, rendering, flight log or network integration. It does not alter the aircraft finder (#70) or display preview (#78). Open takeoff, hover, gamepad, airport, log/history and leaderboard PRs own their features; this concept uses only existing landing/course/free-flight examples. Graphics and handling work are separate.

## Validation

**Browser validation passed: all 39 checks.** See [current results and source hashes](validation.json) and [the repeatable helper](verify-browser.mjs). The helper waits for DOMContentLoaded, the module's first render and loaded local fonts before interacting. Screenshots were refreshed and visually reviewed at desktop, laptop and phone sizes, including the phone confirmation and its focus outline.

Keyboard coverage includes Tab and Shift+Tab at both dialog boundaries and between actions, initial Cancel focus, default Enter/Escape cancellation, focus restoration, repeated confirmations and pause/restart shortcut guards. Resume retains sample progress; confirmation resets only its page-local fixture. Narrow and short-phone checks cover overflow, reachable confirmation and minimum button/select heights. Sampled text-token contrast passes 4.5:1, reduced-motion mode remains usable, and no storage writes, simulator resources or page errors were observed.

The focus loop addresses a measured Chromium behavior: the native dialog alone let Tab from Restart and Shift+Tab from Cancel leave document focus. The [historical diagnostic and incomplete attempt](validation-attempt.json) preserve that finding and a later network-idle timeout. At the next inspection the page, module and fonts were loaded; the timeout's cause remains unproven. The helper now waits on actual rendered readiness, and the full revised interaction checks pass.

CI's tests, WebAssembly regressions and production build passed at `7d5c135`, which contains the same prototype HTML/CSS/JS as the current evidence. The local original build also passed with its existing large-chunk warning. Later edits update only the helper, documentation and evidence; final PR checks remain the merge gate. This is not a full accessibility audit or a verification of production pause/reset paths.

Screenshots: [desktop pause](screenshots/pause-desktop.png), [laptop pause](screenshots/pause-laptop.png), [phone pause](screenshots/pause-phone.png), [phone confirmation](screenshots/restart-confirmation-phone.png), [course restart](screenshots/course-restarted-phone.png). The baseline uses the real pause DOM with `renderer.render(scene,camera)` suppressed by a browser response override to avoid headless scenery stalls. Repository source is unchanged; the baseline is interface evidence only.

`verify-browser.mjs` accepts an existing Playwright Page and returns checks and measurements. Its sample transitions do not establish real flight pause/reset correctness. Physical touch, screen-reader and pilot-study results are outside this run.
