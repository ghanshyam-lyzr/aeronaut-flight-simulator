# Actual WebGL rendering smoke checks

The Node regressions and production build do not draw the world. A shader can fail to link while `gl.getError()` remains `NO_ERROR`; an app can also submit geometry and still produce only its clear color. `scripts/check-rendering.browser.js` checks the initialized app, shader compilation/linking and actual RGBA output together, without adding production diagnostics or dependencies.

## Run

Start the normal Vite app on port 5173 with `npm run dev`. With the browser MCP, run `browser_run_code_unsafe` using the absolute path to `scripts/check-rendering.browser.js` as its `filename` argument. The script throws on a failed case and closes every isolated browser context in `finally`. A successful result contains the raw frame diagnostics for each case. Save that JSON with the revision under test.

Optional setup, through `browser_run_code_unsafe`'s `code` argument:

```js
async page => {
  page.__renderSmokeOptions = {
    baseURL: 'http://localhost:5173',
    screenshots: true,
    cases: [{quality: 'low', weather: 'clear', view: 'chase', aircraft: 'trainer', width: 1280, height: 800}],
  };
}
```

Omit `cases` to run the default matrix. Omit the entire options object for the default matrix without screenshots. Screenshots, when enabled, are written to `/tmp/forge-browser/render-smoke-*.png`. Completed cases remain in `page.__renderSmokeResults` if a later case fails.

The default cases cover all three graphics qualities, clear/golden/overcast weather, chase/orbit/cockpit cameras, trainer/jet aircraft and phone/laptop viewport sizes. Each case uses fresh storage and an isolated context with DPR 1. It freezes startup time and queues animation callbacks, waits for the real `aeronaut` API with timer polling, pauses and executes one normal app animation callback. This exercises the app's camera/world/render path while flight time stays at zero.

## Context loss and restoration

Set `contextCycles: 2` to exercise real `WEBGL_lose_context` loss/restoration events, followed by the normal paused app callback. Missing extension support or an event timeout fails explicitly. Use one or two entries in `cases` per invocation: the full repeated-recovery matrix can exceed a browser tool's call timeout under software rendering. `page.__renderSmokeComplete` becomes true only after every case finishes and its context closes; partial diagnostics remain in `page.__renderSmokeResults`.

Each restoration must draw a healthy frame with identical flight state, scene draw/triangle counts, texture and program counts. Resident geometries may decrease because startup uploaded objects outside the final camera, but may not grow; repeated restores must stabilize at the same resource counts. An additional paused callback must leave both the renderer frame counter and framebuffer hash unchanged. These checks catch a blank restored canvas, missing reflection textures and an accidental continuous redraw. They are bounded recovery checks, not a memory-leak proof.

Recovery comparisons require complete numeric evidence: positive integer resource counts, render counters and framebuffer dimensions, plus unsigned 32-bit hashes (including zero). Idle counters and hashes must also exist. The framebuffer dimensions must match the pre-loss view. This prevents missing values from comparing equal and silently passing, and catches a restored buffer with the wrong size. The existing browser probe already records these fields; its collection behavior is unchanged.

[Validator fault-injection evidence](measurements/recovery-evidence-guards.json) shows that missing geometry counts, paired missing idle/frame hashes or counters, and a changed framebuffer width were previously accepted. They are now rejected. Existing healthy diagnostics still pass offline replay. `tests/fixtures/context-recovery-metrics.json` retains the exact validator inputs from the completed low/high browser checks at `6869a7f`, with unused diagnostics omitted, so CI also protects compatibility. This is historical evidence replay, not a new browser run or a hardware performance result.

Optionally set `resumeFrames: 3` with `contextCycles` to resume flight for three controlled app callbacks after recovery. Flight time must advance and the scene must remain nonuniform, opaque and free of GL, shader and browser errors. Both options accept integers from zero to ten. Example setup:

```js
async page => {
  page.__renderSmokeOptions = {
    contextCycles: 2, resumeFrames: 3, screenshots: true,
    cases: [{quality: 'low', weather: 'clear', view: 'chase', aircraft: 'trainer', width: 1280, height: 800}],
  };
}
```

[Recovery evidence](measurements/context-recovery.json) reproduces the original paused-canvas failure on base `a41828c`: after restoration, the buffer was transparent/uniform with no scene draws or renderer programs. Marking the scene dirty fixes the blank canvas; rebuilding the GPU-only sky reflection also preserves aircraft lighting. Dispose the invalid PMREM generator and target while the context is lost, then recreate them after Three.js restores its renderer. Reusing them or disposing their stale GL handles after restoration produced `INVALID_OPERATION` during investigation.

The corrected six-case matrix survived two restores per case, retained flight state and scene submission counts, and returned to idle after the recovery frame. Desktop and phone cockpit/exterior captures were inspected. The production change only handles context events: it adds no per-frame draw, shader work, geometry or pixel-resolution increase. A context restoration performs the necessary one-time sky prefilter and scene redraw. Software readback instrumentation cannot establish hardware frame pacing or recovery latency; no such claim is made.

Matched paused trainer/chase/clear/low captures at 1280×800 after a real context restoration:

![Before: panels remain but the restored world canvas is blank](measurements/context-recovery-before.png)

![After: the paused world and aircraft lighting recover](measurements/context-recovery-after.png)

## Failure criteria

- The requested quality, weather, camera and aircraft must actually be selected.
- The normal WebAssembly backend must initialize; silent JavaScript fallback is reported as a failure.
- Actual WebGL shader compile/link results must succeed, including shaders compiled during initialization.
- No page/console errors, lost context or WebGL error is accepted.
- Scene draw calls, triangles and renderer programs must exist.
- A synchronous full RGBA readback must contain opaque pixels and more than one RGB value. A uniformly colored or fully transparent buffer fails even when draw calls are positive.

`scripts/render-smoke-assertions.js` contains the shared acceptance checks. `node --test tests/render-smoke.test.js` runs negative fixtures for rejected shaders with `NO_ERROR`, uniform opaque output, missing draws/programs, context loss, partial/transparent readback, ignored settings, browser errors and backend fallback. These tests also run in normal Node and WebAssembly CI suites. The full browser matrix is an explicitly run browser check, not a step in the existing CI workflow.

## Scope and limits

The probe instruments browser APIs only in its isolated contexts. It does not change application source, graphics quality, resolution limits or frame work in production. It does not compare pixel hashes across machines: renderer versions, fonts and GPU drivers can change pixels. The hash identifies an observed readback for debugging; it is not a golden image assertion.

[Recorded validation](measurements/render-smoke.json) on base `5515946` passed the default matrix with Chromium/WebGL2/SwiftShader, including the normal WebAssembly engine, no shader/browser/GL errors and nonuniform opaque readbacks. Separate isolated requests injected invalid GLSL into a world shader and cleared a rendered frame to one opaque color. Both trials were rejected by the probe; their exact errors are included in the evidence. Laptop and phone screenshots were inspected. No production rendering code changed, so this harness adds no runtime drawing cost.

Passing establishes that a nonuniform scene was drawn with the selected variants. It does not establish visual correctness, antialiasing quality, readability, motion quality, shader coverage at every world location, or memory-leak freedom. Screenshots and targeted scene checks remain necessary for visual changes. Synchronous readback and shader-status inspection deliberately stall the renderer, and the controlled clock makes timing meaningless. No FPS, frame-budget or hardware performance conclusion can be drawn from this smoke check.
