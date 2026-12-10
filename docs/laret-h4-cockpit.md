# Laret H4 cockpit: a bubble cabin with a working console

Cockpit view (C) in the **Laret H4** helicopter is now a modelled bubble cabin seen from the pilot's seat, in place of the flat strip of three numbers. `src/laret-cockpit.js`, dispatched from `createCockpit('helicopter')`; the old strip in `src/helicopter.js` is gone.

Before, hovering over the runway 36 touchdown box at Alpine Field (clean view):

![Before: a flat strip of three numbers on a bubble frame](laret-h4-cockpit/before.png)

After, same hover:

![After: a narrow console of six round instruments and an engine strip, the cyclic below it, the chin open either side](laret-h4-cockpit/after.png)

Drag down to see the chin windows, the cyclic tilted forward-right under W and D, the collective at the left and the pedals; drag up to the roof console:

![Looking down: cyclic, collective, pedals and the ground through the chin glass](laret-h4-cockpit/after-chin.png)
![The roof console of switches and lamps](laret-h4-cockpit/after-roof.png)

## What is in the cabin

- **Console**: airspeed (green, yellow and red arcs to the type's limit), attitude indicator with pitch ladder and bank scale, three-needle altimeter, **dual tachometer** (rotor NR in white, engine in yellow, with the green operating band and red low/overspeed arcs), **torque** gauge with its yellow and red limits, vertical speed; an engine strip with the collective position against the hover mark, turbine temperature and fuel; annunciators for HOVER HOLD, HDG HOLD, ON GROUND, LOW ROTOR RPM, ENG FAIL / ENG RESTART %, TORQUE LIMIT, LOW FUEL and CRASHED. A hover-hold lamp on the console lights with Space.
- **Roof console**: a switch row (battery, generator, fuel pump, hydraulics, avionics, pitot heat, lights), the start button, ENG OUT / LOW NR / LOW FUEL / HOVER lamps and the flight clock.
- **Controls that move**: the cyclic tilts with pitch and roll input, the collective lever at the pilot's left rises with power (its twist throttle and switches ride with it), the pedals slide with yaw.
- **Cabin**: two canopy bows sweeping from the chin to the roof, a centre chin bow, door frames and sills, a roof beam, a cabin floor under the pedals with the chin glass forward of it, seat cushions.

Every gauge is painted from the flight state (rotor speed, collective and its lag, the systems snapshot for fuel and failures). The resting head looks 0.14 rad down at the console (`userData.eyePitch`); drag, wheel and double-click look around, zoom and recentre as in the other decks. Faces repaint only when their rounded values change, at most ~15 times a second in flight; every part stays beyond the camera's 1 m near plane at every control extreme (`tests/laret-cockpit.test.js`).

## Verification

```sh
node --test tests/laret-cockpit.test.js tests/helicopter.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view; they show layout, not frame rate.
