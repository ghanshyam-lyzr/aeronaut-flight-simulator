# Scenic destination: preview, then navigate

An isolated page at `/docs/concepts/scenic-destination/`. The production chart and flight remain unchanged.

## Problem and observed baseline

At main `ccf86ed09bf28297beee5717f2224c025c04e54e`, the rendered chart offers five airfield destinations and no selectable scenic places. Landmarks already exist in `src/regions.js`; `navigationDestination` only resolves a mission or selected airfield. The [baseline chart](screenshots/baseline-chart.png) is the actual chart DOM and navigation canvas, with the world renderer suppressed in a browser response override to isolate the interface. No tracked application code was modified. The captured flight had unavailable motion, so its time estimate is unavailable; this is not a flown route comparison.

Airport selection already **does not move the flight**: its change handler saves selection and updates UI. This proposal preserves that contract and separates the scenic navigation choice from the departure field. It does not fix a claimed teleport bug. Existing [scenic navigation research](../../research/competitors.md#2026-12-07--navigating-to-scenic-landmarks) proposes this opportunity; no pilot study established confusion, demand or improved wayfinding.

## Alternatives

- **Map-only selection:** fewer controls, but relies on spatial discovery and pointer precision; labels can collide and the canvas is not an adequate keyboard chooser by itself.
- **Searchable place list plus preview — prototyped:** a readable name/region/type, a visible preview, then an explicit action. Costs a confirmation step and more vertical space on phones. Native radio inputs retain familiar keyboard operation.
- **Curated multi-stop tours:** more narrative structure, but introduces route ownership, progression and reset questions. Defer until a single destination is understood.

The prototype chooses the list/preview. It includes six labelled, curated real registry entries, not the full world directory. Search matches name, region and type without accent sensitivity; region filters combine with it. An empty result never silently replaces the preview or current navigation target.

## Visual direction: Alpine Bearings

1. A casual explorer should see which destination is active and which place is only being previewed.
2. Precise aviation chart; reject a travel gallery and dense route manager because the decision is one nearby or distant place.
3. Retain Alpine Flight's graphite/ivory/chartreuse. Use Charcoal & Ember's restrained surface separation, with a cooler, lower-luminance background and the existing chartreuse signal replacing ember.
4. Retain DM Sans 400/500/600 and Barlow Condensed 500 readings; the Barlow preset's display emphasis is limited to navigation values rather than large promotional type.
5. Combine sidebar and asymmetric layouts: 300px browse rail, flexible preview, 1080px interior. Below 760px, two-column radio choices precede the preview in one document flow.
6. One-pixel rules, 10px outer corners, 6px controls, 44px action targets and no animation/shadow/gradient; chartreuse marks active navigation and the commit action. Radio state and written labels carry meaning independently of color.
7. Name: **Alpine Bearings**. This proposal does not replace the approved root styleguide.

## Interaction and ownership

Previewing a place changes only the preview. Navigate here changes the page-local active target, with a status announcement. The departure airfield remains Alpine Field / runway 36. Return navigation to Alpine Field restores that target without moving the sample aircraft. Search does not change navigation.

During the labelled mission snapshot, the active destination stays Alpine Field. Use after mission queues a place and names both the queued destination and the still-active field. The queue can be cancelled or replaced. The reviewer-only Leave sample mission control demonstrates applying the queued destination. It is not integrated mission completion/cancellation, Retry or a flight control. Production activity lifecycle and persistence still require separate implementation and validation.

The diagram uses actual sample and landmark coordinates; north is up. Its aspect preserves direction but not absolute scale between previews. It deliberately omits terrain, runways, approach lines and altitude cues, and is labelled a position diagram rather than a flyable route. Bearing/distance/time use the existing pure navigation math, with its closing-speed and near-destination guards. The UI uses “Near destination” rather than “Near field” for scenic targets. Nearness is not an arrival or success event.

No simulator instance, flight state, storage, saved bindings, ranking, airport selection, flight assist or renderer is touched by the concept. Explicit IDs in the fixture are page-local; production needs a stable registry ID contract, stale-target fallback and a defined reset/aircraft/activity policy before persistence. An unsupported choice is ignored by the fixture model. The six-place catalog is not a recommendation or a terrain-clearance assessment.

## Accessibility and validation

One h1, labelled search/region/snapshot controls, a native radio group, a text equivalent for the diagram and separate live status messages. Keyboard selection does not automatically commit navigation. The phone uses document scrolling; it has no nested map/list scroll or drag requirement. A filter can hide the previewed radio; the preview remains explicitly named, and clearing filters recovers the full group. No motion is required.

All 8 [model checks](model-validation.json) pass: registry coordinates/IDs, immutable choices, mission queue replacement/cancellation/exit, unsupported IDs, combined/accent-insensitive search and navigation estimate guards. Run `node docs/concepts/scenic-destination/verify-model.mjs` from the repository root.

All 32 [browser checks](validation.json) pass: native radio keyboard preview and separate commit, search/empty-state recovery, queue/cancel/exit and airfield return focus, estimate wording, no horizontal overflow at 1600/1280/390/320px, 44px control/row hit areas, reduced motion, sampled text contrast and no live simulator or storage writes. Run `verify-browser.mjs` with an existing Playwright Page. Evidence includes the accessibility tree and tested source hashes.

The production build and WASM checksum check pass, retaining the existing large-chunk warning. The production entry does not import the concept; the isolated page is reviewed through Vite. Visual inspection covered [desktop](screenshots/preview-desktop.png), [laptop](screenshots/preview-laptop.png), [phone](screenshots/preview-phone.png), [queued mission choice](screenshots/queued-phone.png), [empty filters](screenshots/empty-laptop.png) and the [actual chart baseline](screenshots/baseline-chart.png). Laptop content extends below the default viewport; phone choices and preview use document scrolling. Diagram labels enlarge on phones to remain readable.

These checks establish the bounded prototype behavior, not pilot comprehension, screen-reader usability or a real-device performance benefit. Production integration must still validate actual mission ownership, retry/cancel/completion, aircraft/reset policy, stale IDs, chart edge pointers and absence of runway cues on landmarks. Open airfield-expansion #68 and local landing-history #63 remain separate scopes.
