# Landing in cloud: the IMC approach

Instrument weather arrives: an **overcast deck** over the selected field (`src/imc.js`, `src/imc-layer.js`), with its
base 400 ft and its tops 3,300 ft above the runway.

- **Above it**, a sunlit undercast stretches to the horizon and the peaks pierce it.
- **Inside it**, a whiteout veil hides the world. Only the PFD, the navigation display and the autopilot tell you
  where you are. The veil covers the 3D view only: every HUD layer stays crisp on top.
- **Below the base**, a grey ceiling hangs over the field, and you break out with the runway ahead.

**Start it**: `?start=imc`, or `aeronaut.imcApproach()` (also `aeronaut.imcApproach('alpine-field', '36')`). You start
20 km out on the selected runway's localizer and glide path, just above the tops, with gear down, a notch of flaps,
and the autopilot, autothrottle and APR engaged. The autopilot flies the ILS down through the cloud. You break out at
about 400 ft on the centreline, the PFD calls MINIMUMS at 200 ft and the autopilot hands over to you to land.
`aeronaut.setImc(true)` puts the overcast over the selected field at any time.

It is its own scene group and DOM layer: the shared volumetric clouds and the valley haze are unchanged.
`tests/imc.test.js` flies the approach for the 737, the Mira T2 and the Vela J8 on both engines: each starts above the
tops, spends more than a minute in cloud, breaks out on the centreline more than 1.5 km out, and hands over at
minimums.

![Before: clear air](imc-approach/before.png)
![After: the same moment inside the overcast](imc-approach/after.png)
![The IMC approach start, above the deck](imc-approach/above-the-deck.png)
