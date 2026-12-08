# Mouse position response proposal

## Direction before implementation

1. Aeronaut pilots considering mouse steering need to understand how travel changes a stick target separately from how quickly controls move toward it.
2. Use precise aviation as the tone: a bounded, labelled response preview makes the choice concrete without a simulated cockpit or ornamental dashboard.
3. Tune Charcoal & Ember's quiet surface hierarchy into Alpine Flight's existing graphite, ivory and lime; use ivory outlines for mouse position and lime fill for the resulting target, with shapes and words as additional cues.
4. Retain DM Sans 400/500 for descriptions and Barlow Condensed 400 for signed percentages, preserving the established technical contrast rather than adding a font family.
5. Adapt the asymmetric layout archetype into a 320px settings column and a flexible preview column, stacking them in reading order on narrow screens.
6. Use 10px panels, 6px controls, one-pixel boundaries, 44px targets and static updates; reserve empty space around the pointer rail and use no motion to suggest input timing.
7. Name the direction **Alpine Response**.

## Problem and alternatives

The current Settings UI exposes Mouse steering and Control response. The latter changes input travel time after keyboard/mouse/touch merging, not the mouse-position mapping. The actual settings were inspected on the recorded base; [mouse-response research](../../research/competitors.md#2026-12-08--mouse-position-response-versus-input-timing) explains this distinction. No user demand, precision improvement or latency problem has been established.

- **Rename the existing timing sliders:** could clarify their meaning but would not offer a different mouse-position mapping. Keep this as a separate copy study.
- **A curve editor with sensitivity/dead-zone sliders:** flexible, but introduces more parameters and recovery states, and crosses the open gamepad work. Defer.
- **Default / Fine centre with a concrete preview (selected):** a bounded choice shows the same position producing a smaller target near centre while retaining full target at the limits. It requires more travel for intermediate targets and might feel less direct.

## Chosen experiment and boundary

Open `/docs/concepts/mouse-response/` on the Vite development server. This is a one-axis **roll example**, not a flight-control implementation. The native position slider gives keyboard and touch users the same normalized comparison as dragging the labelled sample rail. A diamond denotes mouse position and a filled circle denotes the resulting target; the two signed outputs provide text equivalents. The small graph compares both mappings, not input timing. Default is initially selected, and Reset comparison returns Default and centre without writing settings.

For this experiment only, Fine centre uses the sign-preserving quadratic $f(x)=x|x|$ on normalized displacement $x$ in $[-1,1]$. Default uses $f(x)=x$. Both preserve centre and full-deflection endpoints; at half travel, the targets are 50% and 25%. The exponent is a transparent trial choice, not a recommendation inherited from research or a measured best fit. Pointer normalization retains the current application's centre origin and full target at 30% of the preview width on either side. The preview surface is smaller than the world viewport, so physical travel is not comparable.

The rail is a temporary drag: release, cancellation, lost capture, blur, hidden document, resize and a mode change clear it to centre. Native slider values remain available for deliberate comparison until cleared. Changing modes also centres that slider, with an announcement. Only mouse/pen primary-button drags use the rail; touch scrolling is retained and touch users can use the native slider. The existing Control response setting is described separately and is not changed or simulated. No timed animation, aircraft, simulator, audio or persistence is loaded.

This sample does not validate real pitch inversion, rotorcraft direction, camera orbit, input merging, assistance takeover or the actual simulator's lifecycle. Adoption would require tests of those integrations, safe saved-value fallback and Restore defaults, alongside pilot tasks comparing small and full-travel commands. Open gamepad PR #65 shares `main.js`, settings and control-merging integration, so recheck it before product work. No product change is implied by merging this proposal.

## Evidence

The [baseline record](baseline.json) and [actual Settings screenshot](screenshots/settings-baseline.png) were captured from main at `0653a8b19f4cb7fc6bfad9af9ded13f8a966f150`. This is actual paused Settings DOM with world drawing suppressed in the browser response; it proves interface text and layout, not flight behavior or performance. The current control path was read in `src/main.js`, `src/controls.js` and `src/settings.js`; the isolated model imports none of them.

`node --test tests/mouse-response-concept.test.js` passes the proposal mapping checks: centre-origin normalization, clamping, invalid/non-finite fallbacks, endpoints, odd symmetry, order, sign, representative trial values and neutral-zero display. The test is included in the repository's existing test glob.

[Browser evidence](validation.json) records all 66 checks passing across Default/Fine centre at desktop 1600×900, laptop 1280×800, phone 390×844, small phone 320×568, landscape 844×390 and a 640×400 CSS-space zoom proxy. Native keyboard controls, focus order, reset and reload defaults passed. Real Chromium mouse tests cover capture, drag outside, release, capture loss, viewport resize and changing mode during a drag. Cancellation, blur, hidden-page and touch-type guards were exercised with injected events; these do not prove device or operating-system behavior. Source review found no capture retained after clearing.

No horizontal overflow or panel text clipping was measured. Radio labels, range, reset and links have at least 44px targets. Text and essential control-boundary samples meet their recorded contrast minimums. Shape, text and signed values supplement colour; the graph is decorative in the accessibility tree. The labelled native slider provides a keyboard/touch alternative to the drag surface, while pointer updates explicitly disable live announcements and mode/reset/drag-end status uses a polite region. No screen-reader session or comprehensive accessibility conformance audit was performed.

The proposal loads no simulator/controls/settings modules, WebAssembly or audio contexts and makes no storage writes. Its visibility handler uses the document state, but the browser check injects that state; actual background-tab behavior remains unverified. Pen hardware, real touch scrolling/slider manipulation, browser zoom and device scaling remain untested. The CSS-space proxy only checks reflow. Reading benefit and control precision need pilot tasks; this experiment cannot establish either.

To repeat browser evidence, call the exported `verify(page, base, screenshotDirectory)` from [verify-browser.mjs](verify-browser.mjs) with a Playwright Page against the existing Vite development server, and save its returned JSON. The helper supplies matched 50% input samples. All seven screenshots below were opened and visually inspected. Short screens scroll as a review page; this is not a proposed in-flight panel footprint.

## Matched screenshots

At the same +50% position, Default yields +50% target and Fine centre yields +25%. These are scripted comparison values, not measured aircraft responses.

- Desktop: [Default](screenshots/desktop-default.png), [Fine centre](screenshots/desktop-fine.png).
- Laptop: [Default](screenshots/laptop-default.png), [Fine centre](screenshots/laptop-fine.png).
- Phone: [Default](screenshots/phone-default.png), [Fine centre](screenshots/phone-fine.png).
- Existing interface: [Settings](screenshots/settings-baseline.png).

## Decision and next proof

Keep this as an isolated proposal. Before product adoption, compare repeatable small-target and full-travel tasks with pilots using Default and Fine centre, recording errors, travel, preference and recovery. Test keyboard, mouse, touch, pitch inversion, rotorcraft, camera and assist interactions in the actual merged-input path; decide whether the preference is mouse-only, then test unknown saved values and Restore defaults. Recheck gamepad PR #65 before touching shared integration files. No measured result currently justifies a default change.
