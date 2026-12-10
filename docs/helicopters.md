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

## Not yet: autorotation

A survivable autorotation, with a forward glide and a flare, needs the helicopter's vertical model reworked in both
flight engines (src/helicopter-flight.js and native/engine.cpp). Today a damping term (`v.y·0.8`) carries most of the
descent braking, so a windmilling disc cannot carry a forward glide. That is the next step of this goal.
