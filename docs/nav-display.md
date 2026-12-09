# Navigation display

Under the primary flight display (`docs/pfd.md`) sits an airliner-style **navigation display** in arc mode
(`src/nd.js`), in the same bezel: open both with **I**, or by engaging the autopilot.

- **Compass arc** ±45° around the heading, labelled every 30°, with a half-range ring and the amber aircraft symbol.
- **Range** picks itself (5, 10, 20 or 40 NM) to keep the destination or runway on the arc.
- **The selected runway** is drawn to scale, with its extended centreline dashed out to 10 NM.
- **Course pointer and CDI**: on the approach, a magenta course pointer along the runway heading, with the deviation
  bar displaced by the localizer deviation (dots at 1 and 2). Steer towards the bar.
- **Airfields** within range as cyan symbols with their idents; the destination in magenta, with its bearing and
  distance in the corner.
- **Autopilot heading bug** on the arc, and a track line ahead.
- **GS / TAS** and **wind** (from and speed) in the top-left corner.

The PFD gains a big amber **MINIMUMS** callout once an approach descends below 200 ft above the runway.

While the displays are open, the autopilot strip moves right beside the map tools. Its mode annunciator and the
centre-screen ILS scales step aside, because the PFD carries both.

![Before](nav-display/before.png)
![After](nav-display/after.png)
