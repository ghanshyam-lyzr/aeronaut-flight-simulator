# Merla D4 light piston twin

An original six-seat touring twin added to the fleet (`twin`), built with the shared fleet-model builder
(`src/fleet-models.js`). Every number is arcade tuning for this valley, not operating data.

## What the player sees
- A low tapered wing with two slim engine nacelles (the new `nacelle` design option; the Sarine C24 keeps its own),
  counter-rotating three-blade props, cabin windows, burgundy trim, and retractable tricycle gear (G) and flaps (F).
- A fuller, slightly lower prop note than the singles (`propVoice` pitch 0.92).
- The twin-prop flight deck: airspeed, altitude, heading, attitude, both props, flaps and gear.

## Handling
| | |
|---|---|
| Cruise (72% power) | ~189 kt |
| Rotate (15° flaps) | ~74 kt, about 145 m of ground roll |
| Approach | ~87 kt, gear down, full flaps |
| Clean stall | ~70 kt |
| Touchdown limits | below 113 kt and 630 ft/min |
| Runway need | 400 m, any surface; taxi turn rate 0.45 rad/s |

## Verification
`tests/twin.test.js`: identity and voice, steady cruise, departures with gear retraction and landing missions on the
reciprocal runways at Alpine Field and Verdance Meadow, prop clearance and counter-rotation, the Sarine C24's
unchanged nacelles, and the flight deck. Fleet-wide tests (paint, envelope, brakes, ground steering, runway needs,
taps, audio) cover it as well.

![Chase camera](twin/chase-1280.png)
![Orbit camera](twin/orbit-1280.png)
