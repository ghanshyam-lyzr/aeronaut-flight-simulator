# Display layout preview proposal

Isolated interaction concept. It does not replace Settings or apply anything to a real flight. Open `/docs/concepts/display-preview/` with the normal Vite development server.

## Observed problem

At main `405edaa293f411528eb2bf39633d09b42a810c37`, Settings puts six display switches below flight, response, camera and sound controls. In a 1280 × 800 Chromium viewport the dialog is 718px high with 1389px of scroll content; the Display heading starts at viewport y=922. Each switch applies immediately behind the modal. The text describes individual panels, but the pilot cannot see the combined result without closing Settings. [Baseline after scrolling](screenshots/baseline-settings-laptop.png).

The implementation also has a hierarchy that the list only partly exposes: hiding Flight panels hides its instrument strip, hints, crosshair, map and flight-path marker even while their own preferences remain on. Warnings and active mission guidance survive. H / Show hidden panels restores the normal display flags without enabling the opt-in flight-path marker. These are existing behaviors in `src/main.js`, `src/style.css` and `src/settings.js`, not new safety guarantees introduced by this proposal.

Hypothesis: seeing the combined layout and having explicit Apply / Discard / Undo actions could make decluttering more predictable. No pilot study or improvement in task time has been measured.

## Distinct ideas considered

- **Preview before Apply — prototyped.** Pair the visibility choices with a schematic, retain the current applied layout until confirmation, then offer one-step Undo. This directly exposes the hierarchy without another settings category. Cost: a wider surface and an extra action, plus a schematic that must stay aligned with the real responsive HUD.
- **Named layout presets.** Offer Explore, Navigate and Minimal as starting points. Faster for repeat use, but the names imply preferred ways to fly and need evidence for the right combinations. It also adds preset/custom synchronization state. Defer until pilots demonstrate repeated combinations.
- **Contextual panel visibility menu.** Put Hide beside each panel and keep Show hidden panels visible. Direct and compact, but hidden elements lose their own entry point and a new pilot cannot compare the whole deck at once. It complements recovery rather than solving preview.

Preview before Apply is the smallest experiment that addresses the observed hidden result and parent/child dependency. It adds no custom layouts, movable panels, remapping, recommendations or rendering work.

## Visual derivation

1. Domain and user: curious simulator pilots want to reclaim scenery space while understanding which flight information remains available.
2. Tone: precise aviation workbench; a playful or decorative settings page would distract from the visibility decision.
3. Palette: keep Alpine Flight's custom graphite, ivory and chartreuse. Charcoal & Ember informs restrained surface separation, with its warm accent replaced by the project's signal and neutral ridge shapes rather than a new scenery palette.
4. Typography: retain installed DM Sans 400/500/600 for decisions and Barlow Condensed 500 for the instrument diagram; the condensed display/body distinction in the sports preset is scaled down to telemetry, without headline shouting.
5. Layout: adapt sidebar plus asymmetric workspace into a 370px choices column and a flexible schematic; below 800px, choices precede the preview in one normal document flow.
6. Details: one-pixel borders, 10px surface corners, 6px buttons, native checkboxes with generous labelled targets and visible focus; no ornamental shadows, gradients or animated scenery. Motion is unnecessary for this task.
7. Name: Clear Deck, an exploratory extension of Alpine Flight. The approved root styleguide is unchanged.

## Interaction and accessibility

Native checkboxes expose saved preference through checked state; adjacent text explains effective visibility when the Flight panels parent is off. Choices remain editable while hidden by that parent. The schematic has a generated text alternative listing visible optional groups. A Free flight / Active mission radio choice demonstrates retained guidance without starting an activity. Its sample warning is explicitly labelled as a visibility demonstration, not a live alert.

Apply changes page-local applied state and keeps one previous snapshot. Discard returns the draft to the applied state. Undo restores that snapshot and discards any newer draft; its status says so. Applying focuses Undo because Apply becomes disabled, while Discard, Undo and recovery return focus to the first choice. Polite status regions announce draft and applied changes. Show hidden panels affects the draft, restores only DISPLAY flags and preserves the opt-in marker choice; it still needs Apply when it differs from the applied layout.

Laptop keeps choices and preview adjacent. Phone stacks them with a full-height schematic and normal scrolling, so no narrow modal or nested scrolling is required. Apply and Undo may require vertical scrolling, and remain reachable by keyboard even in a short phone viewport. This is a schematic of visibility relationships, not a pixel-accurate replica of each responsive HUD arrangement. Phone mission mode in the live app also suppresses some secondary panels; integration must preserve those existing rules.

## Boundaries and review decision

Only standalone concept assets are added. The concept imports the settings module's pure defaults and display helpers; it never calls loadSettings/saveSettings, reads saved settings, accesses the live runtime, writes storage, runs physics or requests the flight engine. Applied state resets on reload. The landscape and labels are code-native schematic marks, not a new terrain/rendering direction.

Review the preview/apply workflow before integrating it into the live modal and its existing pause/focus boundary. If approved, isolate the display draft from unrelated settings, apply through current display handlers, preserve active mission and warning behavior, and validate the real HUD at each breakpoint. The prototype is not proof of those integration behaviors.

Overlap review: the earlier aircraft finder (#70) covers fleet discovery; this concerns display visibility. Open takeoff/hover, gamepad, log/history, airport, leaderboard, graphics and startup PRs cover different areas. Control remapping research (#73) is not re-proposed here.

## Validation

The production build passed, including the checked-in WASM checksum check; Vite retained its existing large-bundle advisory. The separate concept HTML is development-only and is not linked or bundled into the production entry. JavaScript syntax and whitespace checks passed. No flight unit suite was rerun locally because the change adds only standalone concept files; the PR CI remains responsible for its normal tests and build.

The browser helper passed all 39 checks; [raw results](validation.json) include layout and sampled contrast measurements. No page errors occurred, storage stayed unchanged and the page requested no live runtime or flight engine. The four sampled text token pairs exceed 4.5:1; this is not a full accessibility audit. No physical touch device or screen reader was tested.

Screenshots were visually reviewed at [1600 × 900](screenshots/layout-desktop.png), [1280 × 800](screenshots/layout-laptop.png) and [390 × 844](screenshots/layout-phone.png), including [active guidance with panels hidden](screenshots/mission-panels-hidden-phone.png). None has horizontal page overflow. The short-phone check also reached Apply and Undo at 390 × 500. Full-page captures include vertical scrolling, not a claim that every control fits one screen.

The baseline uses the real Settings DOM. Its reused browser context carried a draw-suppression route from prior headless scenery troubleshooting, so treat it strictly as interface layout evidence, not renderer validation; no repository renderer source changed. The standalone concept needs no WebGL.

The helper `verify-browser.mjs` accepts an existing Playwright Page and returns checks and measurements. A caller may persist its result to `validation.json`. It captures the concept at desktop, laptop and phone sizes and exercises keyboard toggles, draft/apply isolation, discard/undo, parent dependencies, mission guidance, recovery, storage isolation and a short phone viewport. It does not claim physical touch, screen-reader or live-flight integration coverage.
