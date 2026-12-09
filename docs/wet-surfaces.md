# Wet pavement

Under an overcast sky, with rain falling from the clouds (see rain-shafts.md), the runways, aprons, their markings, the roads and the bridges now look rain-soaked. They darken (38% at full wetness) and take a sheen of the grey sky, which grows towards grazing angles. So a runway stretching ahead shines pale while the tarmac under the aircraft is just dark and wet. Clear skies and golden hour stay dry and look exactly as before.

## How it works

`src/wet-surfaces.js` extends the pavement's standard materials just before their final colour. It computes a Fresnel term from the surface normal and the view direction (`wetSheen()`: 4% straight down, rising to 65% at grazing), darkens the lit colour by the wetness, and blends towards the sky colour. The sky colour is the scene's haze colour, so it follows the weather. One shared `wetness` uniform is set from `WETNESS` per weather (overcast 1, otherwise 0).

## Cost and quality presets

- **Performance (low):** compiled out (no `WET_SURFACE` define).
- **Balanced and High:** a dozen ALU operations per pavement pixel, with no texture fetches, draws or passes added (191 calls before and after on the runway start).

## Before and after

Lined up on Alpine Field's runway 36 under overcast. Before:

![Before](wet-surfaces/before-overcast.png)

After: dark, wet tarmac that mirrors the grey sky ahead.

![After](wet-surfaces/after-overcast.png)

Clear weather is unchanged:

![Clear, dry](wet-surfaces/after-clear.png)
