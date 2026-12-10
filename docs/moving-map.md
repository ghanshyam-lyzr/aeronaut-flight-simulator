# A moving map in the cockpit: terrain, airports, navaids, the tuned station and the destination

The cockpit displays now carry a real moving map of the world around the aircraft, heading-up: the terrain in topographic tints with red for terrain at or above the aircraft and yellow for terrain just below it, every airport as a runway bar turned to its heading with its ident, the VORs and NDBs with their symbols, the station NAV1 is tuned to in cyan with its selected course, and the destination with its track. `src/moving-map.js`; drawn by the glass deck's navigation display (10 NM), the dial deck's GPS (5 NM) and the fighter's situation display (10 NM).

Vela J8 on final for runway 36 at Alpine Field (clean view), before and after: the navigation display shows the valley floor as a green strip between the walls that stand above a low final, with the runway and `QAAF` ahead.

![Before: an empty compass arc](moving-map/before-jet.png)
![After: terrain, the runway and the field's ident on the navigation display](moving-map/after-jet.png)

Mira T2, same approach, before and after: the GPS unit is now a 5 NM map with the track line.

![Before: a text GPS](moving-map/before-trainer.png)
![After: the GPS map](moving-map/after-trainer.png)

## How it works

- `main.js` passes `world` (`heightAt`, the airports and the navaids) and `nav` (NAV1's snapshot: tuned ident and course) with the cockpit hook's extras.
- `MovingMap.terrainTile` samples the world's height on a grid (56 × 56 on the navigation display) into a small north-up canvas covering 2.2 × the range, and resamples only once the aircraft has moved 15% of the range, climbed 120 m, or the gear changed; `draw` rotates it to heading-up. Tones: `TERRAIN_TINTS` by height above sea level (valley green, upland olive, mountain brown, high grey, snow), overridden by `TERRAIN_ALERT`: red at or above the aircraft, yellow within 100 m below unless landing (gear down, or within 250 m of the lowest terrain in view).
- Airports in range draw as runway bars scaled to their length and turned to their heading, with the ident; VORs as hexagons, NDBs as dotted circles; the tuned station in cyan with a dashed course line through it; the destination as a magenta diamond with a dashed track from the aircraft, clamped to the display's edge when beyond range.
- `project` is the heading-up projection shared by every symbol: ahead is up, a point north of an eastbound aircraft is on its left.

## Verification

```sh
node --test tests/moving-map.test.js tests/glass-cockpit.test.js tests/trainer-cockpit.test.js tests/fighter-cockpit.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view.
