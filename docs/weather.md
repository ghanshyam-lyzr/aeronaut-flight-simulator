# Weather you feel

The air in Aeronaut used to be one uniform wind with gusts. Now it has structure you can feel, see on a variometer
and use. This is `src/atmosphere.js`.

![A 737 in a thermal under a cumulus: the variometer shows THERMAL +2.4 m/s, and the ND marks the thermals ahead](weather/after.png)

## What is in the air

| Air | Where | What you feel |
| --- | --- | --- |
| **Thermals** | under every cumulus (2.6 m/s) and towering cumulus (4.2 m/s), from 120 m above the ground up to the cloud base | a climb of up to ~4 m/s in the core and a ring of sink around it; full strength in clear weather, half at golden hour, none under overcast |
| **Ridge lift** | on a windward slope, below about 600 m above it | the wind pushed up the slope: a climb that grows with the wind and the slope |
| **Rotor** | in the lee of a ridge, below its crest, in more than 6 m/s of wind | sink and strong turbulence |
| **Mountain waves** | in the lee of a ridge, above its crest, for kilometres downwind | smooth bands of lift and sink whose wavelength grows with the wind |
| **Low-level turbulence** | below about 450 m above the ground in a strong wind | bumps that grow with the wind |
| **Wind shear** | the last 150 m above the ground | the wind falls to 55% of its strength at the surface, so descending out of a headwind on final costs airspeed |

## Seeing it

- **Variometer:** a pill under the autopilot strip shows the air mass's climb or sink on a ±5 m/s bar. It names the air
  (*Thermal*, *Ridge lift*, *Mountain wave*, *Rotor*, *Sink*, *Wind shear*) and how rough it is (*Smooth*,
  *Light*, *Moderate* or *Severe turbulence*).
- **Navigation display:** each thermal is a green ring the size of its core, with its strength (`↑2.6`). The corner shows
  the air you are in (`THERMAL +2.4 m/s`).

## Seeing the air in the world

![The Sylph S15 released on a soaring start: the thermal ahead rises as a shimmering column of air from the lake to its cumulus](soaring/after.png)

- **Raptors** circle in every thermal, three to a thermal at staggered heights, as they do over sunny slopes. They
  show where the lift is in any aircraft.
- **Thermal columns:** in a sailplane (the Sylph S15 and the Varen G18 motorglider), each thermal within about 11 km
  shows as a faint, shimmering column of rising air. It runs from the ground to its cloud's base, is as wide as the
  core, and moves faster the stronger the thermal. These are the "thermal helpers" of gliding simulators. **U** shows
  or hides them in any aircraft.
- **Soaring start:** `?start=soaring` (or `aeronaut.soaringStart()`) puts you in the Sylph S15, released 650 m above
  the ground about a kilometre from the nearest thermal and heading for it. Fly into the column, watch the variometer
  turn green, and circle in the lift.

## Microbursts and the windshear warning

![A 737 flying into a microburst: WINDSHEAR on the PFD with the 15° pitch cue, a red variometer and the grey rain shaft ahead](windshear/after.png)

- A **microburst** is a downdraft under a storm cell (8 m/s in its core) that spreads out along the ground (16 m/s at
  its 900 m radius, fading above 700 m). An aircraft flying through it at low level first meets a headwind, so its
  airspeed rises. Then it meets the downdraft, and then a tailwind that takes the airspeed away: the classic accident
  on approach. In the test, a 737 on autopilot gains 4 m/s and then falls more than 6 m/s below where it started,
  sinking at 1,100 ft/min.
- **Windshear warning:** below 1,500 ft, when the smoothed F-factor (the tailwind's growth over g, plus the downdraft
  over the airspeed) passes 0.105, the PFD opens by itself. It flashes a red **WINDSHEAR**, draws a magenta pitch cue at
  15° with `TOGA · PITCH 15°`, and the variometer pill turns red. The warning holds for 5 s after the shear eases. It
  does not fire in a thermal, a ridge or high above a burst (tested).
- **You can see it:** a dark storm cloud sits over a grey rain shaft whose streaks fall, in any aircraft.
- **Windshear start:** `?start=windshear` (or `aeronaut.windshearStart()`) flies the air start toward the field with a
  microburst on the path ahead. `aeronaut.addMicroburst({ x, z, radius, outflow, down })` places one anywhere.

## How it works

Between physics updates, the atmosphere writes into the flight state the way the wind's own gusts do:

- vertical air feeds `gustLift` (a steady lift of *w* settles at *w*, with the model's 1.5 s lag);
- shear changes airspeed by the change in headwind as the height changes (turning changes nothing);
- turbulence kicks the roll and pitch rates.

All of these fields cross the WASM bridge, so the native and JS engines fly the same air and the flight model is
untouched.

Still air changes nothing (tested). `?air=off` turns it off. From script: `aeronaut.getAir()`,
`aeronaut.setAir(false)`, `aeronaut.thermals()`, `aeronaut.setThermals(true | false | null)` and
`aeronaut.getThermalView()`.

![Before: the same spot without the atmosphere](weather/before.png)
