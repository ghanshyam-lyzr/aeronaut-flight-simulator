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

Next: APR (fly the selected runway's localizer and 3° glideslope) and cockpit annunciators.

![Before](autopilot/before.png)
![After](autopilot/after.png)
