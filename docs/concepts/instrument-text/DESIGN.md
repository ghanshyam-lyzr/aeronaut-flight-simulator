# Instrument supporting text proposal

## Direction before implementation

1. Aeronaut pilots who want more prominent units and labels need an explicit comparison that preserves the flight deck's numeric hierarchy; demand and reading benefit remain unmeasured.
2. Use precise aviation as the tone, keeping the experiment subordinate to the instruments rather than adding decorative interface furniture.
3. Adapt Charcoal & Ember's quiet dark boundaries into the existing Alpine Flight graphite, ivory and lime semantic tokens; retain lime for selection and focus instead of introducing an ember accent.
4. Retain DM Sans 400/500 for supporting text and Barlow Condensed 400 for readings, borrowing the technical contrast of the font library without replacing the established pair.
5. Adapt the dashboard archetype into a single frozen flight-deck sample with an intrinsic-height instrument grid and a separate compact review toolbar.
6. Use one-pixel rules, 10px panels, 6px controls, 44px action targets and static text changes; allow labels and units to wrap before reducing type or hiding values.
7. Name this direction **Alpine Readout**.

## Problem, alternatives and chosen experiment

The current supporting text is 11px in the inspected laptop and phone DOM, and Display offers visibility rather than independent text size. This is not evidence of an accessibility failure. The [instrument-text research](../../research/competitors.md#2026-12-07--instrument-text-independent-of-panel-visibility) motivates comparing these approaches:

- **Whole-interface/browser zoom:** remains a useful existing option and scales more than supporting text. It changes the effective layout viewport and needs full-application testing; this experiment does not replace it.
- **Scale every instrument element:** makes values and targets larger too, but expands the strip more and changes the reading hierarchy. Defer until there is evidence this broader scope is wanted.
- **Default / Larger supporting text (selected):** compare 11px and 14px labels, units, ancillary readings and target-button text. Keep numeric sizes unchanged, permit wrapping and give the strip intrinsic height. It covers more scenery and may require moving adjacent controls.

## Prototype boundary and interaction

Open `/docs/concepts/instrument-text/` through the Vite development server. This is an isolated frozen layout, with no simulator, scenery, audio, storage or real flight controls. Native radio buttons choose text size. A review-only selector switches between jet, helicopter and long-value fixtures; these are not selectable aircraft in the live app. Default is the initial and reload state. Changing size retains the fixture and page-local sample targets.

The heading and altitude buttons open native sample dialogs. Entering a bounded value changes only the sample button's target; Escape cancels and focus returns to the opener. There is no heading hold or armed altitude reminder. The power range and pause button change only their labelled sample state. None of these prove the real application's flight-state preservation or selector integration.

Phone layouts retain the current five-reading-plus-pause arrangement and omit the desktop power cell. The touch-area silhouettes deliberately have no controls: they reserve sample space to expose layout collisions without pretending to fly an aircraft. The strip grows upward, keeping a 16px gap to that area. Short screens scroll the document to reach the entire layout. This is a tradeoff, not a proposal to scroll the live flight viewport.

“Default” describes the supporting-text size, not a pixel-identical copy of today's strip. The sample's full-size target buttons, additional support lines and intrinsic height make even Default taller than the current strip. It omits the artificial horizon, gear/flap/trim controls and actual reminder behavior. The matched prototype pairs isolate the size choice within this new layout, not the cost of a drop-in CSS change.

The warning and mission are fixed fixtures. No cockpit artwork, map text, activity flow, hidden-panel recovery, saved preference or Restore defaults behavior is changed. Before product adoption, validate those integrations, actual browser zoom and flight preservation, pilot reading tasks, screen readers and physical touch.

## Validation and evidence

Evidence is added after inspecting the rendered prototype. A half-size CSS viewport is explicitly a **200% browser-zoom layout proxy** for available layout space, not an actual browser zoom action, device-pixel scaling or a physical-size measurement. It can expose responsive layout problems but cannot establish browser-specific zoom behavior.

- [Current laptop strip](screenshots/baseline-laptop.png), [current phone strip](screenshots/baseline-phone.png) and [baseline measurements](baseline.json) come from the actual paused simulator DOM with world drawing suppressed in the browser response. The [640×400 proxy capture](screenshots/baseline-zoom-proxy.png) includes existing paused/mission overlays; it does not establish a zoom or text-legibility defect.
- Compare matched jet fixtures: [Default laptop](screenshots/default-jet-laptop.png) / [Larger laptop](screenshots/larger-jet-laptop.png) and [Default phone](screenshots/default-jet-phone.png) / [Larger phone](screenshots/larger-jet-phone.png). Readings, targets, power, warning and viewport match within each pair.
- Larger long-value fixtures: [desktop](screenshots/larger-desktop.png), [laptop](screenshots/larger-laptop.png), [phone](screenshots/larger-phone.png) and [reduced CSS viewport](screenshots/larger-zoom-layout-proxy.png). [Small-phone target dialog](screenshots/target-small-phone.png) shows the keyboard-focused sample input.
- [Browser evidence](validation.json), produced by [verify(page)](verify-browser.mjs), records text containment, target bounds, warning/mission/touch clearance, numeric-size retention, native keyboard controls, input bounds/cancel/focus return, reload, reduced motion, sampled contrast and storage/audio/simulator isolation. All recorded checks passed and screenshots were visually inspected.

At 1280×800, the matched jet strip grows from about 160px to 169px; at 390×844, from 271px to 295px. The current application baselines were 106px and 176px respectively. At 320px wide, Larger with long readings needs about 379px for the strip alone. These measurements argue against adopting a multiplier on the current fixed-height layout. They do not establish a better reading outcome or an acceptable scenery cost.

Actual browser zoom/device scaling, all aircraft/activities/cockpits, live touch controls, hidden-panel recovery, real flight-state retention, persistence, physical touch and reading studies remain unvalidated. Native dialogs and token contrast checks are not an accessibility-conformance claim. This proposal is reviewed on the development-server path; Vite's application build does not add the concept as a production route.

![Larger supporting text on the laptop jet fixture](screenshots/larger-jet-laptop.png)

![Larger supporting text on the phone jet fixture](screenshots/larger-jet-phone.png)
