# Calmer alpine water

The fine crossing wave layers made the foreground lake look woven from the flight cameras. The lake now uses three broad moving layers. This removes two phase calculations, cosines and Gaussian footprint filters per water fragment, while retaining the existing distance filtering, glacial palette, shoreline depth, foam and sun reflection. All visual assets remain the project's original procedural rendering; no external assets or textures were added.

This follows the filtered-water change in #74, which was already merged into main at `ccf86ed09bf28297beee5717f2224c025c04e54e` before this comparison. It does not retroactively certify that change's hardware performance.

## Matched views

Same trainer, flight state, camera, weather, quality, viewport and world time on both sides. The pause overlay is hidden only in the isolated capture context. These are actual Chromium WebGL captures from the app.

Low quality, clear weather, chase camera, 1280×800 — before:

![Fine crossing waves before](measurements/water-calm-before.png)

After:

![Broad calmer waves after](measurements/water-calm-after.png)

High quality cockpit, clear weather, 1600×900: [before](measurements/water-calm-cockpit-before.png), [after](measurements/water-calm-cockpit-after.png). Medium quality phone, golden hour, 390×844: [before](measurements/water-calm-phone-before.png), [after](measurements/water-calm-phone-after.png). [High quality overcast](measurements/water-calm-overcast.png) retains the cooler sky response.

## Motion and rendering cost

Staged world times 1, 1.5 and 2 seconds show the broad highlights moving without the fine crossing pattern; compare the after image above with [time 2](measurements/water-calm-motion-time-2.png). The phone and overcast views were also inspected at two world times. Flight is fixed for repeatability, so these captures do not measure gameplay frame pacing.

The probe also reads a water-only foreground crop at four world times separated by 1/30 second. Mean absolute RGB changes between adjacent frames are 0.0427, 0.0483, 0.0468 before and 0.0187, 0.0194, 0.0208 after, on an 8-bit channel scale. The same values reproduced in a second invocation. This is evidence of lower temporal contrast in that crop, not proof that every camera angle is free of aliasing. The crop is restricted to the documented low/clear/chase viewport and is clear of the aircraft, shore and HUD.

For rendering cost, both actual shaders are compiled and warmed in the same renderer. Five ABBA blocks alternate before/after/after/before at fixed world time. Each sample includes render submission plus synchronous one-pixel readback. Raw samples, source hashes, camera state and counters are in [water-calm.json](measurements/water-calm.json).

Low-quality median changes across three alternating runs were −1.11%, +0.47% and −1.15%; high quality was −0.74%. Samples overlap and one early run has substantial common timing drift. A separate-context low-quality trial was +1.33%. These noisy results support no detectable added software-rendering cost, not a measured speedup. Geometry, calls, triangles, textures and program counts match between both variants in each alternating run. Keeping both shader variants resident adds one probe-only program; the product uses only the candidate. Browser and WebGL errors were absent.

The renderer here is ANGLE/SwiftShader. Its second-scale synchronized frame times are software-renderer diagnostics, not representative hardware FPS. A hardware frame-budget measurement remains unavailable. This change reduces water shader work and adds no resources or render passes, but does not claim to settle #74's earlier hardware-performance question.

## Reproduce

Start the existing Vite app on port 5173, then run `scripts/check-water-ripples.browser.js` with the browser MCP filename argument. For matched baseline captures, save `git show ccf86ed09bf28297beee5717f2224c025c04e54e:src/world.js` as an ignored temporary file inside `src/` so its relative imports still resolve, and select its Vite URL with `page.__waterOptions.worldUrl`. Remove the temporary file after validation.

First run that baseline with `captureBaseline: true, measure: false`; then run the candidate with `compareBaseline: true`. Use low/clear/chase at 1280×800 and high/clear/cockpit at 1600×900. `temporal: true` enables the fixed foreground crop only for low/clear/chase at 1280×800. `times: [1, 1.5, 2]` captures staged motion; comparisons reset time before sampling. The probe closes each isolated browser context.

Local focused world-scale, world-regions and render-smoke regressions pass; the production build passes with the existing bundle-size warning. Full JavaScript and WASM regressions and build must also pass on the PR head before merging.
