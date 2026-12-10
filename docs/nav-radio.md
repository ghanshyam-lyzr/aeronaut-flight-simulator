# NAV1 radio

A NAV1 receiver for the radio aids of src/navaids.js (src/nav-radio.js, styled by nav-radio.css). The
instrument is a small HSI at the bottom left of the HUD:
- the compass card turning with the heading
- for a VOR, the course pointer and its deviation bar (full scale 10°) with a TO/FROM flag; the course starts as the bearing to the station when it is tuned
- for an ILS, the localizer (full scale 2.5°) and a glide-slope diamond (full scale 0.7°), good only ahead of the threshold within 35° of the course
- for an NDB, a bearing needle
- beneath: the ident, frequency, course and DME, with a red flag when the signal is lost

Reception: VORs 80 NM, NDBs 45 NM, ILS 25 NM.

- **K** steps through the stations in range, nearest first, then off.
- Each approach plate has **Fly this approach** and **Fly it in cloud**. Both start at the plate's FAF, on the localizer at the FAF altitude, with NAV1 on the ILS. The cloud version uses the IMC approach's deck, down to minimums.
- `window.aeronaut.getNavRadio()`, `tuneNav(ident)` and `cycleNav()` for tests and tools.

| Before | After |
| --- | --- |
| ![](nav-radio/before.png) | ![](nav-radio/after.png) |

![From the FAF](nav-radio/from-the-faf.png)
