# Ardea G2 tandem autogyro

An original two-seat gyroplane added to the fleet (`gyro`). Every number is arcade tuning for this valley, not operating data.

## What the player sees
- **Airframe:** streamlined terracotta pod with two open tandem seats and windscreens, a tall mast carrying a two-blade
  8.4 m rotor, a three-blade pusher prop behind the seats, a keel running under the prop disc to a tall fin with a
  moving rudder and a stabiliser with endplate rudders, and fixed tricycle wheels with spats.
- **Free rotor:** the rotor is never driven by the engine in flight. Its speed eases towards an autorotation speed set
  by airspeed (about 220 rpm plus 5.5 rpm per m/s, at most 420 rpm); on the ground the pre-rotator and the roll spin it up.
  The rotor head tilts aft when you pitch up and sideways when you roll, so the controls are visible from the chase and orbit cameras.
- **Cockpit board:** airspeed, altitude, VSI, rotor rpm and engine power on desktop; rotor and engine on phones.
- **Paint:** body, accent (frame and fin) and stripe roles follow the Paint Hangar; blades, tips, glass and metal are protected.

## Handling
| | |
|---|---|
| Cruise (72% power) | ~69 kt |
| Rotate | ~29 kt, about 76 m of ground roll |
| Approach | ~51 kt, no flaps, fixed gear |
| Minimum flying speed | ~23 kt (lower than any wing in the fleet) |
| Touchdown limits | below 62 kt and 550 ft/min |
| Runway need | 200 m, any surface: the shortest of every fixed-wing type |

## Verification
`tests/gyro.test.js` flies departures, climbs, approaches and full stops in both directions at Alpine Field,
Verdance Meadow and Brume Col, a slow-flight stall and recovery, brief taps at 10-120 Hz, the model's rotor, prop,
wheels, tilting head, rudders, paint and disposal, and the cockpit board's layouts.

![Orbit camera](gyro/orbit-1280.png)
![Cockpit board](gyro/cockpit-1280.png)
