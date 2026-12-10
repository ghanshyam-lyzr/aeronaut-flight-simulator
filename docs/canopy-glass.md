# Canopy glass: smudged windscreens, sun glare and wipers

Every modelled cockpit (Mira T2 and Brenta B6, Vela J8, 737, Laret H4) now has glass in its windscreen: a pane with faint smudges, fine scratches and a vignette toward the frames, a sun glare that blooms on the glass where the pilot's line to the sun crosses it and lights the smudges up, and wiper arms that sweep in rain and park when it stops. `src/cockpit-glass.js`, attached by each deck.

Before, on final for runway 09 at Aurin Estuary at 07:36, flying into the low sun (clean view):

![Before: the sun is a small disc with nothing on the glass](canopy-glass/before-sun.png)

After, same approach: the glare blooms on the windscreen and the smudges catch the light; a cool lens ghost sits across from it.

![After: sun glare on the smudged glass](canopy-glass/after-sun.png)

Rain (the overcast preset): the wipers sweep.

![Wipers sweeping in rain](canopy-glass/after-rain.png)

The Vela J8 on the same approach:

![The Vela's raked windscreen in the morning sun](canopy-glass/after-jet.png)

## How it works

- `addCockpitGlass(root, pane, wipers)` adds a trapezoid pane (narrower at the top, following the posts), a glare quad and its ghost, and wiper pivots. The deck calls `glass.update(state, extras)` from its own update hook; `main.js` now passes `sky` (the world's time-of-day state with the sun direction), `wetness` and `time` alongside the autopilot and systems snapshots.
- The sun's world direction is turned into the airframe's frame with the flight state's quaternion; `glarePoint` intersects the eye's line toward it with the pane and returns pane coordinates, or null for a sun behind the pilot. `glareStrength` scales by the sky's `sunUp` and `night`, fades at the frame edges and dies in rain. The pane's opacity rises with the glare, so the smudges show only when the sun is on the glass.
- `wiperAngle` sweeps the arms at 0.9 Hz over 1.25 rad in rain and eases them to park in about a second when it stops.
- A deck's near-plane sweep still covers the glass: the glare quads park on the pane while hidden.

Fixed on the way: the Mira T2 deck read the cockpit hook's third argument as a repaint-everything flag, so since the extras object arrived it repainted its four canvases every frame; it now takes the extras and repaints only on changed values again.

## Verification

```sh
node --test tests/cockpit-glass.test.js tests/trainer-cockpit.test.js tests/glass-cockpit.test.js tests/laret-cockpit.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view; the before capture was taken with the branch's changes stashed so the view is identical.
