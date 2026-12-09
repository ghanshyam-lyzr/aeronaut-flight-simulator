# Vela J8 glass flight deck

Cockpit view (C) in the **Vela J8** is now a modelled glass flight deck seen from between the two seats, in place of the single flat strip of readouts. `src/glass-cockpit.js`, dispatched from `createCockpit('jet')` (and for unknown saved aircraft); the old `src/vela-cockpit.js` strip and its browser probes are gone.

Before, on final for runway 36 at Alpine Field (page instruments shown):

![Before: a flat readout strip under the glass HUD](vela-glass-cockpit/before.png)

After, same approach, with the page instruments hidden (H) to show the deck:

![After: four displays, a mode control panel, yokes and a pedestal](vela-glass-cockpit/after-no-hud.png)

With the page instruments shown, the glass HUD overlays the centre; the navigation and engine displays and the mode control panel still read beneath it:

![After, with the page HUD shown](vela-glass-cockpit/after.png)

Drag up to look at the overhead panel:

![The overhead panel: electrical, fuel, anti-ice, lights, air and ignition switch rows with their lamps](vela-glass-cockpit/after-overhead.png)

## What is on the deck

Every display is a canvas texture painted from the flight state, the autopilot's snapshot and the systems' snapshot; `main.js` passes those alongside the pilot inputs (`update(state, inputs, { autopilot, systems, director })`). No downloaded assets, no new dependency.

- **Primary flight display** (pilot's side, mirrored on the copilot's side from the same texture): attitude with a pitch ladder, bank scale and sky pointer; magenta flight-director command bars while the autopilot flies; airspeed tape with the stall band, Vref bug, selected-speed bug and barber pole; altitude tape with the selected-altitude bug; vertical speed scale; heading tape with the selected-heading bug; a flight mode annunciator (SPD · HDG SEL / LNAV / LOC · ALT HOLD / V/S / G/S · AP / ASSIST / FD); localizer and glide-slope deviation scales with the ILS distance whenever a runway is tuned; STALL and FLIGHT ENDED flags.
- **Navigation display**: heading-up compass arc with range rings, the selected-heading bug, the destination as a magenta waypoint with its dashed track, name, distance and bearing, ILS distance, ground speed and airspeed, the wind arrow and readout, and the flight clock.
- **Engine display and crew alerting**: N1 arcs for both engines with the red line, EGT, N2 and fuel-flow bars, fuel tank quantities, flap detents, gear indication, trim, thrust-lever position, an alert list (STALL, ENG FAIL / ENG RESTART %, LOW FUEL, FUEL EMPTY, FLAP FAIL, GEAR NOT DOWN, A/P DISC, CRASHED) and lit MASTER WARN / MASTER CAUT lamps. A failed engine winds its N1 down and shows amber.
- **Mode control panel** on the glareshield: AP, HDG, NAV, APR, ALT, V/S, A/T and FD cells lit with their targets as the autopilot flies.
- **Standby horizon** between the seats with airspeed and altitude; an **overhead panel** of switch rows and lamps above the pilots.
- **Controls that move**: both yokes are linked and turn with roll and come back with pitch; the two thrust levers swing with power; the flap lever steps 0/15/30°; the gear lever drops with the gear; the trim wheels turn with pitch trim; the pedals slide with yaw; a speedbrake lever and lit pushbuttons dress the panel.
- **Cabin**: swept windshield posts and roof arch keeping the Vela's uninterrupted centre windshield, sills, visors, a leather glareshield with a lip, the pedestal and the roof.

The resting head looks 0.12 rad down at the displays (`userData.eyePitch`), and drag / wheel / double-click look around, zoom and recentre as on the Mira T2. Faces repaint only when their rounded values change, at most ~15 times a second in flight; every part stays beyond the camera's 1 m near plane at every control extreme (`tests/glass-cockpit.test.js` sweeps it, and paints the displays through a real `FlightController`, `Autopilot` and `Systems`).

## Verification

```sh
node --test tests/glass-cockpit.test.js
npm test && npm run test:wasm && npm run build
```

The captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock; they show layout and legibility, not frame rate.
