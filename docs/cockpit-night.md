# Cockpits at night: post lights, a flood on the panel and backlit instruments

After dark every modelled cockpit (dial, glass, rotorcraft and fighter decks) now lights itself: post-light bulbs come on along the glareshield, their warm flood falls on the panel and the controls, and the instruments and screens dim from daytime brightness to a backlit glow. `src/cockpit-lighting.js`, attached by each deck and driven by the sky's `night` (0 by day, 1 after dusk) that main.js passes with the cockpit hook's extras.

Vela J8 on final for runway 36 at Alpine Field at 22:00 (clean view), before and after:

![Before: a black panel and screens at daytime brightness](cockpit-night/before-jet.png)
![After: the panel flood-lit, the displays dimmed to a glow, post lights on the glareshield](cockpit-night/after-jet.png)

Mira T2, same approach, before and after:

![Before: black panel, daytime-bright gauges](cockpit-night/before-trainer.png)
![After: warm flood on the panel and yoke, the gauges backlit](cockpit-night/after-trainer.png)

## How it works

- `addCockpitLighting(root, { posts })` collects the deck's materials on its first update: panel, pedestal, levers, yokes and sticks (every standard material without an emissive of its own, except the cabin's frames, roof and floor, which are beyond the post lights' throw) take a warm emissive flood scaled by the night; canvas screens (normal-blended basic materials with a map) are dimmed to 55% and warmed. Annunciator lamps keep their own light, the fighter's additive HUD symbology keeps its brightness, and the canopy pane and sun glare are left alone.
- `posts` are rig-local bulb positions: small spheres whose emissive follows the night. Each deck places them along its glareshield (four on the dial and glass decks, two on the rotorcraft and fighter decks).
- No scene light is added, so the world's shaders and the Performance preset are untouched; the update is a no-op while the night level is unchanged.

## Verification

```sh
node --test tests/cockpit-lighting.test.js tests/fleet-decks.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view, with the time-of-day slider at 22:00.
