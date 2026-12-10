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

## How it works

Between physics updates, the atmosphere writes into the flight state the way the wind's own gusts do:

- vertical air feeds `gustLift` (a steady lift of *w* settles at *w*, with the model's 1.5 s lag);
- shear changes airspeed by the change in headwind as the height changes (turning changes nothing);
- turbulence kicks the roll and pitch rates.

All of these fields cross the WASM bridge, so the native and JS engines fly the same air and the flight model is
untouched.

Still air changes nothing (tested). `?air=off` turns it off. From script: `aeronaut.getAir()`,
`aeronaut.setAir(false)` and `aeronaut.thermals()`.

![Before: the same spot without the atmosphere](weather/before.png)
