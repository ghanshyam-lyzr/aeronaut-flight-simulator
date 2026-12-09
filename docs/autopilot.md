# Autopilot

Every fixed-wing aircraft now has a real autopilot with an airliner-style glareshield panel at the top of the flight
deck and a flight mode annunciator above it. Press **Z** (or the AP button) to engage: it holds the current heading
and altitude (rounded to 100 ft). Helicopters keep their hover hold.

| Mode | What it does | Panel |
| --- | --- | --- |
| HDG | Turns to and holds the selected heading at up to 25° of bank. | ‹ › 10° steps (Shift: 1°) |
| NAV | Flies direct to the selected airport's runway threshold. | The destination follows the airport selection |
| ALT | Holds the selected altitude; climbs or descends to it at up to 1,500 ft/min. | ▾ ▴ 500 ft (Shift: 100 ft) |
| V/S | Climbs or descends at the selected rate, with ALT armed: it captures the selected altitude. | ▾ ▴ 100 ft/min |
| A/T | Autothrottle: holds the selected airspeed with the throttle (any type, AP on or off). | ▾ ▴ 5 kt (Shift: 1 kt) |

The annunciator reads like an airliner's: `AP · HDG 090 · V/S +1000 · ALT · SPD 249`, with armed modes in ivory and
active ones in chartreuse.

**Taking over.** Any pitch or roll input beyond 20% disconnects the autopilot ("you have control"); a throttle input
disconnects only the autothrottle. It also drops out on the ground, in a stall and after a crash. Flight assist
(Space) and the autopilot never fly together. Restarts, aircraft changes and runway or approach starts reset it.

**How it works.** `src/autopilot.js` flies like a pilot: it reads the flight state and produces stick, rudder and
throttle inputs for `FlightController.update`, so it behaves identically on the JavaScript and WebAssembly engines
and never reaches into the flight model. Heading error becomes a bank target and then a gentle roll rate; the
vertical mode's wanted climb rate becomes a pitch attitude (with an integrator for the sink terms) and then a pitch
rate; the autothrottle steers the lever to the setting that balances the type's drag at the target speed.
`src/autopilot-panel.js` (+ `.css`) is the panel. `tests/autopilot.test.js` covers every fixed-wing type on both
engines: holding heading and altitude for 60 s, a 90° turn plus a 1,000 ft V/S climb with altitude capture and a
10 kt autothrottle change, NAV direct-to, and pilot takeover.

## APR: flying the approach

**APR** flies the selected runway's approach. The localizer is the extended centreline; the glide path is 3° to an aim
point 300 m past the threshold (`approachGeometry` in `src/autopilot.js`).

- **LOC** is active at once. It intercepts at up to 30°, easing onto the centreline as the cross-track error shrinks.
- **G/S** is armed. The vertical mode (ALT or V/S) keeps flying until the glide path comes down to meet the aircraft
  (within 8 m), then G/S captures and flies the path, with a descent rate matched to the groundspeed.
- With the autothrottle on, the selected speed becomes the type's approach speed (1.1 × its landing speed).
- At **200 ft** above the runway the autopilot and autothrottle disconnect ("Minimums · you have control") and the
  pilot lands.

**ILS needles** appear whenever the selected runway is ahead within 20 km: a localizer scale under the horizon and a
glide-slope scale beside it, with magenta diamonds that show where the beam is (fly towards the diamond). Their labels
turn chartreuse while APR is flying the approach. The annunciator shows `LOC` and `G/S`, with G/S in ivory while
armed.

From 9 km out, 600 m off the centreline on a 30° intercept and below the glide path, eight types (Mira T2, Brenta B6,
Merla D4, Vela J8, 737, Aven W280, Rava R6, Arolla F7) held altitude until the beam came down, then flew the last
4 km within 10 m of the centreline and 6 m of the glide path, handing over at 200 ft (`tests/autopilot.test.js`, both
engines).

![APR before](autopilot-approach/before.png)
![APR after](autopilot-approach/after.png)

Next: cockpit annunciators and a flight director in the modelled cockpits.

![Before](autopilot/before.png)
![After](autopilot/after.png)
