# Your own aircraft, seen from the seat

Until now the cockpit view hid the whole airframe: through the windows there was only the world, no nose, no propeller, no wing beside you. `src/cockpit-exterior.js` builds what a pilot sees of their own aircraft from the eye point, fitted to each deck's cabin, and the rig carries it beside the deck.

Mira T2 on final at QAAF, before and after: the cowling top and the propeller's disc above the glareshield.

![Before: only the valley](own-aircraft-from-the-seat/before-trainer-ahead.png)
![After: the cowl and the prop arc ahead](own-aircraft-from-the-seat/after-trainer-ahead.png)

Looking out of the left window, before and after: the wing's underside with its strut, flap and aileron.

![Before: a black wing root and empty sky](own-aircraft-from-the-seat/before-trainer-left.png)
![After: the wing, strut and surfaces](own-aircraft-from-the-seat/after-trainer-left.png)

The fighter looks down a long grey nose with its radome and pitot boom; the Laret H4's rotor disc blurs overhead through the roof glass.

![Fighter: the nose below the HUD](own-aircraft-from-the-seat/after-fighter.png)
![Helicopter: the rotor overhead](own-aircraft-from-the-seat/after-heli-up.png)

## What each deck shows

- **Dial decks** (Mira T2 and the other light aircraft): a cowling ahead sloping to the spinner, a two-blade propeller that turns at idle and blurs into a translucent disc at power (the `prop disc`), and the wing: on the roof for the high-wing cabins with struts down to the sills, below the sill for the low-wing cabins, at shoulder height beside a bubble canopy. The twins carry a nacelle and a propeller on each wing. Gliders and the jet trainer have a nose and a wing but no propeller.
- **Wing surfaces move**: the ailerons deflect with the roll input (right aileron up rolling right), the flaps drop with the flap setting (15° a step).
- **Fighters**: the nose, radome, pitot boom and chine below the HUD; the wing roots and intakes over the shoulder.
- **Rotorcraft**: the rotor mast, hub and three blades overhead that blur into a disc at rotor speed, with skids and the chin fairing below the chin windows.
- **Trike and gyro**: the hang-glider wing on its kingpost overhead, or the rotor; a pusher propeller behind the seat.
- **Airship**: the envelope's underside filling the sky above the gondola, with the suspension struts.
- The airliners' flight decks show nothing of their aircraft: from the seat of a jet you see none of it, which is right.

## How it fits

- The exterior is rig-local like the decks (the eye at the origin, −z ahead) but the deck stores it as `userData.exterior` and `main.js` adds its group beside the deck on the cockpit rig, not inside it: a wing alongside the pilot runs past the eye's plane, which the decks' near-plane sweep forbids inside a deck. Every part stays more than a metre from the eye (`nearestPoint`), so the 1 m near plane never cuts it.
- The deck's update calls `exterior.update(state, inputs)`: propeller spin follows the throttle (idle to full, winding down when the engine stops, starting at speed when the deck is created with the engine running), rotor spin follows `rotorSpeed`, surfaces follow `inputs.roll` and `state.flaps`.

## Verification

```sh
node --test tests/cockpit-exterior.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view, on final at QAAF at 14:00 in clear weather.
