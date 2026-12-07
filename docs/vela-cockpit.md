# Vela J8 live cockpit

Selecting **Vela J8** in Explore and choosing **Cockpit view** (C) now shows actual simulator state. Previously its panel was a one-time texture showing 210 kt, 6,800 ft, heading 062°, a fixed climb, engine readings and a fictitious LOWI/GPS destination irrespective of the flight.

The original procedural Vela airframe, physics, handling limits, sound, camera eye position, selection and landing activities are unchanged. This is an existing-aircraft instrument enhancement, with no downloaded assets, real-aircraft performance claim or new dependency.

## What the deck shows

- Desktop: moving attitude horizon behind a fixed aircraft symbol; airspeed in knots, altitude in feet, heading wrapped to 000–359°, and signed vertical speed rounded to 10 ft/min.
- Power: actual thrust-lever percentage separately from the lagging engine spool. The L/R bars explicitly read **one shared simulated spool**. These are normalized simulator engine values, not certified N1 or independent engine sensors.
- Configuration: **Gear selected** and **Flaps selected** describe the physics selections. They do not claim independent physical-position sensors or completed animation travel.
- Mode: Manual, Flight assist, Heading hold, On ground, Crashed, or a Stall warning. Assistance is never claimed while off.
- Phone: a separate unsqueezed power/configuration strip below the expanded navigation readout and above the camera chip. The existing HTML instruments continue to show flight numbers.

The panel uses `state.airspeed` (with `state.speed` only as a compatibility fallback). On a windy runway, airspeed can differ from wheel speed. Invalid or missing numeric data stays unavailable as an em dash; attitude is explicitly unavailable when pitch/bank is invalid. There is no decorative route or destination display.

`createCockpit('jet')` and unknown saved aircraft choices dispatch to the Vela deck through the existing factory. `main.js` already supplies `userData.update(flight.state)` and calls `fit(aspect)` when framing cockpit view. Values, layout and mode form the redraw key rather than elapsed flight time, so pausing, resetting or switching aircraft cannot freeze stale readouts. Only the active panel's texture changes; unchanged displayed values cause no texture upload. Existing cockpit disposal releases both layouts' geometries, materials and textures.

## Validation

Reproduce focused checks:

```sh
node --test --test-concurrency=1 tests/vela-cockpit.test.js tests/jet.test.js tests/handling.test.js tests/landing-mission.test.js
node --import ./tests/init-wasm.js --test --test-concurrency=1 tests/vela-cockpit.test.js tests/jet.test.js tests/handling.test.js tests/landing-mission.test.js
npm run build
```

The cockpit tests cover units, negative/wrapped headings, wind-aware runway airspeed, throttle/spool separation, nonfinite values, mode precedence, dispatch/fallback, near-plane clearance, screen projection into HUD gaps, frozen-clock updates, resets, layout changes, unchanged-value uploads and disposal. Existing Vela tests exercise cruise, spool lag, takeoff, stall, approach, touchdown and rollout. Handling and landing tests retain fleet regressions on JavaScript and WebAssembly.

Both focused runs passed 175 tests. After updating the branch onto `b14e49f`, the complete JavaScript and WebAssembly suites each passed 795 tests. The browser probe passed all eight recorded scenarios with no page errors; [raw readouts and flight states](vela-cockpit-validation.json) include the manual climb/turn with 88% lever and 81% spool. The screenshots use software WebGL and are not measurements of hardware frame rate.

Run `scripts/check-vela-cockpit.browser.js` with the browser MCP's `browser_run_code_unsafe` filename argument while Vite serves port 5173. It checks the real WebAssembly app, canvas text against actual flight state, paused gear/flap changes, switching away and back through Explore, normal keyboard pitch/bank/power with engine lag, restart, and desktop/laptop/phone layouts. Its isolated browser context queues real animation frames at controlled 250 ms intervals and performs normal GPU draws, following the existing WASM browser probe. Screenshots show the rendered flight without the pause overlay. This establishes behavior and layout, not hardware FPS or performance; captures use the existing Performance graphics setting for headless SwiftShader.

The probe captures screenshots by default. If a browser tool's execution deadline is too short for software-rendered captures, first set `window.__velaCapture = false` on its blank caller page, then run the probe; assertions and rendering still run, and `window.velaValidation` on the caller retains the results. Captures can be taken separately. The first capture-enabled run exceeded the tool deadline; the final assertion run passed with captures separated. A first-frame layout regression found during that run was fixed: `fit()` populates a newly visible panel synchronously, even when the simulation is paused and the scene renders just once after resizing.

Desktop:

![Vela J8 live cockpit at 1600 by 900](screenshots/vela-cockpit-1600.png)

Small laptop:

![Vela J8 live cockpit at 1280 by 800](screenshots/vela-cockpit-1280.png)

Phone:

![Vela J8 compact live cockpit at 390 by 844](screenshots/vela-cockpit-390.png)
