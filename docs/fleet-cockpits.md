# A modelled cockpit for every aircraft

Every fixed-wing and rotorcraft type now flies from one of the three modelled decks, in place of its flat strip or painted panel. `createCockpit` in `src/aircraft.js` routes each type:

- **Dial deck** (`src/trainer-cockpit.js`): Mira T2, Brenta B6, Veyra U9, Merla D4, Cervin P6, Neris P2, Rava R6, Varen G18, Sylph S15, Strale W4, Silex A3, Alcyon T5, Alba B2.
- **Glass deck** (`src/glass-cockpit.js`): Vela J8, Boeing 737-800, Sarine C24, Orsino R70, Aven W280, Valnera Q100, Montis C90.
- **Bubble-cabin rotorcraft deck** (`src/laret-cockpit.js`): Laret H4, Lodra H20, Sorna H8, Corvara V2.

The Sova U1 and Ardea G2 open-frame machines and the Arolla F7 and Taris F12 fighters keep their own decks. The old shared strip deck (`src/fleet-cockpit.js`) is gone.

Merla D4 twin, on final for runway 36 at Alpine Field (clean view), before and after:

![Before: the shared strip of readouts](fleet-cockpits/before-twin.png)
![After: the dial deck with two throttles, a dual tachometer and a gear lever](fleet-cockpits/after-twin.png)

Orsino R70 regional jet, same approach, before and after:

![Before: the shared strip](fleet-cockpits/before-regional.png)
![After: the five-display glass deck laid out from the captain's seat](fleet-cockpits/after-regional.png)

The Strale W4 under its bubble hoop, and the Lodra H20 from the rotorcraft deck:

![Strale W4: the single-seat dial deck under a canopy hoop](fleet-cockpits/after-warbird.png)
![Lodra H20: the bubble-cabin console centred on the airframe](fleet-cockpits/after-tandem.png)

## What each deck does per type

- **Dial deck**: the cabin style follows the type (`TRAINER_STYLES`): a high wing's door posts, roof beam, struts and wing root; a low wing's posts and roof; or a single-seat bubble with one canopy hoop, low sills and a raked canopy pane, no wipers. The airspeed arcs scale to the type's limit, stall and reference speeds. Twins (`TWIN_ENGINE_TYPES`) get two throttles, two mixtures and a dual-needle tachometer. Retractable types get a gear lever that drops with the gear and a GEAR DOWN lamp; types without flaps lose the flap lever and show NO FLAPS. The panel is centred on the airframe from the type's eye point, so a left-seat type's gauges sit a little right of straight ahead.
- **Glass deck**: `glassLayout(id)` gives any jet its layout from its eye point: the four-display Vela layout for types seated near the centreline, the five-display 737 layout with a centre post for wide decks, each centred on the airframe.
- **Rotorcraft deck**: the console, cyclic, collective, pedals and bows are centred on the airframe for the two-seat helicopters.

Every deck keeps the canopy glass, sun glare and wipers of #339 and the look-around of #277. `tests/fleet-decks.test.js` builds every routed type, sweeps it past the camera's 1 m near plane at both control extremes, and checks each type's style, throttles, levers and centring.

## Verification

```sh
node --test tests/fleet-decks.test.js tests/twin.test.js tests/warbird.test.js tests/tiltrotor.test.js tests/transport.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view.
