# The last three decks: the airship's bridge and the open-frame pods

Every type in the fleet now has a modelled cockpit. The **Velaro Z12** airship flies from its gondola bridge, and the open-frame **Sova U1** ultralight and **Ardea G2** autogyro from an instrument pod on a mast with the airframe's tubes around the seat. `src/airship-cockpit.js` and `src/open-cockpit.js`, dispatched from `createCockpit`.

Velaro Z12 on the approach to runway 36 at Alpine Field (clean view), before and after:

![Before: the tiltrotor's flat strip](last-decks/before-airship.png)
![After: the gondola bridge with brass dials, the rudder wheel, the elevator wheel and two engine telegraphs](last-decks/after-airship.png)

Sova U1, same approach, before and after:

![Before: a flat strip on an open frame](last-decks/before-ultralight.png)
![After: the instrument pod on its mast, the kingpost, struts, stick, throttle and pedals](last-decks/after-ultralight.png)

Ardea G2, same approach, before and after:

![Before: a flat strip](last-decks/before-gyro.png)
![After: the pod with a rotor/engine tachometer under the rotor mast](last-decks/after-gyro.png)

## The gondola bridge

- A sloping windscreen between five mullions over a sill, chin glass below it down to the deck, a cloth roof and a wooden deck; canopy glass with two wipers, and the night lighting of #362 with three post lights.
- A walnut console with a brass rail carrying cream, brass-ringed dials: airspeed, altimeter, rise/fall, a compass card, **envelope pressure** (sags with height, rises a little with power), **engines** (% rpm); bars for ballast (as a share of lift, draining with fuel burned), helium temperature, fuel and power; lamps for HOVER HOLD, HDG HOLD, MOORED and the warnings (ENGINE FAIL, LOW FUEL, PRESSURE HEIGHT above 2,500 m, CRASHED); a chart table with the valley chart and the ship's heading arrow.
- **Controls that move**: the rudder wheel at the helm turns with the helm (yaw, and roll's share of it), the elevator wheel at the left hand turns with pitch, the two engine telegraphs swing from STOP to full ahead with power. The console sits on the gondola's centreline, 0.4 m right of the helmsman.

## The open-frame pods

- A pod on a brace ahead of the seat, tilted up at the pilot, with four round gauges: airspeed with arcs to the type's limit, a two-needle altimeter, vertical speed, and the engine's tachometer (0–7,000 rpm) or, on the gyro, a rotor/engine tachometer whose rotor needle turns up with airspeed; ASSIST / GROUND lamps and the warnings, fuel and the flight clock.
- The airframe's tubes: a keel under the seat to the nose wheel fork, side struts, the ultralight's kingpost up to its fabric wing with wing struts, the gyro's mast up to its rotor pylon; a small raked windscreen (canopy glass, no wipers), two post lights.
- **Controls that move**: the stick between the knees tilts with pitch and roll, the throttle lever at the left hand slides along its slot with power, the pedals at the nose slide with yaw.

`tests/open-and-airship-cockpits.test.js` covers the readouts (including the gyro rotor, the airship's pressure, ballast and warnings), the helm, elevator and telegraph poses, the near-plane sweep at every control extreme, dispatch and phone fit, and a paint run through a real `FlightController` and `Systems`; the ultralight and gyro type tests now check the pod deck.

## Verification

```sh
node --test tests/open-and-airship-cockpits.test.js tests/ultralight.test.js tests/gyro.test.js tests/airship.test.js
npm test && npm run test:wasm && npm run build
```

Captures are 1280×720 from headless Chromium at the Performance preset with frames stepped under a virtual animation clock, in the clean HUD view.
