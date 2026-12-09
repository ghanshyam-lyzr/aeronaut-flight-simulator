# Boeing 737-800 glass flight deck

Cockpit view (C) in the **Boeing 737-800** now uses the same glass flight deck module as the Vela J8 (`src/glass-cockpit.js`, see [vela-glass-cockpit.md](vela-glass-cockpit.md)), laid out for the 737: the camera sits in the captain's seat, 0.65 m left of the centreline, so the deck sits to the right of it with the captain's PFD a little left of straight ahead, the ND dead ahead, and the centre windshield post, upper display and pedestal on the centreline. It replaces the one-time painted strip of round dials.

Before, on final for runway 36 at Alpine Field (clean view):

![Before: a painted strip of static dials](737-glass-cockpit/before.png)

After, same approach:

![After: five displays, the mode control panel, centre post and two yokes](737-glass-cockpit/after.png)

Drag up to look at the overhead panel, which has three rows on the 737 (electrical, fuel, anti-ice, lights, air, ignition, hydraulics, pressurisation, window heat):

![The 737 overhead panel](737-glass-cockpit/after-overhead.png)

## What differs from the Vela

`GLASS_LAYOUTS.airliner` in `src/glass-cockpit.js`:

- **Five displays** of 0.56 × 0.5 m: captain's PFD and ND, the centre engine display, and the first officer's ND and PFD, which reuse the captain's textures (one paint each). The standby horizon sits under the captain's ND.
- **Two-piece windshield** with a centre post; wider posts, glareshield, panel and mode control panel; a wider, deeper overhead with three rows of switches.
- **Yokes** straight ahead of each seat (±0.65 m from the centreline), pedals under them; the gear lever right of the centre display.
- The airspeed tape's stall band, Vref bug and barber pole use the 737's own numbers (stall 128 kt, Vref 140 kt).

Everything else (what the displays show, the controls that move, the look-around and the repaint caching) is the Vela deck's. Every part stays beyond the camera's 1 m near plane at every control extreme for both layouts (`tests/glass-cockpit.test.js`).

## Verification

```sh
node --test tests/glass-cockpit.test.js tests/airliner.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view; they show layout, not frame rate.
