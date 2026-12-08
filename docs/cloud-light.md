# Sunlit clouds

Clouds were flat sprites in one tint, so from altitude they washed into the sky as pale smudges. They now take the light:

- **Grey bellies.** The underside of each cloud darkens (to 74% in clear skies, 62% at golden hour, 82% under overcast), which gives them shape and weight.
- **A sunlit side.** The side facing the sun is brighter and the far side a little darker, by how far across the view the sun lies.
- **A lining.** Looking towards the sun, the thin edges of each cloud pick up the sun's colour. It is warm at golden hour and absent under overcast.

## How it works

`lightClouds()` in `src/world.js` extends the cloud `SpriteMaterial` shader. A sprite's quad lies along the screen axes, so the sun's direction in view space tells the fragment which side of the cloud faces it. The strength of each effect comes from `CLOUD_LIGHT` per weather. All clouds share one program and three uniforms.

## Cost and quality presets

- **Performance (low):** off (`CLOUD_LIGHT` define removed); the clouds stay flat.
- **Balanced and High:** about a dozen ALU operations per cloud pixel, with no extra texture fetches, draws or passes.

## Before and after

From 2.7 km over the valley at golden hour (a debug render of the real `createWorld`), looking towards the sun:

![Before](cloud-light/before-golden-40.png)
![After: shaded bellies, clouds stand out against the bright sky](cloud-light/after-golden-40.png)

And looking away from it:

![Before](cloud-light/before-golden-200.png)
![After](cloud-light/after-golden-200.png)
