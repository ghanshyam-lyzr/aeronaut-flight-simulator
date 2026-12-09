# Mira T2 cockpit: a modelled cabin with working instruments

Cockpit view (C) in the **Mira T2** trainer, and in the **Brenta B6** bush plane that shares its high-wing cabin, is now a modelled flight deck seen from the left seat, in place of the flat strip of five dials.

Before, on final for runway 36 at Alpine Field:

![Before: a flat strip panel with five dials](mira-t2-3d-cockpit/before-approach-no-hud.png)

After, same approach:

![After: the modelled cabin with the six-pack, engine cluster, avionics stack, yoke and compass](mira-t2-3d-cockpit/after-approach-no-hud.png)

With the page instruments shown, the pilot's top row (airspeed, attitude, altimeter), the avionics stack and the engine cluster stay visible above them:

![After, with the page HUD shown](mira-t2-3d-cockpit/after-approach.png)

## What is in the cabin

`src/trainer-cockpit.js`, dispatched from `createCockpit('trainer' | 'bush')`. Everything is procedural geometry and canvas textures: no downloaded assets and no new dependency.

- **Six-pack** on the pilot's side, each a real round instrument on a raised bezel: airspeed indicator with white, green, yellow and red arcs scaled to the type; attitude indicator with a pitch ladder, bank scale and sky pointer; three-needle altimeter with a Kollsman window; turn coordinator with a standard-rate index and an inclinometer ball; heading indicator with a rotating card and the heading bug when a heading is selected; vertical speed indicator.
- **Engine cluster** on the right: tachometer with its green arc and red line, an annunciator panel (STALL, LOW RPM, ASSIST, HDG HOLD, BRAKE, FLAPS, ON GROUND, CRASH) lit from the flight state, and fuel, oil, ammeter and suction gauges.
- **Avionics stack** in the centre: a GPS readout (track, ground speed, altitude, distance), COM/NAV and transponder displays, the flight timer and mode, the fuel selector and ELT.
- **Magnetic compass** on the glareshield, a moving card drum.
- **Controls that move**: the ram's-horn yoke turns with roll and slides toward the pilot with pitch input; the throttle knob rides in and out with power; the flap lever steps through 0°, 15° and 30°; the trim wheel turns with pitch trim; the rudder pedals slide with yaw and tilt under braking. Mixture and carburettor heat knobs, rocker switches and the ignition key are static.
- **Cabin**: door posts, window sills, the wing root and roof beam overhead with folded sun visors, wing struts in the side windows, and a leather glareshield with a lip.

## How the gauges are driven

`trainerReadout(state, type)` converts the flight state to gauge values (knots, feet, feet per minute, degrees, rpm from the engine spool, turn rate from the body yaw rate, a simplified slip ball) and rounds them to what a needle can show. `main.js` passes the smoothed pilot inputs alongside the state (`controls.value`), so `trainerControlPose` places the yoke, pedals and levers.

The four canvas faces (six-pack, engine, avionics, compass) each repaint only when their rounded values change, at most ~15 times a second while the flight clock runs; while the flight stands still (paused, a dialog open) a changed value repaints at once so the single frame drawn after a switch is right. Hidden decks (chase and orbit views) move their controls but do not paint.

Every part stays beyond the camera's 1 m near plane at every control extreme; `tests/trainer-cockpit.test.js` sweeps the bounding boxes at both input extremes. On narrow screens the panel narrows and rises so the pilot's row stays in view.

## Verification

```sh
node --test tests/trainer-cockpit.test.js tests/fleet-expansion.test.js tests/fleet-variety.test.js
npm test && npm run test:wasm && npm run build
```

The screenshots are 1280×720 captures from headless Chromium with software WebGL, paused on final for runway 36 at Alpine Field; they show layout and legibility, not frame rate.

## Milestone 2: see the whole panel, and look around

The resting head in the Mira T2 now looks a little down over the glareshield, as a pilot's does, so both rows of the six-pack, the avionics stack and the engine cluster sit above the page instruments at 1280×720. Cockpit decks no longer hang on the camera: they sit on a rig fixed to the airframe at the pilot's eye point, and the camera turns inside it.

Before (milestone 1, resting view):

![Before: only the top row of gauges above the page instruments](mira-t2-3d-cockpit/before-run2-approach.png)

After, same approach:

![After: the whole six-pack and engine cluster in view](mira-t2-3d-cockpit/after-run2-approach.png)

- **Drag to look around** in cockpit view (unless mouse steering is on, which keeps the mouse for flying): the head turns up to ±135° and from 63° down to 40° up, and the panel, posts and struts stay where they are on the airframe. **Wheel zooms** from a wide 89° to a 27° close-up of a gauge. **Double-click recentres**, as does changing view or aircraft. The toast on entering cockpit view says so.
- `createCockpit` decks may set `userData.eyePitch` (radians, negative looks down); the trainer deck sets `TRAINER_EYE_PITCH`. Decks without it keep the straight-ahead view they had.

![Looking right at the door post, sill and strut over the lake](mira-t2-3d-cockpit/after-run2-look-right.png)
![Zoomed on the compass and gauges](mira-t2-3d-cockpit/after-run2-zoom.png)

The captures were taken at the Performance preset with frames stepped under a virtual animation clock (software WebGL); they show layout, not frame rate.
