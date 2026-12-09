# Primary flight display

Every fixed-wing aircraft now has an airliner-style primary flight display (`src/pfd.js`, `src/pfd.css`). It opens by
itself when the autopilot engages, and **I** shows or hides it at any time; it sits bottom-left above the instrument
strip, where the mission panel steps aside for it.

- **Attitude**: sky and ground turn with the bank, with a pitch ladder every 2.5° (labelled every 10°), a bank scale
  with marks at 10–60° and an amber aircraft symbol.
- **Flight director**: magenta command bars show the bank and pitch the autopilot is commanding (`Autopilot.director`).
  Fly the aircraft symbol into the cross, or watch the autopilot do it.
- **Speed tape** (kt) and **altitude tape** (ft), each with a readout box and the autopilot's magenta speed or altitude
  bug.
- **Vertical speed** needle on a ±2,000 ft/min scale.
- **Heading strip**, with the heading or steering bug.
- **ILS**: localizer and glide-slope diamonds whenever the selected runway is ahead within 20 km, labelled with the
  runway (chartreuse while APR flies it).
- **Mode annunciator** across the top: `AP · LOC · ALT · G/S · SPD`, with armed modes in white.

This opens goal 2, Instrument flying: with the PFD, the autopilot and APR, an approach can be flown on instruments
alone. Next: an HSI with a VOR/CDI course, and cloud to fly through.

![Before](pfd/before.png)
![After](pfd/after.png)
