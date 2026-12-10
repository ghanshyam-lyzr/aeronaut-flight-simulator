# The flight deck and the helicopter cabin

Run 16 furnished the light-aircraft cabins; the airliners' flight decks and the rotorcraft cabins were still open air behind the panel. `src/cabin-interior.js` now has two more styles.

**Flight deck** (every glass deck: Vela J8, 737 and the other airliners): grey sidewalls with the sliding side windows in their chrome rails, posts and roller shades; the tiller on the captain's sidewall and a chart clip on the first officer's; circuit-breaker panels on the aft sidewalls; both crew seats in sheepskin on their rails with armrests, headrests and belts; the aft pedestal with the radio stack; the folded jump seat; the flight deck door with its peephole and handle in the rear bulkhead; a carpet floor and a headliner with two dome lights.

**Rotorcraft** (Laret H4 and the other helicopters): doors with their windows, handles and armrests, rear quarter windows and posts, both seats, the bench behind, the firewall bulkhead with a fire extinguisher, a carpet floor and the headliner.

737 on final at QAAF, looking right and down, before and after:

![Before: the lake through the flight deck](flight-deck-cabins/before-right.png)
![After: the first officer's seat, breaker panel, carpet and the flight deck door](flight-deck-cabins/after-right.png)

Looking left from the captain's seat, before and after: the sliding window, its rails and the tiller.

![Before](flight-deck-cabins/before-left.png)
![After](flight-deck-cabins/after-left.png)

Laret H4 at QAAF, looking left, before and after: the door and its window.

![Before](flight-deck-cabins/before-heli.png)
![After](flight-deck-cabins/after-heli.png)

## How it fits

- The glass decks now carry an empty exterior group (nothing of a jet shows from its seat) purely as the host of their cabin; the rig attaches it beside the deck as for the other decks.
- Cabin walls sit at the deck's posts, or far enough out that the near wall keeps clear of an eye set off the centreline (the widebody's captain sits 0.85 m left of centre). `pruneNearEye` removes any part that would come within `CABIN.minEye` of the eye, which is how the pilot's own seat back vanishes on the decks whose eye sits between the seats.
- The near plane is a plane, not a sphere: a wall 1.15 m away is still cut along a diagonal when the head turns toward it, so the flight deck's upper sidewall only runs behind the window and nothing solid sits above it.

## Verification

```sh
node --test tests/cabin-interior.test.js tests/cockpit-exterior.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view, at QAAF at 14:00 in clear weather; head turned with a drag.
