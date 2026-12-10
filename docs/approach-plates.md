# Approach plates

Every ILS in src/navaids.js has an approach plate (src/approach-plate.js), worked out from the world
itself and drawn like a paper approach chart. They open from the navigation chart's "Approach plates"
list or with J in flight.

- **Header**:
  - the field, its ident and elevation
  - ILS RWY, course and glide slope
  - boxes for the localizer ident and frequency, the final approach course, the FAF altitude, DA(H) and the 10 NM MSA
  - the missed approach: climb straight ahead, then turn to the nearest VOR and hold
- **Plan view** (north up, 13 NM across):
  - terrain tinted by height over the field, and water
  - the highest spot heights
  - the runway, the localizer course with its arrow and figures, and the feather
  - the FAF (Maltese cross) and IAF (triangle) with DME and altitude
  - the VORs and NDBs nearby, and the missed approach arrow
- **Profile**: the real ground under the centreline; the level or gentle intermediate segment from the IAF; the
  3° glide path from the FAF to the threshold; DA; the missed approach climb; DME ticks.
- **Tables**: the altitude at each DME on the path, and the descent rate for each groundspeed.

How a procedure is worked out (`plateData`):
- The FAF is where the 3° path is 1,500 ft over the threshold, rounded up to the hundred feet.
- The IAF is up to 10 NM out, but in closer wherever a longer segment would need a descent steeper than 400 ft/NM. Its altitude clears the ground within 0.3 NM of the track by 1,000 ft.
- The MSA clears everything within 10 NM by 1,000 ft.
- DA is 200 ft over the touchdown zone.
- Only runways whose final clears the ground get an ILS. Orvane 14 and 32, Serein 16 and Île Haute 11 were dropped: the ground rises through their glide paths or just beyond their FAFs.

| Before | After |
| --- | --- |
| ![](approach-plates/before.png) | ![](approach-plates/after.png) |

![Alpine Field ILS 36](approach-plates/alpine-ils-36.png)
