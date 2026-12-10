# Cockpit shake: engine, runway, stall buffet, gusts and rotor beat

The cockpit view now moves the way a pilot's head does. The engine's vibration grows with power (pistons shake more than turbines, reheat more again), the runway rumbles under the wheels and grows with the roll's speed, a stall or a high angle of attack buffets the airframe, gusts bump it, a rotor beats at its own slow rate, and it all fades when the flight stands still. `src/cockpit-shake.js`, applied on top of the cockpit camera in `main.js`; **Cockpit vibration** in Settings switches it off.

Four consecutive frames in the Mira T2 just above the stall, the same crop of the panel each time, with a fixed cross so the motion shows (the headless capture steps whole frames, so each is about a tenth of a second of shake apart).

![Frame strip: stall buffet](cockpit-shake/stall-and-roll.png)

## How it works

- `shakeSources(state, type)` gives each source's amplitude (0…1): engine from the spool and the engine kind (`ENGINE_SHAKE`, doubled in reheat), runway from ground speed while grounded, buffet from the stall flag and from speed within 15% above the stall speed, gust from the flight model's `gustLift`, rotor beat from the rotor speed on rotorcraft.
- `CockpitShake.update(state, type, dt, enabled)` eases the sources in over about a tenth of a second and out over a third, then sums incommensurate sines: a fast tremor for the engine and rotor, a slow heave for buffet, runway and gusts. It returns an eye offset of at most about 3 cm and a roll of under half a degree (`SHAKE_LIMITS`), small enough never to hide the panel.
- `main.js` adds the offset in the camera's own axes and the roll about its line of sight after the head look, only in cockpit view, with the shake's clock stopped while the flight is paused; the deck stays on its rig, so the panel moves against the view exactly as the world does.

## Verification

```sh
node --test tests/cockpit-shake.test.js tests/settings.test.js
npm test && npm run test:wasm && npm run build
```

The strip is built from 1280×720 captures from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, cropped to the panel.
