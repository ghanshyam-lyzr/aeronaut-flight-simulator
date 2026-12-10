# Frost on the canopy in cold air

In cold air the canopy glass frosts: ice feathers in from the frames toward a thickness set by the cold, growing over a couple of minutes at altitude and thawing faster as you descend into warm air; a flight that starts in the cold starts frosted. The air at the glass cools with height (6.5 °C per 1,000 m from the weather's base temperature), under cloud and at night. Part of `src/cockpit-glass.js`, so every deck has it.

Mira T2 on the approach to Col de Vauclair (1,785 m) on an overcast night, before and after:

![Before: clear glass](canopy-frost/before-trainer.png)
![After: ice feathering in from the frames, the middle still clear](canopy-frost/after-trainer.png)

Vela J8, same approach, before and after:

![Before](canopy-frost/before-jet.png)
![After](canopy-frost/after-jet.png)

## How it works

- `glassTemperature({ altitude, wetness, night })` gives the air at the glass: `FROST.base` (18 °C) less 6.5 °C per 1,000 m, 6 °C under cloud and 9 °C at night. A clear day at 12,000 ft is just below freezing; a mountain strip on an overcast night is well below.
- `frostTarget(temperature)` is the thickness the cold calls for: nothing above freezing, everything at −12 °C. Each update the frost eases toward it on the flight clock, growing at about 1/120 per second (faster the colder it is) and thawing at 1/25 per second; the first update of a deck snaps to the target, so a cold start is frosted already.
- The frost is a second pane just inside the glass with a procedural texture: a rime band along every frame fading inward, branching ice feathers growing in from the edges, and scattered crystals sparser toward the clear middle; its opacity follows the frost level and it hides when clear.

## Verification

```sh
node --test tests/canopy-frost.test.js tests/cockpit-glass.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view, with the overcast preset and the time-of-day slider at 23:00.
