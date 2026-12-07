# Filtered lake ripples

Historical evidence for #74, which has since merged. The current follow-up uses three broad wave layers; see [Calmer alpine water](water-calm.md) for matched views and newer comparisons. The original performance concern below remains a limitation of the original experiment.

The lake's independent sine/cosine normal components made a repeated crosshatch, while distance-only detail fading left wave bands active even when their crests were smaller than a pixel at grazing angles. Each of the five existing wave bands now contributes a normal in its own travel direction. A Gaussian screen footprint attenuates unresolved bands, and the independent unfiltered body-color stripe has been removed. Existing distance fades still bound detail.

The filter uses the squared screen derivatives of a wave's phase: `cos(phase) * exp(-0.5 * (dx*dx + dy*dy))`. It is evaluated outside branches, before the optional shoreline work. This is a smooth approximation to integrating each sinusoid over a pixel; it does not integrate the nonlinear Fresnel/specular lighting or provide full temporal antialiasing. Close water retains motion, while far and grazing water becomes quieter. Softer fine detail is intentional.

There are no new textures, meshes, draw calls, render targets, dependencies or downloaded assets. Water colors, depth/shoreline calculations, foam, weather, terrain, cameras and flight physics retain their existing behavior. The shader and validation script are original project code.

## Design direction

1. Aeronaut is a flight simulator for curious pilots, so the water should communicate the valley's scale without distracting from flight.
2. Retain Alpine Clarity's cinematic aviation tone and restrained motion.
3. Retain the established glacial turquoise/deep teal water and weather-driven sky reflection; this change adjusts resolved surface detail rather than adding colors.
4. Retain DM Sans interface labels and Barlow Condensed telemetry; no new typography is needed.
5. Retain the full-world canvas and compact flight deck, including phone framing.
6. Favor broad, coherent crests with fine detail only where pixels can resolve it; preserve shoreline cues and restrained glints.
7. This refinement remains part of **Alpine Clarity**.

## Reproduce

Run `npm ci`, then `npm run dev` on port 5173. Execute `scripts/check-water-ripples.browser.js` with the browser MCP's `browser_run_code_unsafe` filename argument. The function creates and closes its own browser context. Optional `page.__waterOptions` selects `quality`, `weather`, `view`, `width`, `height` and an output `label`; defaults are Performance / clear / chase / 1280×800. `measure: false` collects screenshots without benchmarking; `times: [1.5, 2]` also captures those world-animation times at the same fixed flight/camera state.

The probe seeds a fresh Mira T2 flight with a fixed initialization clock, suspends continuous animation, pauses, fixes world animation time to one second and draws the scene. It restores the real clock before screenshot/measurement. Screenshots include the actual interface with only the central pause card hidden to expose the water; the flight remains paused. Two warmed renders precede five timed `renderer.render` + one-pixel `readPixels` samples. The readback forces GPU completion; `gl.finish` alone produced misleadingly short submission timings during the initial experiment and those readings are excluded. JSON includes the complete camera/flight state, drawing-buffer size, samples, draw/resource counts and GL/console errors.

For same-session before/after captures, serve an untracked copy of the base `src/world.js` from `src/.water-baseline.js`, then set `worldUrl: 'http://localhost:5173/src/.water-baseline.js'` for the before capture only. The script's request interception uses that source in place of `world.js`, without changing product code. Use identical options for each pair, and compare flight/camera states and drawing-buffer sizes in the JSON. Remove that baseline copy after collecting evidence. The global probe exists only in the intercepted browser module; it is not added to the shipped app.

## Validation and limits

Measurements and screenshots are recorded alongside this document. Software WebGL on the sandbox is not representative of hardware-accelerated flight; render submissions and synchronized samples here are a regression aid, not a hardware frame-rate guarantee. Actual hardware frame pacing and battery/thermal impact require device validation.

