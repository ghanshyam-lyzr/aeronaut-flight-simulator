# Bounded map area proposal

## Direction before implementation

1. Aeronaut explorers need more map area without losing their instruments or mistaking a size action for the chart that pauses flight.
2. The tone is precise aviation: restrained controls keep the geographic view dominant rather than adding decorative dashboard furniture.
3. Retain Alpine Flight's custom graphite, ivory and lime tokens; the charcoal presets inform quiet boundaries, while the existing lime remains reserved for focus and active choices.
4. Keep DM Sans 400/500 for labels and Barlow Condensed 500 for readings, adapting the technical font pairs to the established flight deck instead of introducing new type.
5. Adapt the dashboard archetype into a bounded flight-deck sample, with a map anchored above a persistent instrument strip and a deliberately limited enlarged width of 420px.
6. Use one-pixel rules, 10px panels, 6px controls, 44px action targets and static size changes, with no ornamental shadows or animation.
7. Name the synthesized direction **Alpine Area**.

## Problem and alternatives

The actual compact map offers framing and zoom, but its expand icon opens the paused navigation chart. Existing [live-map research](../../research/competitors.md#2026-12-07--more-map-area-during-live-exploration) identifies a distinct opportunity: a larger map area during exploration. More area does not make map text larger, and demand or navigation benefit has not been established.

- **Two bounded sizes (selected):** a labelled Enlarge map / Compact map action is reversible and constrains occlusion and recovery work. It still covers more of the outside view.
- **Drag a corner:** flexible but requires a resize affordance, minimum/maximum sizes, touch behavior and more recovery cases. Defer until bounded sizes prove useful.
- **Use only the paused chart:** preserves the current interface and avoids a larger live canvas, but interrupts flight for a larger view. Keep this as a separate planning action in the proposal.

## Prototype boundary

This is an isolated frozen-flight layout sample, not a functioning flight deck. The map uses the existing NavigationMap renderer, actual terrain height function, Alpine Field registry entry and navigation math. Its aircraft position, trail, instrument readings and warning are explicit review fixtures. There is no world renderer, flight simulation, audio, settings persistence or aircraft control. The reviewer can show a sample terrain warning, adjust framing/zoom, enlarge/compact the map and open a sample chart dialog.

The sample chart exercises the distinction between a size action and a paused dialog; it has no airport selection, departures or mission actions. The sample status says Paused only while that dialog is open. This does not prove the real application's pause lifecycle. Returning from the chart restores focus to its opener and preserves the prior map size.

## Size and framing contract

Compact is the initial and fallback state. Enlargement is offered at viewport widths of at least 1200px and heights of at least 768px. The panel stays anchored 120px above the stage bottom, leaving 16px before the 88px instrument strip. The enlarged canvas is 224px tall inside a 420px-wide panel; a first 240px trial left only 2px before the sample weather panel at the minimum viewport, so it was reduced. These are prototype candidates, not adopted product dimensions.

Shrinking below the boundary returns to compact immediately, announces the reason and keeps the size action focusable with `aria-disabled`, so a focused control does not disappear. Growing the viewport again does not reopen the larger map automatically. No preference is saved. Phone layouts show only the compact comparison shell with vertical document scrolling; they do not propose replacing the current 142px phone map or changing landing-mode visibility.

Size changes do not replace the framing object or alter aircraft, destination, trail, selected framing or requested zoom. The existing renderer recomputes the view from its CSS dimensions and adjusts route zoom automatically to keep the route in view. Follow/world modes retain their existing map semantics. Therefore this proposal does not promise constant metres per pixel when resizing; it preserves the current framing contract. Free pan is excluded from this experiment rather than claiming untested centre preservation.

The renderer fits the backing canvas to its actual CSS size at its existing quality-dependent pixel ratio; no bitmap is stretched. The frozen sample redraws on control/layout changes and permits a finite sequence of up to 48 refinement draws for pending tiles, keeping the existing per-draw sampling budget. It has no simulation timer. This cache warm-up is sample behavior, not a proposed change to live cadence. An adopted live version must retain the current bounded tile sampling, quality caps and HUD update cadence, then measure draw cost, pending tiles and memory under matched flights. No hardware frame budget is claimed by this concept.

## Accessibility and proof needed

Native buttons and select provide keyboard operation. The size action exposes its pressed/disabled state and a text label; the chart action names its pause effect. A polite announcement describes size changes and viewport fallback. Map destination, bearing, distance, track and groundspeed also appear as text. Focus uses the existing lime outline, warnings include words, and reduced-motion behavior is static.

Validate desktop/laptop/phone and short-height fallback, native keyboard operation, chart Escape/focus return, no horizontal overflow, control target size, warning/instrument occlusion, backing dimensions and repeated size/framing changes. The warning fixture checks one bounded banner only; it does not cover every real warning, mission card, cockpit or touch-control arrangement. Pilot comprehension, physical touch, screen-reader sessions and actual live-flight rendering measurements remain prerequisites for adoption.

## Reviewing

Open `/docs/concepts/bounded-live-map/` on the existing Vite development server. At a laptop size, compare the two map areas and return to compact. Show the warning fixture, shrink the viewport and compare the separately labelled chart action. All visible flight values are frozen samples, not current flight telemetry.

### Evidence and limits

- [Actual compact map](screenshots/baseline-laptop.png): cropped from the current application at 1280×800, paused, after the loading overlay was removed. World rendering was suppressed in the browser response to bound software-rendering cost. This proves the controls and DOM layout only.
- [Compact laptop](screenshots/compact-laptop.png) and [enlarged laptop](screenshots/enlarged-laptop.png): the proposed sample's two areas. Instrument and warning fixtures stay clear; the scenery is intentionally omitted.
- [Enlarged desktop](screenshots/enlarged-desktop.png), [compact phone comparison](screenshots/compact-phone.png) and [sample paused chart](screenshots/chart-laptop.png).
- [Model evidence](model-validation.json): `node docs/concepts/bounded-live-map/verify-model.mjs` checks the viewport boundary, reversibility, no automatic reopening, and independent chart/size state.
- [Browser evidence](validation.json): invoke `verify(page)` from [the Playwright helper](verify-browser.mjs). It records keyboard/focus behavior, framing retention, chart Escape, viewport recovery, overflow, action target heights, sampled contrast, canvas backing dimensions and isolation from storage, audio and simulator resources.

All listed screenshots were visually inspected. Model and browser checks passed; `npm run build` passed with the existing large-chunk warning and WebAssembly checksum guard. Vite still builds the application entry only; the concept is reviewed through the development server and is not a new production route.

The recorded low-quality 2D canvas samples use pixel ratio 1 and finish their pending terrain tiles within the finite refinement sequence. This is layout/backing-store evidence, not a matched cold-cache benchmark, a hardware timing result or proof of acceptable live-map cost. Only one sample flight position and one warning banner were checked. Actual live flight, all activities/cockpits/warnings, persisted settings, free-pan behavior, screen-reader sessions and pilot comprehension remain unvalidated. No product adoption is implied by merging this isolated concept.

![Enlarged map on laptop](screenshots/enlarged-laptop.png)

![Compact comparison shell on phone](screenshots/compact-phone.png)
