# A cabin to sit in

The light-aircraft decks modelled the panel, the controls and the window posts; beyond them the cabin was empty. Look right in the Mira T2 and you saw the lake where the floor should be. `src/cabin-interior.js` builds the rest of the cabin for every dial deck: door skins with armrests, chrome handles and map pockets, the side windows in their frames with the rear posts and the top rail, the rear bench with its belts and buckles, the rear bulkhead, a headliner with a dome light, a carpet floor, the pilot's seat cushion and the empty right seat with its headrest, belt and rails. The single-seat bubbles get a tub instead: sidewalls, floor, a rollover hoop and a headrest behind the seat. On the panel: labels under the rocker switches, the registration plate, a red seat-belts placard, the engine and speed limits card, and screws along the edges.

Mira T2 on final at QAAF, looking right and down, before and after:

![Before: the lake where the floor should be](cabin-interior/before-right.png)
![After: carpet, the empty right seat, the door with its armrest, handle and pocket](cabin-interior/after-right.png)

Looking left, before and after: the side window in its frame, the armrest and the door under the wing.

![Before](cabin-interior/before-left.png)
![After](cabin-interior/after-left.png)

Ahead, before and after: placards and screws on the panel.

![Before](cabin-interior/before-ahead.png)
![After](cabin-interior/after-ahead.png)

## How it fits

- Parts beside and behind the eye go into the deck's exterior group (`userData.exterior.group`, which the rig carries beside the deck); every one keeps more than `CABIN.minEye` from the eye so the 1 m near plane never cuts it. The placards and screws go into the panel group ahead.
- Materials are procedural: a fine noise texture tints the trim, the carpet and the seat fabric; placards are canvas textures (`placardTexture`), the switch labels a strip with one label centred under each rocker (`ROCKER_LABELS`).

## Verification

```sh
node --test tests/cabin-interior.test.js tests/cockpit-exterior.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view, on final at QAAF at 14:00 in clear weather; head turned with a drag.
