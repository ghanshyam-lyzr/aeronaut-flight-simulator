# Sound balance proposal

## Direction before implementation

1. Aeronaut pilots who want quieter sustained sound need a way to reduce engines and wind without changing warning or touchdown feedback.
2. The tone is calm and precise, with explicit scope labels for each control and no claims about acoustic loudness.
3. The proposal keeps Alpine Flight's charcoal surfaces, ivory text and lime accent, using lime only for enabled controls and focus.
4. DM Sans carries labels and explanations, while Barlow Condensed carries setting values with tabular numerals.
5. A compact settings panel and narrower sound-scope rail share a desktop grid, then stack into one column on phones.
6. Hairline borders, small corner radii, native inputs and generous touch targets support the existing interface without animation or decorative graphics.
7. The direction is named **Alpine Balance**.

## Problem and hypothesis

The current Sound section offers Flight sound and Master volume. Its description groups engines, wind and warning horns together, so reducing sustained sound also reduces warning and contact cues. A single subordinate Engine and wind control could make a quieter mix easier to understand while preserving existing relative warning levels. This is a usability hypothesis, not evidence of user demand or a listening result.

The proposal develops the first experiment recommended in [the existing sound research](../../research/competitors.md#2026-12-07--quiet-engines-while-retaining-warning-cues). The prototype is silent and local to this page. It does not change the simulator, persist preferences, start an audio context, or demonstrate an implemented mix.

## Alternatives

- **One Engine and wind control (selected):** one additional decision and a visible boundary between sustained sound and other cues. It cannot quiet wind independently of the engine.
- **Separate Engine and Wind controls:** more precise but adds another setting and requires balancing multiple engine families. Defer until the combined control is evaluated.
- **Quiet-flight preset:** a quick action but hides its levels and creates ambiguity about warning volume. Defer presets until the underlying controls are understood.

## Behavior and scope

Flight sound is the existing master mute, and Master volume still affects everything. Engine and wind affects sustained sound only. Warning horns and touchdown keep their existing relative levels and follow master volume and mute; they are not fixed-loudness or guaranteed-audible cues. The scope rail describes these routes in text, without simulated meters, decibels or invented effective-volume percentages.

Defaults come from the real settings module: master 100%, Flight sound off. The proposed sustained-sound setting starts at 100% to preserve the existing mix. Muting retains both settings, and sliders remain available to prepare a mix while muted. Master at 0% silences all sound, whereas Engine and wind at 0% leaves warning and touchdown cues following master. Visual warnings remain available when sound is off. Restore sound defaults affects this sample only.

An actual implementation would add gain only to engine and wind routes while preserving the shared master, warning paths, touchdown routing and existing aircraft-specific dynamics. It must not implement this by lowering the shared master. Audio work, listening checks across aircraft/afterburner/rotorcraft, interaction testing with pilots and persistence design are separate prerequisites before adoption.

## Accessibility and responsive behavior

Native labelled checkbox and range controls provide keyboard operation. Each slider exposes its value and scope to assistive technology; mute and zero states are conveyed in text, not color alone. A polite status updates on committed changes, while visible values update continuously. Focus indicators and at least 44px control targets support keyboard and touch use. The phone layout keeps master controls before the subordinate setting and places the same scope explanation immediately after the controls. Reduced-motion users receive the same static interface.

## Review

Open `/docs/concepts/sound-balance/` with the existing Vite server. Compare Flight sound off, master at zero, and Engine and wind at zero. The latter should retain the warning scope while the first two should clearly say all sound is silent. Restore defaults should return to the real muted default without affecting the simulator.

Validation and rendered screenshots are recorded beside this file after implementation. Baseline settings evidence uses the actual settings dialog with world rendering suppressed in the browser response to bound software-rendering cost; it proves DOM wording and controls only, not runtime graphics or audio behavior.

### Evidence

- [Current settings dialog](screenshots/baseline-settings.png): Flight sound and Master volume, with the real muted default.
- [Desktop balance](screenshots/balance-desktop.png), [laptop balance](screenshots/balance-laptop.png) and [phone balance](screenshots/balance-phone.png): master at 75%, sustained sound at 30%; these are control settings, not acoustic measurements.
- [Master at zero](screenshots/master-zero-laptop.png), [background off](screenshots/background-off-laptop.png) and [muted phone](screenshots/muted-phone.png): distinct scope states.
- [Model evidence](model-validation.json): run `node docs/concepts/sound-balance/verify-model.mjs` from the repository root. Checks defaults, independent state, finite bounds, mute retention, zero semantics and restoration.
- [Browser evidence](validation.json): invoke `verify(page)` from [the Playwright helper](verify-browser.mjs) against the existing Vite server. Covers native keyboard operation, accessible names/values, mute/zero/restore behavior, phone/laptop/desktop overflow and hit targets, reduced motion, sampled token contrast and isolation from storage/audio/simulator resources.

The browser screenshots were visually inspected. `npm run build` also passed, including the checked-in WebAssembly checksum guard; Vite reported its existing large-chunk warning. The production build still contains only the application entry, while this isolated proposal is available through the development server. The build does not prove that a production route for this concept exists.

No listening test, screen-reader session, real audio routing, user study or flight-performance measurement was performed. Automated accessibility checks are limited to the recorded keyboard, accessibility-tree, target-size and contrast observations.

![Sound balance on desktop](screenshots/balance-desktop.png)

![Sound balance on phone](screenshots/balance-phone.png)
