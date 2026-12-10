# The pilot's hands on the controls

Every cockpit now shows your hands: one on the yoke, stick or wheel and one on the throttle, thrust levers, collective or telegraph, riding the controls as your inputs move them, with forearms reaching in from below the view. `src/pilot-hands.js`, seated by every deck; **Pilot's hands** in Settings switches them off.

Mira T2 on final for runway 36 at Alpine Field (clean view), before and after: the left hand on the yoke's horn, the right on the throttle.

![Before: empty controls](pilot-hands/before-trainer.png)
![After: hands on the yoke and throttle](pilot-hands/after-trainer.png)

Vela J8, same approach, before and after: the left hand on the yoke, the right on the thrust levers.

![Before](pilot-hands/before-jet.png)
![After](pilot-hands/after-jet.png)

## How it works

- `makeHand` builds a low-poly hand (palm, four curled fingers, a thumb, a cuff), gloved or bare by the deck's colours (bare hands with a shirt sleeve on the light aircraft and airliners, black gloves and an olive sleeve in the fighters, navy on the airship).
- `addPilotHands(root, grips, colours)` parents each hand to the control it holds (a yoke horn, a stick grip, a throttle knob, a thrust lever, the collective's twist grip, the rudder wheel's rim), so it moves with that control's pose; each forearm is a child of the deck laid every update from a fixed elbow point, just past the camera's near plane and below the view's lower edge, to the hand's current position, so the arm always reaches the hand whatever the control is doing.
- `extras.hands` (from `settings.pilotHands`) hides them; the forearms park at the elbow until the first update, so the decks' near-plane sweeps hold.

## Verification

```sh
node --test tests/pilot-hands.test.js tests/settings.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view.
