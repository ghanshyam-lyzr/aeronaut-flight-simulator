# Les Mille Lacs

The north-east corner, once solid ranges of 3,000–4,800 m, is now a lowland scoured by the ice north of
Lac Long. It holds dozens of lakes between low knolls, ringed by the high walls and joined to Lac Long by
the Pas des Lacs, a carved water channel (`SHAPES.lakes` in src/regions.js; `outerHeight` and its GLSL twin
in src/terrain.js; the `pas-des-lacs` outer route).

- **Ground**: the lake noise is stretched along the way the ice flowed (`flow`). Below `water` the ground dips
  under the lake level, down to `floor`. Above it, the knolls rise `relief` metres per unit of noise, with
  smoothed rock bumps of up to twenty metres on the higher ground.
- **Aérodrome des Mille Lacs** (QAML, kind `lakeland`): a 1,100 m paved bush strip along a ridge at 94 m,
  with lakes off both ends, red log cabins and a timber hangar.
- **Places**: Lac Profond, Lac des Pins, Roc Poli, the village of Saint-Ours-des-Lacs and the Pas des Lacs.

| Before | After |
| --- | --- |
| ![](mille-lacs/before.png) | ![](mille-lacs/after.png) |