- Regression command: `npm test -- --test-concurrency=2` — 783 passed, none failed or skipped.
- `git diff --check` and syntax checks for the world module and browser probe passed.
- `npm run build` passed, including the checked-in WebAssembly source/binary checksum check. Vite retains the existing large-chunk advisory.
- Actual Chromium/WebGL2 renders compiled both shoreline variants, all three graphics qualities, clear/golden/overcast weather, exterior chase and cockpit views. The final capture runs reported no console errors; the synchronized Performance and High runs also returned `gl.getError() === 0`.
- Matched camera/flight/drawing-buffer states were checked programmatically for all three before/after pairs. The screenshots cover 1600×900, 1280×800 and 390×844; their framing and visible water were inspected.
- World animation was inspected at times 1, 1.5 and 2 in the golden-hour phone view. These are staged rendered frames with a fixed aircraft, not a real-time motion or hardware playability test.

### Measured cost: draft performance gate remains open

[Raw synchronized samples, exact camera/flight state and resource counts](water-ripples/measurements.json).

| Static scene | Before median | After median | Change |
| --- | ---: | ---: | ---: |
| Performance, clear, chase, 1280×800 (1088×620 drawing buffer) | 1289.8 ms | 1439.8 ms | +11.6% |
| High, clear, cockpit, 1600×900 (1600×830 drawing buffer) | 5887.5 ms | 6319.7 ms | +7.3% |

These are five synchronized software-renderer samples per variant after two warm renders. The sample ranges overlap substantially (Performance: 1174–2019 ms before, 1166–1830 ms after; High: 4381–6122 ms before, 5692–8239 ms after). They establish a **possible performance regression**, not budget neutrality or a speedup. Keep the PR a draft until a hardware-accelerated profile establishes the frame-budget impact, or a cheaper filter is validated. No hardware GPU, mobile battery/thermal measurements, or full real-time flight rendering was available here.

Resource counts match exactly: Performance has 102 draws, 253,951 triangles, 99 geometries, 4 textures and 16 programs; High cockpit has 121 draws, 556,358 triangles, 91 geometries, 6 textures and 14 programs. Those counts do not measure GPU memory in bytes or shader ALU cost. The existing terrain-streaming budget and quality tiers are untouched.

### Matched screenshots

Only the pause card is hidden in these paused captures. The aircraft, field, camera, weather, quality, viewport, drawing buffer and world-animation time match within each pair.

| Performance · clear · chase · 1280×800 before | After |
| --- | --- |
| ![Original crosshatched ripples](water-ripples/before-low-clear-chase-1280.png) | ![Coherent filtered ripples](water-ripples/after-low-clear-chase-1280.png) |

| High · clear · cockpit · 1600×900 before | After |
| --- | --- |
| ![Original cockpit water](water-ripples/before-high-clear-cockpit-1600.png) | ![Filtered cockpit water](water-ripples/after-high-clear-cockpit-1600.png) |

| Balanced · golden · chase · 390×844 before | After |
| --- | --- |
| ![Original golden-hour phone water](water-ripples/before-medium-golden-chase-390.png) | ![Filtered golden-hour phone water](water-ripples/after-medium-golden-chase-390.png) |

[Golden animation at 1.5](water-ripples/after-medium-golden-chase-390-time-1.5.png) · [at 2](water-ripples/after-medium-golden-chase-390-time-2.png) · [Overcast Performance exterior](water-ripples/after-low-overcast-chase-1280.png).

The captures and full regression suite above were collected on `39b3e91`. The branch was then rebased onto `b14e49f`; `world.js`, `main.js`, aircraft, settings and styles were unchanged between those bases. New main work includes a navigation-raster allocation optimization. Focused post-rebase world/navigation validation and a fresh build are recorded in the PR.
Post-rebase checks on `b14e49f`: `node --test --test-concurrency=2 tests/world-regions.test.js tests/world-scale.test.js tests/navigation.test.js` passed all 43 tests, and `npm run build` passed again. Full live hardware rendering remains the open draft gate.
