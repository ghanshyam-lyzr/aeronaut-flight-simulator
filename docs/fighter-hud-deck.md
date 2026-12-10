# Fighter cockpit: a head-up display over a single-seat deck

Cockpit view (C) in the **Arolla F7** and the **Taris F12** is now a single-seat fighter cockpit with a head-up display, in place of the painted dial strip. `src/fighter-cockpit.js`, dispatched from `createCockpit('fighter' | 'interceptor')`; the old inline deck in `src/aircraft.js` is gone.

Before, on final for runway 36 at Alpine Field (clean view):

![Before: a painted strip of dials](fighter-hud-deck/before.png)

After, same approach:

![After: the HUD over the coaming, two head-down displays, the up-front controller and the stick](fighter-hud-deck/after.png)

Rolling right and pulling, the ladder rolls with the horizon and the flight-path marker drifts:

![The ladder rolled with the horizon](fighter-hud-deck/after-bank.png)

## What is in the cockpit

- **Head-up display** on a combiner glass above the coaming, drawn in HUD green with an additive glow: a pitch ladder every 5° (dashed below the horizon) that shifts with pitch and rolls with bank, a boresight cross, the flight-path marker at the velocity vector, a heading tape with a caret and the steerpoint's bearing, airspeed with Mach, g and angle of attack on the left, altitude with vertical speed, fuel and RPM on the right, a mode line (NAV with the steerpoint's name and distance, or ASSIST), GEAR / FLAPS / AB flags, and a boxed warning (STALL, ENGINE FAIL, BINGO FUEL, GEAR, AOA, CRASHED). The symbology is scaled so one degree on the combiner subtends one degree at the eye, and its centre is the boresight at eye level, so the ladder's horizon meets the real one.
- **Head-down displays**: a horizontal situation display (compass rose with range rings, the steerpoint in magenta with bearing and distance, ground speed) and an engine page (RPM and EGT arcs with red lines, nozzle, fuel flow, oil and hydraulic bars, fuel, a fault line; REHEAT / MIL / ENGINE OUT), an **up-front controller** strip (COM, NAV steerpoint, TACAN, IFF, flight time, mode) and a standby horizon.
- **Lit annunciators**: MASTER CAUTION, AB, GEAR, STALL.
- **Controls that move**: the centre stick tilts with pitch and roll, the left-console throttle slides forward with power along its slot and lights the AB lamp in reheat, the gear handle drops with the gear, the pedals slide with yaw; an ejection handle sits between the knees.
- **Canopy**: a bow ahead of the pilot, low sills and a raked canopy pane with the sun glare of #339; the resting head looks slightly down at the displays.

`fighterReadout` turns the flight state into the HUD's numbers: Mach from `machNumber`, the flight-path marker and angle of attack from the velocity vector in the airframe's frame, reheat from the flight model's afterburner, fuel and failures from the systems snapshot, the steerpoint from the autopilot's destination.

## Verification

```sh
node --test tests/fighter-cockpit.test.js tests/fighter.test.js tests/interceptor.test.js tests/fleet-decks.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view.
