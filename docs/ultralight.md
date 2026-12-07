# Sova U1 — open-frame ultralight

Sova fills the fleet's missing ultralight category. It is an original fictional single-seater, not a reproduction of a manufacturer's aircraft. The procedural model, materials and instrument artwork are repository-native; no external assets or real-world operating specifications are used. All performance below is accessible simulator tuning, not flight-training data.

## Fly it

Choose **Explore → Sova U1**. Existing keyboard, mouse, gamepad and touch input paths use the same flight controller as the other conventional aircraft. Fixed tricycle gear stays down when G is pressed, and F leaves flaps at zero. Brakes, trim, flight assist, heading select, paint themes, restart, saved selection, airport suitability and landing missions use their existing fleet integrations.

- Cruise at the default 72% power is 30.54 m/s (59 kt). Full-power level speed is about 77 kt. Caution/overspeed marks are explicitly tuned to 82/86 kt, below its roughly 92 kt powered-dive ceiling.
- Add full power, then pitch up near 20 m/s (39 kt). Use 26 m/s (51 kt) on approach, with no flaps. Landing limits are 34 m/s (66 kt) and 2.7 m/s (531 ft/min) sink.
- Wings-level stall is 16.5 m/s (32 kt); the existing bank-demand model raises it in turns. Keep power in turns. Pitch/bank remain limited and settle towards level when released.
- The low board shows actual airspeed, altitude, signed vertical speed and simulated engine spool on desktop. Phone space goes to spool, mode and fixed gear/no flaps; flight values remain in the HTML instruments. Spool is not calibrated RPM or measured engine power.

The low wing loading is a visual/category cue only: the shared model has no mass-based aerodynamics, density-altitude performance, structural loads, ultralight-specific turbulence or certification model. The same calm performance at different field elevations reflects that limitation. No new physics equations or WebAssembly ABI changes are introduced.

## Model and integration

A 9.6 m cambered parasol wing sits above an exposed seat/foot pod. Petrol struts brace the wing; twin tail booms clear a rear two-blade pusher disc. Ailerons, elevator and twin rudders animate, the prop turns with spool, and wheels roll on the ground. Gear and flap geometry never retracts or deploys. The factory ivory/petrol/sand paint supports all three hangar roles while keeping blades, safety tips, tyres, seat and engine materials independent. Cockpit mode hides the exterior model to keep the forward view open.

The exterior contains 26 meshes, 2,248 triangles and six materials; immutable frame pieces are batched by material. Disposal tests exercise geometry, material and cockpit texture release. The wheel bottoms align with the existing runway render datum (field elevation + 0.925 m). The runway suitability allowance is 250 × 10 m on grass or asphalt, with margins checked against measured takeoff and unbraked rollout below. This is a simulator suitability hint, not a real required runway length or obstacle-clearance guarantee.

The airport registry is included in the native source fingerprint. Regenerating with the repository's Emscripten 3.1.64 toolchain refreshes the manifest; the emitted engine binary is byte-for-byte unchanged because the new suitability entry does not alter compiled terrain or physics.

## Validation

Run from the repository root, using Node 22:

```sh
node --test --test-concurrency=1 tests/ultralight.test.js
node --import ./tests/init-wasm.js --test --test-concurrency=1 tests/ultralight.test.js
npm test -- --test-concurrency=1
npm run test:wasm -- --test-concurrency=1
npm run build
```

The focused suite checks unique selection and reset, steady cruise, fixed configuration, audio voice tuning, takeoff/climb, flare/touchdown/stop, stall recovery, 30/100 ms taps at 10/30/60/120 Hz render cadences, geometry/animation, paint isolation, panel projection, live readouts, texture caching and disposal. Existing all-fleet suites additionally cover wind, bank stall demand, brakes, airspeed warnings, settings and landing missions.

[Raw handling results](ultralight/handling-validation.json) come from the focused suite's diagnostic records. Both directions at Alpine Field (36/18), Verdance Meadow (35/17) and Col de Brume (11/29) pass on actual terrain with normal timestamped controls. No pose, velocity or speed is written after a public runway or mission start. Calm results are effectively identical at all six starts:

- Takeoff roll 77.09 m; rotation at 20.004 m/s after 9.03 s. A further ten seconds of controlled climb clears field elevation by over 40 m.
- Touchdown 242.32 m beyond the selected threshold, at 26.161 m/s and 1.678 m/s sink; unbraked rollout 83.43 m. Both rolls retain a 1.5× margin inside the 250 m allowance. Mission success occurs at 60.47 s.
- A nose-high power-off stall triggers below its actual 16.5 m/s threshold and clears when the nose drops and power returns. Short input tests bound movement and compare attitude/throttle across frame cadences.

[Saved browser results](ultralight/browser-validation.json) record real roster selection on the normal WebAssembly backend, ordinary keyboard flight, moving surfaces, pause/configuration, restart, live cockpit values, responsive layouts and keyboard takeoff from Verdance grass. The browser reports no page errors. Headless Chromium uses software WebGL at Performance graphics; this is functional/rendering evidence, not a hardware performance benchmark. The checked-in reproduction passes in bounded calls:

1. Serve Vite on port 5173, then invoke browser MCP `browser_run_code_unsafe` with `scripts/check-ultralight.browser.js` as its filename.
2. Invoke it with `scripts/check-ultralight-takeoff.browser.js` five times. Each advances eight controlled 250 ms frames, with normal GPU draws and held flight keys. The last call asserts airborne, not stalled, not crashed and above the grass field.
3. Read `window.sovaValidation` for records; screenshots are separate calls so image capture cannot hide a completed check. Close the browser after inspection. The scripts use a controlled clock and a fresh settings seed; use a disposable browser context.

The screenshot set was inspected at desktop 1600 × 900, laptop 1280 × 800 and phone 390 × 844. The compact board clears map/navigation, camera chip, touch yoke and power/trim controls; both layouts stay behind the one-metre near plane. Browser takeoff is manual keyboard evidence; the complete landings are automated controller tests, not a claimed manual landing session. Mobile screenshots verify layout rather than physical-device touch handling. Existing software-WebGL readback warnings are not application errors.

![Sova in chase view](ultralight/chase-1600.png)
![Open frame, rear pusher and fixed wheels at Verdance](ultralight/airframe-runway.png)
![Desktop cockpit](ultralight/cockpit-1600.png)
![Laptop cockpit](ultralight/cockpit-1280.png)
![Phone cockpit](ultralight/cockpit-390.png)
