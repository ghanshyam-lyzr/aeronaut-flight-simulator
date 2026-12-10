# Helicopter handling

## The helicopter flight display

Rotorcraft had no flight display: the PFD is built for fixed-wing flying. Now every rotorcraft (Laret H4, the medium
and tandem transports, the tiltrotor) opens with a **helicopter flight display** in the same bezel. **I** toggles it.
This is `src/hover-display.js`, with its logic in `src/hover-regimes.js`.

![The Laret H4 settling with power: VRS and ROTOR LOW annunciated, the drift vector, radar altitude, torque and NR](hover-display/after.png)

- **Annunciators** for the rotor's own regimes, which the flight model already computes:
  - **VRS** (flashing red): settling with power, slow, into your own downwash (`vortexRingLoss`);
  - **ETL** (green): through translational lift (`translationalShare`);
  - **ROTOR LOW**, **ENG OUT**, and **HOVER HOLD** or **MANUAL**.
- **Hover display:** the drift over the ground as a vector from the centre, in the cabin's frame. Forward is up and
  right is right, with a 10 kt ring. Hold the dot in the centre to hover over a spot.
- **Attitude ball**, **radar altitude** (ft above the ground), and vertical speed, which turns red in VRS.
- **Torque** (100% = the hover collective; red line at 115%) and **rotor RPM** (green 95–105%; red below 90% and above
  110%).

## Autorotation

![The Laret H4 a second after its engine quits: ENG OUT, the collective still up and the rotor already sagging to 93%](autorotation/after.png)

An engine failure in a rotorcraft no longer slams the collective down for you, and the rotor is no longer governed.
Rotor RPM is now the pilot's energy (`state.engineOut`, src/helicopter-flight.js and native/engine.cpp):

- The **air flowing up through the disc** drives the rotor: the descent, plus the fresh air of forward flight.
  **Blade pitch (the collective) spends it.** Hold the collective up and the RPM bleeds away until the rotor can no
  longer carry you. Lower it and the rotor windmills in the green.
- The windmilling disc **lifts along its own axis** from that air, so it can carry a forward glide. Collective down
  and nose down give about 45 kt at 1,900–2,200 fpm, rotor at 100–110%.
- **The landing:** a cyclic **flare** at about 120 ft (nose up: more air through the disc, more RPM, and the descent and
  speed come off), then **level and cushion** with the collective at about 50 ft, trading RPM for lift. Too early
  spends the RPM before the ground; too late hits hard. A scripted pilot lands the H4 with a 35 m flare and a 15 m
  cushion, and crashes with no cushion, an early one, or the collective held up (tested on both engines). The
  medium transport needs its own heights, and the heavy tandem is the hardest of all.
- On a rotorcraft, the systems card's checklist becomes the autorotation checklist: collective down, rotor in the
  green, 45 kt, flare, cushion. The helicopter flight display shows ENG OUT, NR and ROTOR LOW.
- `?start=autorotation` (or `aeronaut.autorotationStart()`): the H4 at 1,500 ft and 50 kt when the engine quits.

With the engine running, nothing changes: the governed rotor and the vertical model are as before (the helicopter
evidence tests are unchanged).
