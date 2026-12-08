# Runway light glow

Lit fields' edge lights were half-metre spheres, invisible beyond a few hundred metres. Each now has a soft warm halo, and each runway end has a row of green threshold lights. From several kilometres out a lit runway reads as two dotted lines converging on a green bar, and on final it is outlined in light. They glow most in the low light of golden hour (0.8) and under overcast (0.75), and faintly at clear midday (0.35).

## How it works

`src/runway-glow.js` builds one `THREE.Points` draw per lit field from the edge-light positions in `src/world.js`, plus threshold rows. A halo is 14 m across, clamped to 3–40 px at 800 px of view height and scaled with the real height, so high-DPI screens match (`glowPixels()`). It is thinned by the same exponential-squared haze as the fog and gone by 16 km. Halos are additive and write no depth, so they never hide anything. Unlit fields (grass strips, small altiports) get none.

## Cost

One point draw per lit field in view, at most a few hundred points; the default view of Alpine Field adds exactly one draw call (164 → 165). It is on at every quality, because runway lights help find the field.

## Before and after

Golden hour from the default start, 3.7 km from Alpine Field:

![Before](runway-glow/before-golden.png)
![After](runway-glow/after-golden.png)

On final at golden hour:

![Before](runway-glow/before-golden-final.png)
![After: edge lights and the green threshold row](runway-glow/after-golden-final.png)
