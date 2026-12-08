# Strale W4 radial-engine warbird

An original single-seat piston fighter added to the fleet (`warbird`), built with the shared fleet-model builder
(`src/fleet-models.js`). Every number is arcade tuning for this valley, not operating data.

## What the player sees
- A short drum cowl around a nine-cylinder radial (metal cylinder heads on a dark engine face, exhaust stubs on the
  flanks), a 3.2 m four-blade prop, a bubble canopy with a turtle deck behind it, and olive trim with a yellow cowl lip.
- Wide-track retractable main gear and a retractable tailwheel (G), and flaps in 15° stages (F).
- Free loops, rolls and inverted flight once airborne, like the Silex A3 and the jets; release the controls to hold the
  attitude, Space recovers to level flight.
- The deepest engine note in the fleet (`propVoice` pitch 0.78).
- The single-seat dial deck (airspeed, altitude, engine rpm, VSI and attitude) under an open bubble-canopy frame.

## Handling
| | |
|---|---|
| Cruise (72% power) | ~240 kt |
| Rotate (15° flaps) | ~86 kt, about 150 m of ground roll |
| Approach | ~97 kt, gear down, full flaps |
| Clean stall | ~82 kt |
| Touchdown limits | below 121 kt and 650 ft/min |
| Runway need | 400 m, any surface |

## Verification
`tests/warbird.test.js`: identity and sound, cruise plus a full loop that comes out flying, departures with gear
retraction and landing missions at Alpine Field and Verdance Meadow, the model's prop clearance, blade count,
retracting gear and disposal, and the cockpit deck. Fleet-wide tests (paint, envelope, brakes, runway needs, trim,
taps, audio) cover it as well.

![Chase camera](warbird/chase-1280.png)
![Orbit camera](warbird/orbit-1280.png)
