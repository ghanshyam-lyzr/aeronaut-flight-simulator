# Radio navigation

The world has radio aids to fly by (src/navaids.js):
- 11 VOR/DMEs
- 9 NDBs serving the small fields
- 6 ILS approaches on the runways whose straight-in finals are clear (Orvane, Serein Lakeside and Île Haute are flown visually: the ground rises through or just beyond their finals)
- 13 airway legs (A1–A2, B3–B8) between the VORs

Every name, identifier and frequency is fictional; bearings are true (the world has no variation).

- **The chart** (nav-map.js) draws them as aeronautical charts do:
  - a 5 NM compass rose round each VOR, with its name, frequency and ident in a ruled box
  - the NDBs' magenta stipple with ident and kHz
  - the ILS feathers 9 NM out along each approach, with ident, frequency and course
  - the airways with course, distance and minimum en-route altitude
- **On the ground** (navaid-scenery.js), merged into four draws:
  - each VOR a Doppler VOR: a counterpoise disc on legs ringed by 24 aerials over its hut
  - each NDB a wire between two banded masts
  - at each ILS runway, the localizer array 300 m beyond the far end and the glide-slope mast beside the touchdown zone
  - trees and houses keep off the stations' ground
- **Arithmetic** for receivers: `receive(navaid, x, z, y)` gives bearing, radial, DME slant range and, for an ILS, the localizer and glide-slope deviations. `airwayLegs()` gives each leg's MEA: 1,000 ft over the highest ground within 4 km.

| Before | After |
| --- | --- |
| ![](radio-navigation/before.png) | ![](radio-navigation/after.png) |
